/**
 * Lê o relatório de currículo (11.02.01.99.13) e atualiza os arquivos da grade e das fichas em
 * dados/ufu/facom. Não grava no banco, porque a carga é feita pelo pnpm db:facom, e sem --aplicar só
 * mostra a diferença.
 *
 *   pnpm coleta:curriculo -- --pdf <arquivo.pdf> --curso <slug> --grade <slug>
 *     [--aplicar --fonte-url <url>] [--aplicar-unidade] [--equivalencias | --so-equivalencias]
 *     [--so-requisitos] [--raiz <dir>] [--json]
 *
 * O curso e a grade precisam ser informados, porque o relatório traz o código do curso no sistema
 * acadêmico, que não existe em cursos.json.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { extrairItensPdf } from "../../src/lib/pdf/extrair-itens";
import {
  REGEX_CODIGO_DISCIPLINA,
  UNIDADES_CONHECIDAS,
  chaveEquivalencia,
  equivalenciasArquivoSchema,
  fichaSchema,
  gradeSchema,
  type EquivalenciaItemDataset,
} from "../importar-facom/schema";
import {
  exigirRelatorioCurriculoSie,
  parsearCurriculoSie,
  type ComponenteCurriculo,
  type RelatorioCurriculo,
} from "../../src/modules/importacao-sie/parser-curriculo";
import { requisitoNumericoDe, SECOES_IMPORTAVEIS, SIGLA_POR_UNIDADE } from "../../src/modules/importacao-sie/curriculo";

interface Opcoes {
  pdf: string;
  curso: string;
  grade: string;
  raiz: string;
  aplicar: boolean;
  aplicarUnidade: boolean;
  equivalencias: boolean;
  soEquivalencias: boolean;
  soRequisitos: boolean;
  fonteUrl: string | null;
  json: boolean;
}

function lerOpcoes(argv: string[]): Opcoes {
  const valor = (nome: string): string | null => {
    const i = argv.indexOf(nome);
    return i >= 0 ? (argv[i + 1] ?? null) : null;
  };
  const pdf = valor("--pdf");
  const curso = valor("--curso");
  const grade = valor("--grade");
  const soInspecao = argv.includes("--json");
  const faltando = [
    !pdf ? "--pdf <arquivo.pdf>" : null,
    !curso && !soInspecao ? "--curso <slug de cursos.json>" : null,
    !grade && !soInspecao ? "--grade <slug do arquivo de grade>" : null,
  ].filter(Boolean);
  if (faltando.length > 0) {
    throw new Error(`Argumento(s) obrigatório(s) ausente(s): ${faltando.join(", ")}.`);
  }
  const aplicar = argv.includes("--aplicar");
  const fonteUrl = valor("--fonte-url");
  const soRequisitos = argv.includes("--so-requisitos");
  const soEquivalencias = argv.includes("--so-equivalencias");
  if (aplicar && !fonteUrl && (!soRequisitos || soEquivalencias)) {
    throw new Error(
      "--aplicar exige --fonte-url <url do relatório no sistema acadêmico>. " +
        "O dataset exige a fonte de cada dado e este script não inventa URL.",
    );
  }
  return {
    pdf: pdf!,
    curso: curso ?? "",
    grade: grade ?? "",
    raiz: valor("--raiz") ?? path.join("dados", "ufu", "facom"),
    aplicar,
    aplicarUnidade: argv.includes("--aplicar-unidade"),
    equivalencias: argv.includes("--equivalencias") || soEquivalencias,
    soEquivalencias,
    soRequisitos,
    fonteUrl,
    json: argv.includes("--json"),
  };
}

interface ComponenteImportavel extends ComponenteCurriculo {
  tipoDataset: "OBRIGATORIA" | "OPTATIVA";
  sigla: string | null;
}

function validar(relatorio: RelatorioCurriculo): {
  componentes: ComponenteImportavel[];
  avisos: string[];
} {
  const erros: string[] = [];
  const avisos: string[] = [];
  const qtdePeriodos = relatorio.cabecalho.qtdePeriodos;
  if (qtdePeriodos === null) erros.push("Número de períodos não encontrado no cabeçalho do relatório.");

  const importaveis = relatorio.componentes.filter((c) => SECOES_IMPORTAVEIS.has(c.secao));
  const codigos = new Set(importaveis.map((c) => c.codigo));
  const saida: ComponenteImportavel[] = [];

  for (const c of importaveis) {
    if (!REGEX_CODIGO_DISCIPLINA.test(c.codigo)) {
      erros.push(`${c.codigo}: código fora do padrão UFU.`);
      continue;
    }
    if (!c.nome) erros.push(`${c.codigo}: sem nome.`);
    if (c.chTotal === null) erros.push(`${c.codigo}: sem carga horária total.`);

    const tipoDataset = c.tipo === "Optativa" ? "OPTATIVA" : "OBRIGATORIA";
    if (tipoDataset === "OBRIGATORIA" && c.periodo === null) {
      erros.push(`${c.codigo}: componente "${c.tipo}" sem período.`);
    }
    if (tipoDataset === "OPTATIVA" && c.periodo !== null) {
      erros.push(`${c.codigo}: optativa com período ${c.periodo} (o dataset exige null).`);
    }
    if (qtdePeriodos !== null && c.periodo !== null && c.periodo > qtdePeriodos) {
      erros.push(`${c.codigo}: período ${c.periodo} > número de períodos do currículo (${qtdePeriodos}).`);
    }

    const blocos = new Set(c.preRequisitos.map((p) => p.bloco));
    if (blocos.size > 1) {
      erros.push(
        `${c.codigo}: pré-requisitos distribuídos em ${blocos.size} blocos (${[...blocos].join(", ")}). ` +
          "Blocos diferentes são ALTERNATIVAS (OU) e o modelo de aresta disciplina→disciplina não " +
          "expressa isso. Decisão humana necessária.",
      );
    }
    for (const p of c.preRequisitos) {
      if (p.tipo !== "Disciplinas") continue;
      if (!p.codigo) {
        erros.push(`${c.codigo}: pré-requisito sem código legível ("${p.textoBruto}").`);
      } else if (!codigos.has(p.codigo)) {
        erros.push(`${c.codigo}: pré-requisito ${p.codigo} não é componente desta grade.`);
      }
    }

    const sigla = c.unidadeNome ? (SIGLA_POR_UNIDADE[c.unidadeNome] ?? null) : null;
    if (c.unidadeNome && sigla === null) {
      avisos.push(`${c.codigo}: unidade "${c.unidadeNome}" não tem sigla mapeada; ficará null.`);
    } else if (sigla !== null && !UNIDADES_CONHECIDAS.has(sigla)) {
      avisos.push(`${c.codigo}: sigla "${sigla}" não está em UNIDADES_CONHECIDAS (confira o mapa).`);
    }
    saida.push({ ...c, tipoDataset, sigla });
  }

  if (erros.length > 0) {
    throw new Error(`Relatório rejeitado (${erros.length} problema(s)):\n  - ${erros.join("\n  - ")}`);
  }
  return { componentes: saida, avisos };
}

type Json = Record<string, unknown>;

/**
 * Marca o trecho gerado em observacoesColeta, para que uma nova execução troque esse trecho em vez de
 * empilhar outro, sem mexer no texto curado à mão.
 */
