/**
 * Parser do relatório 11.02.01.99.13 (Currículo dos Cursos - UFU), o mostrarRelatorio.pdf. Lê
 * período, código, nome, tipo, cargas, unidade, pré-requisitos e equivalências de cada disciplina.
 *
 * Como no relatório de ofertas, o PDF chega girado 90° no pdfjs, então `x` é o eixo das linhas
 * (x = 595 - y do papel) e `y` é o das colunas, e as constantes de coluna são comparadas com `item.y`.
 * O texto em Courier (rótulos e detalhes) chega quebrado palavra por palavra, e `textoDaFaixa` o
 * remonta; o texto em Arial chega inteiro. As listas atravessam a virada de página sem repetir o
 * cabeçalho.
 *
 * As linhas do mesmo bloco de requisito valem juntas (E), e blocos diferentes são alternativas (OU).
 * O nome das seções muda entre currículos ("Optativa" e "Optativas", "Estágio Curricular" e "Estágio
 * Supervisionado"), e "Atividades Complementares" e "Complementação de Estudos" não listam
 * disciplinas. Um título desconhecido não herda a seção anterior, e os blocos dele ficam de fora, com
 * aviso.
 */

import type { ItemPdf, PaginaPdf } from "@/lib/pdf/extrair-itens";
import { limparTextoControle } from "@/lib/texto-controle";

const LINHA_MIN = 85;
const LINHA_MAX = 565;

/** As linhas de dados A e B ficam a 1,9 pt uma da outra, então a tolerância precisa ser menor que isso. */
const TOLERANCIA_LINHA = 0.6;
const TOLERANCIA_LINHA_CABECALHO = 1.2;
const GAP_CLUSTER = 5.2;

const COL_PERIODO: Faixa = [18, 58];
const COL_CODIGO: Faixa = [58, 130];
const COL_NOME: Faixa = [130, 480];
const COL_TIPO: Faixa = [480, 560];
const COL_SITUACAO: Faixa = [560, 605];
const COL_CREDITOS: Faixa = [605, 650];
const COL_TEORICA: Faixa = [650, 700];
const COL_PRATICA: Faixa = [700, 735];
const COL_TOTAL: Faixa = [735, 795];

const COL_ROTULO: Faixa = [135, 270];
const COL_DET_TEXTO: Faixa = [270, 740];
const COL_DET_BLOCO: Faixa = [740, 800];
const COL_VALOR_NOTA: Faixa = [390, 800];
const COL_VALOR_UNIDADE: Faixa = [295, 800];

const CENTRO_DO_PAPEL = 421;
const TOLERANCIA_CENTRO = 8;

const COL_EST_PRIMEIRO_NIVEL: Faixa = [415, 505];
const COL_EST_CH_MINIMA: Faixa = [640, 690];
const COL_EST_CH_MAXIMA: Faixa = [690, 730];

type Faixa = readonly [number, number];

const SECOES: Record<string, Secao> = {
  Obrigatórias: "OBRIGATORIAS",
  Optativas: "OPTATIVAS",
  Optativa: "OPTATIVAS",
  "Atividades Curriculares de Extensão": "ACE",
  "Projeto de Graduação": "PROJETO_GRADUACAO",
  "Trabalho de Conclusão de Curso": "PROJETO_GRADUACAO",
  "Estágio Curricular": "ESTAGIO",
  "Estágio Supervisionado": "ESTAGIO",
  "Atividades Complementares": "ATIVIDADES_COMPLEMENTARES",
  "Atividades Acadêmicas Complementares": "ATIVIDADES_COMPLEMENTARES",
  "Complementação de Estudos": "COMPLEMENTACAO_ESTUDOS",
  "Situação Acadêmica": "SITUACAO_ACADEMICA",
};

const RE_NUCLEO = /^Núcleo de Formação\b/;

const TITULOS_DO_RELATORIO = new Set(["FLUXOGRAMA CURRICULAR", "PARÂMETROS DO CURRÍCULO"]);

export function secaoDoTitulo(titulo: string): Secao | null {
  if (RE_NUCLEO.test(titulo)) return "OBRIGATORIAS";
  return SECOES[titulo] ?? null;
}

const RE_VERSAO = /^(\d{4})-(\d)([A-Z]?)$/;

export function lerVersao(
  versao: string,
): { ano: number; semestre: number; revisao: string | null } | null {
  const m = versao.match(RE_VERSAO);
  return m ? { ano: Number(m[1]), semestre: Number(m[2]), revisao: m[3] || null } : null;
}

const TIPOS_COMPONENTE = new Set(["Obrigatória", "Optativa", "Estágio Curricular"]);