const MARCA_OBSERVACAO = "[relatorio-11.02.01.99.13]";

function observacaoIdempotente(anterior: unknown, gerado: string, prefixoFixo?: string): string {
  const base = typeof anterior === "string" ? anterior.split(MARCA_OBSERVACAO)[0].trim() : "";
  const partes = [base, prefixoFixo, `${MARCA_OBSERVACAO} ${gerado}`].filter(
    (p): p is string => typeof p === "string" && p.length > 0,
  );
  return partes.join(" ");
}

function ehFonteDesteRelatorio(fonte: unknown): boolean {
  const doc = (fonte as { documento?: string } | undefined)?.documento;
  return typeof doc === "string" && doc.includes("11.02.01.99.13");
}

function lerJson(arquivo: string): Json | null {
  if (!existsSync(arquivo)) return null;
  return JSON.parse(readFileSync(arquivo, "utf-8")) as Json;
}

function gravar(arquivo: string, conteudo: unknown): void {
  mkdirSync(path.dirname(arquivo), { recursive: true });
  writeFileSync(arquivo, JSON.stringify(conteudo, null, 2) + "\n");
}

function caminhoFicha(raiz: string, versaoFichas: string, codigo: string): string {
  return path.join(raiz, "fichas", versaoFichas, `${codigo.toLowerCase()}.json`);
}

function versaoDasFichas(gradeAtual: Json | null, grade: string): string {
  const contagem = new Map<string, number>();
  for (const item of (gradeAtual?.itens ?? []) as { codigoFicha: string }[]) {
    const versao = item.codigoFicha.split("@")[1];
    if (versao) contagem.set(versao, (contagem.get(versao) ?? 0) + 1);
  }
  return [...contagem].sort((a, b) => b[1] - a[1])[0]?.[0] ?? grade;
}

function indiceCodigos(raiz: string): Map<string, string[]> {
  const indice = new Map<string, string[]>();
  const dir = path.join(raiz, "grades");
  if (!existsSync(dir)) return indice;
  for (const arquivo of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const slug = arquivo.replace(/\.json$/, "");
    const grade = JSON.parse(readFileSync(path.join(dir, arquivo), "utf-8")) as {
      itens: { codigoFicha: string }[];
    };
    for (const item of grade.itens) {
      const codigo = item.codigoFicha.split("@")[0].toUpperCase();
      indice.set(codigo, [...(indice.get(codigo) ?? []), slug]);
    }
  }
  return indice;
}

interface Diferenca {
  categoria: string;
  detalhe: string;
}

function preRequisitosDe(c: ComponenteImportavel): string[] {
  return c.preRequisitos
    .filter((p) => p.tipo === "Disciplinas" && p.codigo)
    .map((p) => p.codigo!)
    .sort();
}

interface RequisitosDoItem {
  chVencida?: number;
  periodosVencidos?: number;
}

function requisitosDe(c: ComponenteImportavel): RequisitosDoItem | undefined {
  const chVencida = requisitoNumericoDe(c, "Carga Horária Vencida");
  const periodosVencidos = requisitoNumericoDe(c, "Períodos Vencidos");
  if (chVencida === null && periodosVencidos === null) return undefined;
  return {
    ...(chVencida !== null ? { chVencida } : {}),
    ...(periodosVencidos !== null ? { periodosVencidos } : {}),
  };
}

function textoDosRequisitos(r: RequisitosDoItem | undefined): string {
  const partes = [
    r?.chVencida !== undefined ? `${r.chVencida} h vencidas` : null,
    r?.periodosVencidos !== undefined ? `${r.periodosVencidos} períodos vencidos` : null,
  ].filter(Boolean);
  return partes.length > 0 ? partes.join(" e ") : "nenhum";
}

function limitesDaGrade(chMaxima: number | null, gradeAtual: Json | null): unknown {
  return chMaxima !== null ? { chMaxima } : gradeAtual?.limitesSemestre;
}

function comChaveDepois(obj: Json, chave: string, valor: unknown, depoisDe: string): Json {
  const saida: Json = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === chave) continue;
    saida[k] = v;
    if (k === depoisDe && valor !== undefined) saida[chave] = valor;
  }
  if (valor !== undefined && !(chave in saida)) saida[chave] = valor;
  return saida;
}

function diffGrade(
  componentes: ComponenteImportavel[],
  gradeAtual: Json | null,
  chMaxima: number | null,
  soRequisitos: boolean,
): Diferenca[] {
  const difs: Diferenca[] = [];
  if (gradeAtual === null) {
    difs.push({ categoria: "grade", detalhe: `arquivo de grade não existe: será criado com ${componentes.length} itens.` });
    return difs;
  }
  const limiteAtual = (gradeAtual.limitesSemestre as { chMaxima?: number } | undefined)?.chMaxima ?? null;
  if (chMaxima !== null && limiteAtual !== chMaxima) {
    difs.push({ categoria: "máximo por semestre", detalhe: `${limiteAtual ?? "não informado"} -> ${chMaxima} h` });
  }
  const itens = (gradeAtual.itens ?? []) as {
    codigoFicha: string;
    periodo?: number | null;
    tipo: string;
    preRequisitos?: { codigo: string }[];
    requisitos?: RequisitosDoItem;
  }[];
  const atuais = new Map(itens.map((i) => [i.codigoFicha.split("@")[0].toUpperCase(), i]));
  const novos = new Map(componentes.map((c) => [c.codigo, c]));

  for (const codigo of [...novos.keys()].filter((k) => !atuais.has(k)).sort()) {
    difs.push({ categoria: "disciplina nova", detalhe: `${codigo}: ${novos.get(codigo)!.nome}` });
  }
  for (const codigo of [...atuais.keys()].filter((k) => !novos.has(k)).sort()) {
    difs.push({
      categoria: "ausente no relatório",
      detalhe: `${codigo} (${soRequisitos ? "fica: --so-requisitos não tira item" : "será REMOVIDA da grade"})`,
    });
  }
  for (const [codigo, c] of [...novos].sort(([a], [b]) => a.localeCompare(b))) {
    const atual = atuais.get(codigo);
    if (!atual) continue;
    const periodoAtual = atual.periodo ?? null;
    if (periodoAtual !== c.periodo) {
      difs.push({ categoria: "período", detalhe: `${codigo}: ${periodoAtual} -> ${c.periodo}` });
    }
    if (atual.tipo !== c.tipoDataset) {
      difs.push({ categoria: "tipo", detalhe: `${codigo}: ${atual.tipo} -> ${c.tipoDataset}` });
    }
    const preAtual = (atual.preRequisitos ?? []).map((p) => p.codigo).sort();
    const preNovo = preRequisitosDe(c);
    if (preAtual.join(",") !== preNovo.join(",")) {
      difs.push({
        categoria: "pré-requisitos",
        detalhe: `${codigo}: [${preAtual.join(", ")}] -> [${preNovo.join(", ")}]`,
      });
    }
    const reqAtual = textoDosRequisitos(atual.requisitos);
    const reqNovo = textoDosRequisitos(requisitosDe(c));
    if (reqAtual !== reqNovo) difs.push({ categoria: "requisitos", detalhe: `${codigo}: ${reqAtual} -> ${reqNovo}` });
  }
  return difs;
}