const TIPOS_REQUISITO = new Set([
  "Disciplinas",
  "Disciplina Vencida",
  "Carga Horária Vencida",
  "Períodos Vencidos",
]);

const RE_CODIGO = /^[A-Z][A-Z0-9]{1,11}$/;
const RE_REF_DISCIPLINA = /^([A-Z]{2,7}\d{0,6}[A-Z]?)\s+-\s+(.+)$/;

export type Secao =
  | "OBRIGATORIAS"
  | "OPTATIVAS"
  | "ACE"
  | "PROJETO_GRADUACAO"
  | "ESTAGIO"
  | "ATIVIDADES_COMPLEMENTARES"
  | "COMPLEMENTACAO_ESTUDOS"
  | "SITUACAO_ACADEMICA"
  | "DESCONHECIDA";

export interface LinhaRequisito {
  tipo: string;
  bloco: string | null;
  codigo: string | null;
  nome: string | null;
  valor: number | null;
  textoBruto: string;
}

export interface ComponenteCurriculo {
  secao: Secao;
  nucleo: string | null;
  periodo: number | null;
  codigo: string;
  nome: string;
  tipo: string;
  situacao: string | null;
  creditos: number | null;
  chTeorica: number | null;
  chPratica: number | null;
  chTotal: number | null;
  tipoNota: string | null;
  unidadeCodigo: string | null;
  unidadeNome: string | null;
  preRequisitos: LinhaRequisito[];
  equivalencias: LinhaRequisito[];
  paginas: number[];
}

export interface NaturezaCurriculo {
  natureza: string;
  secao: Secao | null;
  primeiroNivel: boolean | null;
  chMinima: number | null;
  chMaxima: number | null;
}

export interface LimitesSemestre {
  chMaxima: number | null;
  chMinima: number | null;
  disciplinasMaximo: number | null;
  disciplinasMinimo: number | null;
}

export interface CabecalhoCurriculo {
  cursoCodigo: string | null;
  cursoNome: string | null;
  versao: string | null;
  anoInicio: number | null;
  semestreVersao: number | null;
  revisaoVersao: string | null;
  situacaoVersao: string | null;
  dataInicio: string | null;
  qtdePeriodos: number | null;
  periodosMinimo: number | null;
  periodosMaximo: number | null;
  cargaHorariaTotal: number | null;
  periodoBase: string | null;
  estrutura: NaturezaCurriculo[];
  limites: LimitesSemestre;
}

export interface RelatorioCurriculo {
  cabecalho: CabecalhoCurriculo;
  componentes: ComponenteCurriculo[];
  avisos: string[];
}

interface LinhaPdf {
  x: number;
  pagina: number;
  itens: ItemPdf[];
}

function normalizar(s: string): string {
  return limparTextoControle(s).replace(/\s+/g, " ").trim();
}

function agruparLinhas(paginas: PaginaPdf[], tolerancia: number, miolo: boolean): LinhaPdf[] {
  const linhas: LinhaPdf[] = [];
  for (const pagina of paginas) {
    const itens = pagina.itens
      .filter((i) => i.str.trim().length > 0)
      .filter((i) => !miolo || (i.x >= LINHA_MIN && i.x <= LINHA_MAX))
      .sort((a, b) => a.x - b.x || a.y - b.y);
    let atual: LinhaPdf | null = null;
    for (const item of itens) {
      if (atual === null || Math.abs(item.x - atual.x) > tolerancia) {
        atual = { x: item.x, pagina: pagina.pagina, itens: [] };
        linhas.push(atual);
      }
      atual.itens.push(item);
    }
  }
  return linhas;
}

function textoDaFaixa(linha: LinhaPdf, [lo, hi]: Faixa): string | null {
  const itens = linha.itens.filter((i) => i.y >= lo && i.y < hi).sort((a, b) => a.y - b.y);
  if (itens.length === 0) return null;
  let saida = itens[0].str;
  let fim = itens[0].y + itens[0].w;
  for (const item of itens.slice(1)) {
    saida += (item.y - fim > 1.5 ? " " : "") + item.str;
    fim = item.y + item.w;
  }
  const texto = normalizar(saida);
  return texto.length > 0 ? texto : null;
}

interface Celula {
  y: number;
  fim: number;
  texto: string;
}