function diffFichas(componentes: ComponenteImportavel[], opcoes: Opcoes, versaoFichas: string): Diferenca[] {
  const difs: Diferenca[] = [];
  for (const c of componentes) {
    const ficha = lerJson(caminhoFicha(opcoes.raiz, versaoFichas, c.codigo));
    if (ficha === null) {
      difs.push({ categoria: "ficha nova", detalhe: `${c.codigo}: ${c.nome}` });
      continue;
    }
    if (ficha.nome !== c.nome) {
      difs.push({ categoria: "nome", detalhe: `${c.codigo}: ${JSON.stringify(ficha.nome)} -> ${JSON.stringify(c.nome)}` });
    }
    const ch = [
      ["chTeorica", ficha.chTeorica, c.chTeorica],
      ["chPratica", ficha.chPratica, c.chPratica],
      ["chTotal", ficha.chTotal, c.chTotal],
    ] as const;
    const mudouCh = ch.filter(([, antes, depois]) => antes !== depois);
    if (mudouCh.length > 0) {
      difs.push({
        categoria: "carga horária",
        detalhe: `${c.codigo}: ${mudouCh.map(([k, a, d]) => `${k} ${a} -> ${d}`).join(", ")}`,
      });
    }
    if (c.sigla !== null && ficha.unidadeOfertante !== c.sigla) {
      difs.push({
        categoria: opcoes.aplicarUnidade ? "unidade" : "unidade (só com --aplicar-unidade)",
        detalhe: `${c.codigo}: ${ficha.unidadeOfertante} -> ${c.sigla} (${c.unidadeNome})`,
      });
    }
  }
  return difs;
}

function escreverGrade(
  componentes: ComponenteImportavel[],
  relatorio: RelatorioCurriculo,
  gradeAtual: Json | null,
  opcoes: Opcoes,
  versaoFichas: string,
  hoje: string,
): void {
  const cab = relatorio.cabecalho;
  const especiais = componentes
    .flatMap((c) => c.preRequisitos.filter((p) => p.tipo !== "Disciplinas").map((p) => ({ c, p })))
    .map(({ c, p }) => `${c.codigo} exige ${p.tipo.toLowerCase()}: ${p.valor}`);

  const fonteAnterior = gradeAtual?.fonte as { documento?: string; url?: string } | undefined;
  const gerado = [
    `Estrutura (períodos, tipo, carga horária e pré-requisitos) recoletada em ${hoje} do relatório oficial ` +
      `11.02.01.99.13 (Currículo dos Cursos - UFU, por curso e situação da versão), curso ${cab.cursoCodigo} ` +
      `${cab.cursoNome}, versão ${cab.versao}, situação ${cab.situacaoVersao}, início ${cab.dataInicio ?? "não informado"}, ` +
      "via scripts/coleta-facom/extrair-curriculo-pdf.ts. Este relatório é fonte primária textual e substitui a " +
      "leitura visual do fluxograma nesses campos.",
    especiais.length > 0
      ? "Requisitos especiais NÃO representáveis como aresta disciplina→disciplina (horas e períodos vencidos " +
        `de bloco único vão em requisitos do item; os demais não são importados): ${especiais.join("; ")}.`
      : null,
  ]
    .filter(Boolean)
    .join(" ");

  const prefixo =
    fonteAnterior && !ehFonteDesteRelatorio(fonteAnterior) && fonteAnterior.documento
      ? `Proveniência anterior desta grade: ${fonteAnterior.documento} (${fonteAnterior.url ?? "sem URL"}).`
      : undefined;
  const paragrafo = observacaoIdempotente(gradeAtual?.observacoesColeta, gerado, prefixo);

  // A carga exigida vem do PPC e os códigos anteriores são curados à mão. Como o relatório não traz
  // nenhum dos dois, regravar a grade não pode apagá-los.
  const anteriores = new Map(
    ((gradeAtual?.itens ?? []) as { codigoFicha: string; codigosAnteriores?: string[] }[]).map((i) => [
      i.codigoFicha.split("@")[0].toUpperCase(),
      i.codigosAnteriores,
    ]),
  );
  const grade = {
    curso: opcoes.curso,
    anoInicio: (gradeAtual?.anoInicio as number | undefined) ?? cab.anoInicio,
    nomeMatriz: (gradeAtual?.nomeMatriz as string | undefined) ?? `Currículo ${cab.versao} (${cab.cursoNome})`,
    qtdePeriodos: cab.qtdePeriodos,
    cargaHoraria: gradeAtual?.cargaHoraria,
    limitesSemestre: limitesDaGrade(cab.limites.chMaxima, gradeAtual),
    statusValidacao: "PENDENTE_CONFERENCIA",
    observacoesColeta: paragrafo,
    fonte: {
      url: opcoes.fonteUrl,
      documento: `Relatório 11.02.01.99.13: Currículo dos Cursos - UFU (por curso e situação da versão), curso ${cab.cursoCodigo}, versão ${cab.versao}`,
      coletadoEm: hoje,
      metodo: "pdf-texto",
    },
    itens: componentes.map((c) => ({
      codigoFicha: `${c.codigo}@${versaoFichas}`,
      periodo: c.periodo,
      tipo: c.tipoDataset,
      preRequisitos: preRequisitosDe(c).map((codigo) => ({ codigo, tipo: "OBRIGATORIO" })),
      codigosAnteriores: anteriores.get(c.codigo),
      requisitos: requisitosDe(c),
    })),
  };

  gradeSchema.parse(grade);
  gravar(path.join(opcoes.raiz, "grades", `${opcoes.grade}.json`), grade);
}

function escreverRequisitos(componentes: ComponenteImportavel[], chMaxima: number | null, gradeAtual: Json, opcoes: Opcoes): void {
  const porCodigo = new Map(componentes.map((c) => [c.codigo, c]));
  const grade = comChaveDepois(gradeAtual, "limitesSemestre", limitesDaGrade(chMaxima, gradeAtual), "cargaHoraria");
  grade.itens = (gradeAtual.itens as Json[]).map((item) => {
    const c = porCodigo.get(String(item.codigoFicha).split("@")[0].toUpperCase());
    return c ? comChaveDepois(item, "requisitos", requisitosDe(c), "") : item;
  });
  gradeSchema.parse(grade);
  gravar(path.join(opcoes.raiz, "grades", `${opcoes.grade}.json`), grade);
}

function escreverFichas(componentes: ComponenteImportavel[], opcoes: Opcoes, versaoFichas: string, hoje: string): number {
  let tocadas = 0;
  for (const c of componentes) {
    const arquivo = caminhoFicha(opcoes.raiz, versaoFichas, c.codigo);
    const atual = lerJson(arquivo);
    const nota =
      `Nome e carga horária conferidos/preenchidos em ${hoje} pelo relatório oficial 11.02.01.99.13 ` +
      "(Currículo dos Cursos - UFU), via scripts/coleta-facom/extrair-curriculo-pdf.ts.";

    const ficha = {
      codigo: c.codigo,
      versao: versaoFichas,
      nome: c.nome,
      unidadeOfertante:
        atual === null || opcoes.aplicarUnidade
          ? (c.sigla ?? (atual?.unidadeOfertante as string | null) ?? null)
          : ((atual.unidadeOfertante as string | null) ?? null),
      chTeorica: c.chTeorica,
      chPratica: c.chPratica,
      chTotal: c.chTotal,
      nucleoFormacao: atual?.nucleoFormacao ?? null,
      preRequisitosTexto: atual?.preRequisitosTexto ?? null,
      coRequisitosTexto: atual?.coRequisitosTexto ?? null,
      ementa: atual?.ementa ?? null,
      objetivos: atual?.objetivos ?? null,
      programa: atual?.programa ?? null,
      bibliografiaBasica: atual?.bibliografiaBasica ?? null,
      bibliografiaComplementar: atual?.bibliografiaComplementar ?? null,
      statusValidacao: "PENDENTE_CONFERENCIA",
      statusValidacaoConteudo: atual?.statusValidacaoConteudo ?? null,
      observacoesColeta: observacaoIdempotente(atual?.observacoesColeta, nota),
      fonte:
        atual?.fonte ??
        {
          url: opcoes.fonteUrl,
          documento: `Relatório 11.02.01.99.13: Currículo dos Cursos - UFU, componente ${c.codigo}`,
          coletadoEm: hoje,
          metodo: "pdf-texto",
        },
    };

    fichaSchema.parse(ficha);
    gravar(arquivo, ficha);
    tocadas++;
  }
  return tocadas;
}

interface ResumoEquivalencias {
  emitidas: number;
  ambiguas: string[];
  naoResolvidas: string[];
  mesmaGrade: string[];
  gradesMistas: string[];
  jaNoDataset: string[];
  outroCampus: string[];
}

function chavesDoDataset(raiz: string, grade: string): Set<string> {
  const dir = path.join(raiz, "equivalencias");
  const chaves = new Set<string>();
  if (!existsSync(dir)) return chaves;
  for (const arquivo of readdirSync(dir).filter((f) => f.endsWith(".json") && f !== `sie-${grade}.json`)) {
    const { itens } = equivalenciasArquivoSchema.parse(JSON.parse(readFileSync(path.join(dir, arquivo), "utf-8")));
    for (const item of itens) chaves.add(chaveEquivalencia("dataset", item));
  }
  return chaves;
}