function celulas(linha: LinhaPdf): Celula[] {
  const itens = [...linha.itens].sort((a, b) => a.y - b.y);
  const saida: Celula[] = [];
  let inicio = -1;
  let acc = "";
  let fim = 0;
  for (const item of itens) {
    if (inicio < 0) {
      inicio = item.y;
      acc = item.str;
    } else if (item.y - fim > GAP_CLUSTER) {
      saida.push({ y: inicio, fim, texto: normalizar(acc) });
      inicio = item.y;
      acc = item.str;
    } else {
      acc += (item.y - fim > 1.5 ? " " : "") + item.str;
    }
    fim = item.y + item.w;
  }
  if (inicio >= 0) saida.push({ y: inicio, fim, texto: normalizar(acc) });
  return saida.filter((c) => c.texto.length > 0);
}

function tituloCentralizado(linha: LinhaPdf): string | null {
  const cels = celulas(linha);
  if (cels.length !== 1) return null;
  const centro = (cels[0].y + cels[0].fim) / 2;
  return Math.abs(centro - CENTRO_DO_PAPEL) <= TOLERANCIA_CENTRO ? cels[0].texto : null;
}

const naFaixa = (c: Celula, [lo, hi]: Faixa) => c.y >= lo && c.y < hi;

function inteiro(v: string | null): number | null {
  if (v === null) return null;
  const m = v.match(/-?\d+/);
  return m ? Number(m[0]) : null;
}

const RE_ESTE_RELATORIO = /11\.02\.01\.99\.13/;
const RE_RELATORIO_OFERTAS = /11\.02\.03\.99\.(02|10)/;

function textoDaPagina(pagina: PaginaPdf | undefined): string {
  if (!pagina) return "";
  return pagina.itens.map((i) => i.str).join(" ");
}

export function ehRelatorioCurriculoSie(paginas: PaginaPdf[]): boolean {
  const cabecalho = textoDaPagina(paginas[0]);
  return RE_ESTE_RELATORIO.test(cabecalho) && /Curr[íi]culo dos Cursos/i.test(cabecalho);
}

/**
 * Lança um erro com orientação quando o PDF não é este relatório. Reconhece os relatórios de oferta,
 * que são parecidos, para dizer ao usuário qual arquivo enviar.
 */
export function exigirRelatorioCurriculoSie(paginas: PaginaPdf[]): void {
  if (ehRelatorioCurriculoSie(paginas)) return;
  const cabecalho = textoDaPagina(paginas[0]);
  if (RE_RELATORIO_OFERTAS.test(cabecalho)) {
    throw new Error(
      "Este é o relatório de OFERTA de disciplinas (11.02.03.99.02/.10), que traz turmas e horários. " +
        "Ele é importado em Ofertas > Nova oferta > Importar oferta de PDF. " +
        "Aqui é preciso o relatório 11.02.01.99.13 (Currículo dos Cursos - UFU, por curso e situação da versão).",
    );
  }
  throw new Error(
    "PDF não reconhecido como o relatório 11.02.01.99.13 (Currículo dos Cursos - UFU, " +
      "por curso e situação da versão). Confira se o arquivo é o correto e se não é uma digitalização sem camada de texto.",
  );
}

function valorAposRotulo(linhas: LinhaPdf[], rotulo: string): string | null {
  for (const linha of linhas) {
    const cels = celulas(linha);
    for (let i = 0; i < cels.length; i++) {
      const texto = cels[i].texto;
      if (!texto.startsWith(rotulo)) continue;
      const resto = texto.slice(rotulo.length).trim();
      if (resto.length > 0) return resto;
      const proxima = cels[i + 1];
      return proxima && !proxima.texto.endsWith(":") ? proxima.texto : null;
    }
  }
  return null;
}

const LIMITES: Record<string, keyof LimitesSemestre> = {
  "Carga Horária|Máximo": "chMaxima",
  "Carga Horária|Mínimo": "chMinima",
  "Disciplinas|Máximo": "disciplinasMaximo",
  "Disciplinas|Mínimo": "disciplinasMinimo",
};

function parsearLimites(linhas: LinhaPdf[]): LimitesSemestre {
  const limites: LimitesSemestre = {
    chMaxima: null,
    chMinima: null,
    disciplinasMaximo: null,
    disciplinasMinimo: null,
  };
  for (const linha of linhas) {
    const cels = celulas(linha);
    if (cels.length !== 3 || !/^\d+(?:\.\d+)?$/.test(cels[2].texto)) continue;
    const campo = LIMITES[`${cels[0].texto}|${cels[1].texto}`];
    if (campo) limites[campo] = Math.round(Number(cels[2].texto));
  }
  return limites;
}