function campusPorGrade(raiz: string): Map<string, string> {
  const cursos = JSON.parse(readFileSync(path.join(raiz, "cursos.json"), "utf-8")) as { slug: string; campus?: string }[];
  const campusDoCurso = new Map(cursos.map((c) => [c.slug, c.campus ?? ""]));
  const dir = path.join(raiz, "grades");
  const campus = new Map<string, string>();
  for (const arquivo of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const grade = JSON.parse(readFileSync(path.join(dir, arquivo), "utf-8")) as { curso: string };
    campus.set(arquivo.replace(/\.json$/, ""), campusDoCurso.get(grade.curso) ?? "");
  }
  return campus;
}

/**
 * Monta os itens sem validar, porque na prévia ainda não há --fonte-url, que o schema exige. A
 * validação acontece ao gravar.
 */
function montarEquivalencias(
  componentes: ComponenteImportavel[],
  opcoes: Opcoes,
  hoje: string,
  versao: string,
): { itens: unknown[]; resumo: ResumoEquivalencias } {
  const indice = indiceCodigos(opcoes.raiz);
  const existentes = chavesDoDataset(opcoes.raiz, opcoes.grade);
  const campus = campusPorGrade(opcoes.raiz);
  const resumo: ResumoEquivalencias = {
    emitidas: 0,
    ambiguas: [],
    naoResolvidas: [],
    mesmaGrade: [],
    gradesMistas: [],
    jaNoDataset: [],
    outroCampus: [],
  };
  const itens: unknown[] = [];

  for (const c of componentes) {
    const porBloco = new Map<string, typeof c.equivalencias>();
    for (const e of c.equivalencias) {
      const chave = e.bloco ?? "sem bloco";
      porBloco.set(chave, [...(porBloco.get(chave) ?? []), e]);
    }
    for (const [bloco, linhas] of porBloco) {
      const refs: { grade: string; codigo: string }[] = [];
      let descartar = false;
      for (const linha of linhas) {
        const codigo = linha.codigo;
        if (!codigo) {
          resumo.naoResolvidas.push(`${c.codigo}/${bloco}: "${linha.textoBruto}"`);
          descartar = true;
          continue;
        }
        const grades = indice.get(codigo) ?? [];
        if (grades.length === 0) {
          resumo.naoResolvidas.push(`${c.codigo}/${bloco}: ${codigo} não existe em nenhuma grade do dataset`);
          descartar = true;
        } else if (grades.length > 1) {
          resumo.ambiguas.push(`${c.codigo}/${bloco}: ${codigo} existe em ${grades.join(", ")}`);
          descartar = true;
        } else if (grades[0] === opcoes.grade) {
          resumo.mesmaGrade.push(`${c.codigo}/${bloco}: ${codigo} está na própria grade de destino`);
          descartar = true;
        } else {
          refs.push({ grade: grades[0], codigo });
        }
      }
      if (descartar || refs.length === 0) continue;
      const gradesDoBloco = new Set(refs.map((r) => r.grade));
      if (gradesDoBloco.size > 1) {
        resumo.gradesMistas.push(`${c.codigo}/${bloco}: ${[...gradesDoBloco].join(" + ")}`);
        continue;
      }
      const origem = [{ grade: opcoes.grade, codigo: c.codigo }];
      const descricao = `${c.codigo}/${bloco}: ${refs.map((r) => r.codigo).join(" + ")} (${refs[0].grade})`;
      if (existentes.has(chaveEquivalencia("dataset", { origem, equivalentes: refs } as EquivalenciaItemDataset))) {
        resumo.jaNoDataset.push(descricao);
        continue;
      }
      if ((campus.get(opcoes.grade) ?? "") !== (campus.get(refs[0].grade) ?? "")) {
        resumo.outroCampus.push(descricao);
        continue;
      }
      itens.push({
        tipo: "TOTAL",
        origem,
        equivalentes: refs,
        cargaHoraria: null,
        observacoes: `Equivalência registrada no SIE, no currículo ${versao}.`,
        statusValidacao: "PENDENTE_CONFERENCIA",
        fonte: {
          url: opcoes.fonteUrl,
          documento:
            `Relatório 11.02.01.99.13 do SIE (Currículo dos Cursos), versão ${versao}, equivalências de ${c.codigo}, ${bloco} ` +
            `(p. ${c.paginas.join(", ")}). Linhas do mesmo bloco formam um conjunto exigido em conjunto; blocos distintos são alternativas. ` +
            `O relatório não tem endereço público: a URL é a da página de fichas do currículo, e a data e o sha256 dele estão na ` +
            `observacoesColeta de grades/${opcoes.grade}.json.`,
          coletadoEm: hoje,
          metodo: "pdf-texto",
        },
      });
      resumo.emitidas++;
    }
  }

  return { itens, resumo };
}

function imprimirDiferencas(titulo: string, difs: Diferenca[]): void {
  console.log(`\n${titulo}`);
  if (difs.length === 0) {
    console.log("  (sem diferenças)");
    return;
  }
  const porCategoria = new Map<string, string[]>();
  for (const d of difs) porCategoria.set(d.categoria, [...(porCategoria.get(d.categoria) ?? []), d.detalhe]);
  for (const [categoria, detalhes] of porCategoria) {
    console.log(`  ${categoria} (${detalhes.length}):`);
    for (const d of detalhes) console.log(`    - ${d}`);
  }
}

async function main(): Promise<void> {
  const opcoes = lerOpcoes(process.argv.slice(2));
  const hoje = new Date().toISOString().slice(0, 10);

  const paginas = await extrairItensPdf(readFileSync(opcoes.pdf));
  exigirRelatorioCurriculoSie(paginas);
  const relatorio = parsearCurriculoSie(paginas);

  if (opcoes.json) {
    console.log(JSON.stringify(relatorio, null, 2));
    return;
  }

  const { componentes, avisos: avisosValidacao } = validar(relatorio);
  const descartados = relatorio.componentes.filter((c) => !SECOES_IMPORTAVEIS.has(c.secao));
  const cab = relatorio.cabecalho;

  console.log("[curriculo-sie] relatório 11.02.01.99.13: Currículo dos Cursos - UFU");
  console.log(`  arquivo   : ${opcoes.pdf}`);
  console.log(`  curso     : ${cab.cursoCodigo}, ${cab.cursoNome}`);
  console.log(`  versão    : ${cab.versao} (${cab.situacaoVersao}, início ${cab.dataInicio})`);
  console.log(`  currículo : ${cab.qtdePeriodos} períodos (mín ${cab.periodosMinimo}, máx ${cab.periodosMaximo}), CH total ${cab.cargaHorariaTotal}`);
  console.log(`  destino   : curso=${opcoes.curso} grade=${opcoes.grade} (raiz ${opcoes.raiz})`);
  console.log(
    `  lidos     : ${relatorio.componentes.length} componentes, ${componentes.length} importáveis, ` +
      `${descartados.length} descartados (${[...new Set(descartados.map((d) => d.secao))].join(", ") || "nenhum"})`,
  );
  const arestas = componentes.reduce((n, c) => n + preRequisitosDe(c).length, 0);
  const especiais = componentes.flatMap((c) => c.preRequisitos.filter((p) => p.tipo !== "Disciplinas"));
  const linhasEq = componentes.reduce((n, c) => n + c.equivalencias.length, 0);
  console.log(`  requisitos: ${arestas} arestas, ${especiais.length} requisitos especiais, ${linhasEq} linhas de equivalência`);

  const avisos = [...relatorio.avisos, ...avisosValidacao];
  if (avisos.length > 0) {
    console.log(`\nAVISOS (${avisos.length}):`);
    for (const a of avisos) console.log(`  - ${a}`);
  }

  const gradeAtual = lerJson(path.join(opcoes.raiz, "grades", `${opcoes.grade}.json`));
  if (gradeAtual !== null) {
    const divergencias = [
      gradeAtual.curso !== opcoes.curso
        ? `curso do arquivo é "${gradeAtual.curso}", mas --curso informou "${opcoes.curso}"`
        : null,
      cab.anoInicio !== null && gradeAtual.anoInicio !== cab.anoInicio
        ? `anoInicio do arquivo é ${gradeAtual.anoInicio}, mas o relatório traz a versão ${cab.versao}`
        : null,
      cab.qtdePeriodos !== null && gradeAtual.qtdePeriodos !== cab.qtdePeriodos
        ? `qtdePeriodos do arquivo é ${gradeAtual.qtdePeriodos}, mas o relatório traz ${cab.qtdePeriodos}`
        : null,
    ].filter(Boolean);
    if (divergencias.length > 0) {
      throw new Error(
        `A grade "${opcoes.grade}" não corresponde a este relatório:\n  - ${divergencias.join("\n  - ")}\n` +
          "Confira --curso/--grade antes de continuar.",
      );
    }
  }

  if (opcoes.soRequisitos && gradeAtual === null) {
    throw new Error(`--so-requisitos completa uma grade que já existe, e grades/${opcoes.grade}.json não existe.`);
  }

  const versaoFichas = versaoDasFichas(gradeAtual, opcoes.grade);
  imprimirDiferencas(`GRADE (grades/${opcoes.grade}.json)`, diffGrade(componentes, gradeAtual, cab.limites.chMaxima, opcoes.soRequisitos));
  imprimirDiferencas(`FICHAS (fichas/${versaoFichas}/)`, diffFichas(componentes, opcoes, versaoFichas));

  if (especiais.length > 0) {
    console.log("\nREQUISITOS ESPECIAIS (não viram aresta; horas e períodos vencidos vão em requisitos do item)");
    for (const c of componentes) {
      for (const p of c.preRequisitos.filter((r) => r.tipo !== "Disciplinas")) {
        console.log(`    - ${c.codigo}: ${p.tipo} = ${p.valor}`);
      }
    }
  }

  if (opcoes.equivalencias) {
    const { itens, resumo } = montarEquivalencias(componentes, opcoes, hoje, cab.versao ?? "sem versão");
    console.log("\nEQUIVALÊNCIAS");
    console.log(`  emitidas          : ${resumo.emitidas}`);
    console.log(`  já no dataset     : ${resumo.jaNoDataset.length} (mesma chave em outro arquivo de equivalencias/)`);
    console.log(`  outro campus      : ${resumo.outroCampus.length} (cursos de campi diferentes)`);
    console.log(`  ambíguas          : ${resumo.ambiguas.length} (código presente em mais de uma grade)`);
    console.log(`  não resolvidas    : ${resumo.naoResolvidas.length} (currículo legado fora do dataset)`);
    console.log(`  na própria grade  : ${resumo.mesmaGrade.length} (auto-referência ou reuso de código)`);
    console.log(`  grades mistas     : ${resumo.gradesMistas.length} (bloco com códigos de currículos diferentes)`);
    console.log("  as não emitidas ficam no dump bruto; nenhuma referência não resolvível vai para equivalencias/.");
    if (opcoes.aplicar) {
      const arquivo = equivalenciasArquivoSchema.parse({ cursoOrigem: opcoes.curso, itens });
      gravar(path.join(opcoes.raiz, "equivalencias", `sie-${opcoes.grade}.json`), arquivo);
    }
  }

  if (opcoes.soEquivalencias || opcoes.soRequisitos) {
    if (!opcoes.aplicar) {
      console.log("\nDRY-RUN: nada foi gravado.");
      return;
    }
    if (opcoes.soRequisitos) escreverRequisitos(componentes, cab.limites.chMaxima, gradeAtual!, opcoes);
    const gravados = [
      opcoes.soEquivalencias ? `equivalencias/sie-${opcoes.grade}.json` : null,
      opcoes.soRequisitos ? `limitesSemestre e requisitos de grades/${opcoes.grade}.json` : null,
    ].filter(Boolean);
    console.log(`\nAPLICADO: só ${gravados.join(" e ")}; o resto da grade e as fichas ficaram como estavam.`);
    if (opcoes.soRequisitos) {
      console.log("Registre na observacoesColeta da grade a data, as páginas e o sha256 do relatório.");
    }
    return;
  }

  if (!opcoes.aplicar) {
    console.log("\nDRY-RUN: nada foi gravado. Use --aplicar --fonte-url <url> para atualizar o dataset.");
    return;
  }

  escreverGrade(componentes, relatorio, gradeAtual, opcoes, versaoFichas, hoje);
  const fichas = escreverFichas(componentes, opcoes, versaoFichas, hoje);
  gravar(path.join(opcoes.raiz, "relatorios-sie", `${opcoes.grade}-curriculo.json`), {
    coletadoEm: hoje,
    arquivo: path.basename(opcoes.pdf),
    fonteUrl: opcoes.fonteUrl,
    cabecalho: relatorio.cabecalho,
    componentes: relatorio.componentes,
  });

  console.log(`\nAPLICADO: grades/${opcoes.grade}.json e ${fichas} ficha(s) atualizadas.`);
  console.log(`Dump bruto do relatório em relatorios-sie/${opcoes.grade}-curriculo.json (não é lido pelo importador).`);
  console.log("\nPróximos passos:");
  console.log("  git diff dados/ufu/facom/");
  console.log("  pnpm db:facom --verificar");
  console.log(`  pnpm db:facom --grade ${opcoes.grade}`);
  console.log(
    "  ATENÇÃO: pré-requisitos são ADITIVOS no importador. Aresta removida aqui continua no banco; " +
      `para refletir a remoção rode 'pnpm db:facom:reset --grade ${opcoes.grade}' antes de reimportar.`,
  );
}

main().catch((e: unknown) => {
  const issues = (e as { issues?: { path: (string | number)[]; message: string }[] }).issues;
  if (Array.isArray(issues)) {
    console.error(`\n[curriculo-sie] o JSON gerado não passou na validação do dataset (${issues.length} problema(s)):`);
    for (const i of issues.slice(0, 15)) console.error(`  - ${i.path.join(".")}: ${i.message}`);
    if (issues.length > 15) console.error(`  ... e mais ${issues.length - 15}.`);
  } else {
    console.error(`\n[curriculo-sie] ${(e as Error).message}`);
  }
  process.exit(1);
});