function parsearCabecalho(paginas: PaginaPdf[], avisos: string[]): CabecalhoCurriculo {
  const primeira = paginas.slice(0, 1);
  const linhas = agruparLinhas(primeira, TOLERANCIA_LINHA_CABECALHO, false);

  const curso = valorAposRotulo(linhas, "Curso:");
  let cursoCodigo: string | null = null;
  let cursoNome: string | null = null;
  if (curso) {
    const m = curso.match(/^(\S+)\s+-\s+(.+)$/);
    if (m) {
      cursoCodigo = m[1];
      cursoNome = m[2];
    } else {
      cursoNome = curso;
      avisos.push(`Linha de curso sem o padrão "<código> - <nome>": "${curso}".`);
    }
  } else {
    avisos.push("Curso não encontrado no cabeçalho do relatório.");
  }

  const versao = valorAposRotulo(linhas, "Versão:");
  const lida = versao ? lerVersao(versao) : null;
  if (!versao) avisos.push("Versão do currículo não encontrada no cabeçalho.");
  else if (!lida) avisos.push(`Versão fora do padrão AAAA-S: "${versao}".`);

  const estrutura: NaturezaCurriculo[] = [];
  for (const linha of linhas) {
    const cels = celulas(linha);
    if (cels.length < 2) continue;
    const natureza = cels[0].texto;
    const nucleo = RE_NUCLEO.test(natureza);
    if (!nucleo && !(natureza in SECOES)) continue;
    if (cels[0].y > 300) continue;
    const numero = (faixa: Faixa) => {
      const c = cels.find((x) => naFaixa(x, faixa));
      return c && /^\d+$/.test(c.texto) ? Number(c.texto) : null;
    };
    const nivel = cels.find((x) => naFaixa(x, COL_EST_PRIMEIRO_NIVEL))?.texto;
    estrutura.push({
      natureza,
      secao: nucleo ? null : SECOES[natureza],
      primeiroNivel: nivel === "Sim" ? true : nivel === "Não" ? false : null,
      chMinima: numero(COL_EST_CH_MINIMA),
      chMaxima: numero(COL_EST_CH_MAXIMA),
    });
  }

  return {
    cursoCodigo,
    cursoNome,
    versao,
    anoInicio: lida?.ano ?? null,
    semestreVersao: lida?.semestre ?? null,
    revisaoVersao: lida?.revisao ?? null,
    situacaoVersao: valorAposRotulo(linhas, "Situação da versão:"),
    dataInicio: valorAposRotulo(linhas, "Data de início:"),
    qtdePeriodos: inteiro(valorAposRotulo(linhas, "Número de períodos:")),
    periodosMinimo: inteiro(valorAposRotulo(linhas, "Número mínimo de períodos:")),
    periodosMaximo: inteiro(valorAposRotulo(linhas, "Número máximo de períodos:")),
    cargaHorariaTotal: inteiro(valorAposRotulo(linhas, "Carga horária total:")),
    periodoBase: valorAposRotulo(linhas, "Período base:"),
    estrutura,
    limites: parsearLimites(linhas),
  };
}

function parsearLinhaRequisito(linha: LinhaPdf, tipo: string): LinhaRequisito {
  const texto = textoDaFaixa(linha, COL_DET_TEXTO) ?? "";
  const bloco = textoDaFaixa(linha, COL_DET_BLOCO);
  const ref = texto.match(RE_REF_DISCIPLINA);
  const numerico = /^\d+$/.test(texto);
  return {
    tipo,
    bloco,
    codigo: ref ? ref[1] : null,
    nome: ref ? ref[2] : null,
    valor: numerico ? Number(texto) : null,
    textoBruto: texto,
  };
}

export function parsearCurriculoSie(paginas: PaginaPdf[]): RelatorioCurriculo {
  const avisos: string[] = [];
  const cabecalho = parsearCabecalho(paginas, avisos);
  const componentes: ComponenteCurriculo[] = [];

  let secao: Secao | null = null;
  let nucleo: string | null = null;
  let atual: ComponenteCurriculo | null = null;
  let modo: "pre" | "eq" | null = null;

  const registrarPagina = (pagina: number) => {
    if (atual && !atual.paginas.includes(pagina)) atual.paginas.push(pagina);
  };

  for (const linha of agruparLinhas(paginas, TOLERANCIA_LINHA, true)) {
    const marcador = textoDaFaixa(linha, COL_PERIODO);
    if (marcador !== null && marcador.startsWith("Período")) {
      if (secao === null) {
        avisos.push(`Página ${linha.pagina}: bloco de disciplina antes de qualquer cabeçalho de seção.`);
      }
      atual = {
        secao: secao ?? "OBRIGATORIAS",
        nucleo,
        periodo: null,
        codigo: "",
        nome: "",
        tipo: "",
        situacao: null,
        creditos: null,
        chTeorica: null,
        chPratica: null,
        chTotal: null,
        tipoNota: null,
        unidadeCodigo: null,
        unidadeNome: null,
        preRequisitos: [],
        equivalencias: [],
        paginas: [linha.pagina],
      };
      componentes.push(atual);
      modo = null;
      continue;
    }

    const titulo = tituloCentralizado(linha);
    if (titulo !== null && !TITULOS_DO_RELATORIO.has(titulo)) {
      const nova = secaoDoTitulo(titulo);
      if (nova === null) {
        avisos.push(
          `Página ${linha.pagina}: seção "${titulo}" desconhecida; as disciplinas dela ficam de fora.`,
        );
      }
      secao = nova ?? "DESCONHECIDA";
      nucleo = RE_NUCLEO.test(titulo) ? titulo : null;
      continue;
    }

    if (atual === null) continue;

    const tipo = textoDaFaixa(linha, COL_TIPO);
    if (tipo !== null && TIPOS_COMPONENTE.has(tipo)) {
      atual.tipo = tipo;
      atual.periodo = inteiro(textoDaFaixa(linha, COL_PERIODO));
      atual.situacao = textoDaFaixa(linha, COL_SITUACAO);
      atual.creditos = inteiro(textoDaFaixa(linha, COL_CREDITOS));
      atual.chTeorica = inteiro(textoDaFaixa(linha, COL_TEORICA));
      atual.chPratica = inteiro(textoDaFaixa(linha, COL_PRATICA));
      atual.chTotal = inteiro(textoDaFaixa(linha, COL_TOTAL));
      registrarPagina(linha.pagina);
      continue;
    }

    const codigo = textoDaFaixa(linha, COL_CODIGO);
    if (codigo !== null && RE_CODIGO.test(codigo) && atual.codigo === "") {
      atual.codigo = codigo;
      atual.nome = textoDaFaixa(linha, COL_NOME) ?? "";
      registrarPagina(linha.pagina);
      continue;
    }

    const rotulo = textoDaFaixa(linha, COL_ROTULO);
    if (rotulo === null) continue;

    if (rotulo.startsWith("Tipo de nota")) {
      atual.tipoNota = textoDaFaixa(linha, COL_VALOR_NOTA);
      continue;
    }
    if (rotulo.startsWith("Unidade Acadêmica")) {
      const valor = textoDaFaixa(linha, COL_VALOR_UNIDADE);
      const m = valor?.match(/^(\S+)\s+-\s+(.+)$/);
      atual.unidadeCodigo = m ? m[1] : null;
      atual.unidadeNome = m ? m[2] : (valor ?? null);
      continue;
    }
    if (rotulo.startsWith("Pré-Requisitos")) {
      modo = "pre";
      continue;
    }
    if (rotulo.startsWith("Equivalências")) {
      modo = "eq";
      continue;
    }
    if (TIPOS_REQUISITO.has(rotulo) && modo !== null) {
      const item = parsearLinhaRequisito(linha, rotulo);
      (modo === "pre" ? atual.preRequisitos : atual.equivalencias).push(item);
      registrarPagina(linha.pagina);
      continue;
    }
    // Os subcabeçalhos ("Disciplina", "Bloco", "Tipo") e as linhas "Não possui ..." caem aqui e são
    // ignorados de propósito.
  }

  for (const c of componentes) {
    const id = c.codigo || "(sem código)";
    if (!c.codigo) avisos.push("Bloco de disciplina sem código (layout inesperado).");
    if (!c.nome) avisos.push(`${id}: bloco sem nome.`);
    if (c.chTotal === null) avisos.push(`${id}: bloco sem carga horária total.`);
    if (c.situacao !== null && c.situacao !== "Ativa") {
      avisos.push(`${id}: situação "${c.situacao}" (o dataset assume disciplinas ativas).`);
    }
    if (
      c.chTeorica !== null &&
      c.chPratica !== null &&
      c.chTotal !== null &&
      c.chTeorica + c.chPratica !== c.chTotal
    ) {
      avisos.push(`${id}: chTeorica (${c.chTeorica}) + chPratica (${c.chPratica}) != chTotal (${c.chTotal}).`);
    }
    const blocosPre = new Set(c.preRequisitos.map((p) => p.bloco));
    if (blocosPre.size > 1) {
      avisos.push(
        `${id}: pré-requisitos em ${blocosPre.size} blocos distintos, ou seja, uma alternativa (OU) ` +
          "que o modelo de aresta disciplina→disciplina não representa.",
      );
    }
  }

  return { cabecalho, componentes, avisos };
}
