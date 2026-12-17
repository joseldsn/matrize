import { createHash, randomUUID } from "node:crypto";

import {
  Prisma,
  StatusMatriz,
  StatusPeriodo,
  StatusValidacaoDado,
  TipoPreRequisito,
  type DiaSemana,
} from "@prisma/client";

import { auditar } from "@/lib/auditoria";
import { db } from "@/lib/db";
import { RecursoDuplicado, RegraDeNegocio } from "@/lib/erros";
import { extrairItensPdf } from "@/lib/pdf/extrair-itens";
import { ehHistoricoVisualGrade } from "@/modules/grade-importacao/parser-pdf";
import { PdfNaoReconhecido } from "@/modules/grade-importacao/service";
import {
  dedupeMesclarHorarios,
  detectarPeriodoDocumento,
  ehRelatorioOfertasTabular,
  ehRelatorioOfertasUfu,
  parsePdfOfertas,
  parsearCabecalhoOfertas,
  type CabecalhoOfertas,
  type OfertaParseada,
} from "@/modules/ofertas-importacao/parser-pdf";
import {
  atualizacaoDaTurma,
  dataDasVagas,
  ordemForaDoRelatorio,
  SALA_MAX,
  salaDaOferta,
  type AtualizacaoDaTurma,
  type DadosDaTurma,
  type MudancaDaTurma,
  type TurmaForaDoRelatorio,
} from "@/modules/ofertas-importacao/sincronizar";

import {
  campusDoRelatorio,
  colunaDasOptativas,
  contarPorNatureza,
  cursoDoCabecalho,
  matrizDoCurriculo,
  nomeSugeridoDaMatriz,
  type CursoDoCurriculo,
  type DisciplinaDoCurriculo,
  type MatrizDoCurriculo,
  type NaturezaDisciplina,
} from "./curriculo";
import { blocosDoCurriculo, type ResumoDoPlano } from "./equivalencias";
import {
  aplicarPlanoDeEquivalencias,
  planejarEquivalencias,
  type PlanoDeEquivalencias,
  type ResultadoEquivalencias,
} from "./equivalencias-service";
import { ehRelatorioCurriculoSie, parsearCurriculoSie } from "./parser-curriculo";
import { motivoSemImportacao } from "./revisao";

export const DATASET_PDF_SIE = "pdf-sie-admin";

export const CURSO_NOVO = "novo";

const TURMA_MAX = 20;

export interface ArquivoSie {
  nome: string;
  buffer: Buffer;
}

interface LeituraCurriculo {
  arquivo: string;
  matriz: MatrizDoCurriculo;
}

interface LeituraOfertas {
  arquivo: string;
  cabecalho: CabecalhoOfertas;
  curso: CursoDoCurriculo;
  ofertas: OfertaParseada[];
  avisos: string[];
}

interface Leitura {
  curriculo: LeituraCurriculo | null;
  ofertas: LeituraOfertas | null;
}

async function lerArquivos(arquivos: readonly ArquivoSie[]): Promise<Leitura> {
  const leitura: Leitura = { curriculo: null, ofertas: null };
  for (const { nome, buffer } of arquivos) {
    const paginas = await extrairItensPdf(buffer);
    if (ehRelatorioCurriculoSie(paginas)) {
      if (leitura.curriculo) {
        throw new PdfNaoReconhecido(
          "Foram enviados dois relatórios de currículo.",
          "Envie um currículo por vez, com a oferta do mesmo curso se quiser os horários.",
        );
      }
      leitura.curriculo = { arquivo: nome, matriz: matrizDoCurriculo(parsearCurriculoSie(paginas)) };
      continue;
    }
    if (ehRelatorioOfertasUfu(paginas)) {
      if (leitura.ofertas) {
        throw new PdfNaoReconhecido("Foram enviados dois relatórios de oferta.", "Envie a oferta de um semestre por vez.");
      }
      const cabecalho = parsearCabecalhoOfertas(paginas);
      const { ofertas, avisos } = parsePdfOfertas(paginas);
      if (ofertas.length === 0) {
        throw new PdfNaoReconhecido(`Nenhuma turma reconhecida em ${nome}.`, "Confira se o texto do PDF é selecionável e envie de novo.");
      }
      const periodo = detectarPeriodoDocumento(ofertas);
      cabecalho.ano = periodo?.ano ?? null;
      cabecalho.semestre = periodo?.semestre ?? null;
      leitura.ofertas = { arquivo: nome, cabecalho, curso: cursoDoCabecalho(cabecalho.cursoCodigo, cabecalho.cursoNome), ofertas, avisos };
      continue;
    }
    if (ehRelatorioOfertasTabular(paginas)) {
      throw new PdfNaoReconhecido(
        `${nome} é o relatório de oferta com nomes de professores, que não traz horários nem salas.`,
        "Para os horários, envie o relatório Oferta de Disciplinas UFU (por Curso), o 11.02.03.99.02.",
      );
    }
    if (ehHistoricoVisualGrade(paginas)) {
      throw new PdfNaoReconhecido(
        `${nome} é um Histórico Visual, documento de aluno.`,
        "Para a matriz, envie o relatório Currículo dos Cursos (11.02.01.99.13).",
      );
    }
    throw new PdfNaoReconhecido(
      `${nome} não é um relatório que o MATRIZE lê.`,
      "Envie o Currículo dos Cursos (11.02.01.99.13) ou a Oferta de Disciplinas UFU por Curso (11.02.03.99.02), com texto selecionável.",
    );
  }

  const codigoCurriculo = leitura.curriculo?.matriz.curso.codigo;
  const codigoOfertas = leitura.ofertas?.curso.codigo;
  if (codigoCurriculo && codigoOfertas && codigoCurriculo !== codigoOfertas) {
    throw new PdfNaoReconhecido(
      `Os relatórios são de cursos diferentes (${codigoCurriculo} e ${codigoOfertas}).`,
      "Envie o currículo e a oferta do mesmo curso.",
    );
  }
  return leitura;
}

export interface CursoOpcaoSie {
  id: string;
  nome: string;
  codigo: string | null;
}

export type ComoAchouCurso = "codigo" | "nome" | "escolha" | "ambiguo" | "nenhum";

export interface PreviaCurso {
  escolha: string;
  como: ComoAchouCurso;
  opcoes: CursoOpcaoSie[];
  doRelatorio: CursoDoCurriculo & { campus: string | null };
  podeCriar: boolean;
  coordenacao: string[];
}

export interface MatrizExistenteSie {
  id: string;
  nome: string;
  status: StatusMatriz;
  qtdeDisciplinas: number;
}

export interface PreviaMatriz {
  arquivo: string;
  versao: string | null;
  anoInicio: number | null;
  situacaoVersao: string | null;
  existente: MatrizExistenteSie | null;
  nomeSugerido: string;
  qtdePeriodos: number;
  carga: MatrizDoCurriculo["carga"];
  chMaximaSemestre: number | null;
  disciplinas: DisciplinaDoCurriculo[];
  porNatureza: Record<NaturezaDisciplina, number>;
  preRequisitos: number;
  equivalencias: ResumoDoPlano;
  avisos: string[];
  impedimentos: string[];
}

export type SituacaoTurmaSie = "nova" | "ja-existe" | "sem-disciplina" | "sem-turma";

export interface HorarioSie {
  diaSemana: DiaSemana;
  horaInicio: string;
  horaFim: string;
  sala: string | null;
}

export interface TurmaPrevia {
  chave: string;
  codigo: string;
  nome: string;
  turma: string | null;
  docentes: string | null;
  sala: string | null;
  vagas: number | null;
  vagasOcupadas: number | null;
  escopo: string | null;
  horarios: HorarioSie[];
  situacao: SituacaoTurmaSie;
  matriz: string | null;
  mudancas: MudancaDaTurma[];
  alunosNaSemana: number;
  avisos: string[];
}

export interface PeriodoExistenteSie {
  id: string;
  nome: string;
  status: StatusPeriodo;
  qtdeOfertas: number;
}

export interface PreviaHorarios {
  arquivo: string;
  ano: number | null;
  semestre: number | null;
  nome: string;
  campus: string | null;
  dataRelatorio: string | null;
  existente: PeriodoExistenteSie | null;
  turmas: TurmaPrevia[];
  foraDoRelatorio: TurmaForaDoRelatorio[];
  avisos: string[];
}

export interface PreviaSie {
  universidade: { id: string; sigla: string; nome: string };
  curso: PreviaCurso;
  matriz: PreviaMatriz | null;
  horarios: PreviaHorarios | null;
  plano: PlanoSie;
  assinatura: string;
}

export interface PlanoSie {
  criarCurso: boolean;
  criarMatriz: boolean;
  periodo: "criar" | "complementar" | null;
  turmasNovas: number;
  turmasComMudanca: number;
  atualizaEquivalencias: boolean;
  nadaAFazer: string | null;
}

export interface EscolhasSie {
  universidadeId: string;
  curso?: string;
}

function normalizarNome(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

async function resolverCurso(universidadeId: string, doRelatorio: CursoDoCurriculo, escolha: string | undefined) {
  const todos = await db.curso.findMany({
    where: { universidadeId },
    select: { id: true, nome: true, codigo: true, ativo: true },
    orderBy: { nome: "asc" },
  });
  const cursos = todos.filter((c) => c.ativo).map(({ ativo: _ativo, ...c }) => c);
  const codigo = doRelatorio.codigo;
  const nome = doRelatorio.nome ? normalizarNome(doRelatorio.nome) : null;
  const podeCriar = nome !== null && !todos.some((c) => normalizarNome(c.nome) === nome);
  const porCodigo = codigo ? cursos.filter((c) => c.codigo?.toUpperCase() === codigo) : [];
  const porNome = nome ? cursos.filter((c) => normalizarNome(c.nome) === nome) : [];
  const primeiro = new Set([...porCodigo, ...porNome].map((c) => c.id));
  const opcoes = [...cursos.filter((c) => primeiro.has(c.id)), ...cursos.filter((c) => !primeiro.has(c.id))];

  const resposta = (escolhido: string, como: ComoAchouCurso) => ({ escolha: escolhido, como, opcoes, podeCriar });
  if (escolha === CURSO_NOVO && podeCriar) return resposta(CURSO_NOVO, "escolha");
  if (escolha && cursos.some((c) => c.id === escolha)) return resposta(escolha, "escolha");
  if (porCodigo.length === 1) return resposta(porCodigo[0]!.id, "codigo");
  if (porCodigo.length > 1) return resposta("", "ambiguo");
  if (porNome.length === 1) return resposta(porNome[0]!.id, "nome");
  if (porNome.length > 1) return resposta("", "ambiguo");
  return resposta(podeCriar ? CURSO_NOVO : "", "nenhum");
}

interface DisciplinaDoPool {
  id: string | null;
  codigo: string;
  matrizNome: string;
}

async function poolDoCurso(cursoId: string | null, anoDoCurriculo: number | null, novas: DisciplinaDoCurriculo[] | null, nomeNova: string) {
  const pool = new Map<string, DisciplinaDoPool>();
  for (const d of novas ?? []) pool.set(d.codigo, { id: null, codigo: d.codigo, matrizNome: nomeNova });
  if (!cursoId) return pool;
  const matrizes = await db.matrizCurricular.findMany({
    where: { cursoId, ativa: true, status: { in: [StatusMatriz.PUBLICADA, StatusMatriz.RASCUNHO] } },
    select: {
      nome: true,
      anoInicio: true,
      status: true,
      disciplinas: { where: { ativa: true }, select: { id: true, codigo: true } },
    },
  });
  const ordem = (m: (typeof matrizes)[number]) => (m.anoInicio === anoDoCurriculo ? 0 : m.status === StatusMatriz.PUBLICADA ? 1 : 2);
  matrizes.sort((a, b) => ordem(a) - ordem(b) || b.anoInicio - a.anoInicio);
  for (const m of matrizes) {
    for (const d of m.disciplinas) {
      const codigo = d.codigo.toUpperCase();
      if (!pool.has(codigo)) pool.set(codigo, { id: d.id, codigo, matrizNome: m.nome });
    }
  }
  return pool;
}

function horariosValidos(o: OfertaParseada, avisos: string[]): HorarioSie[] {
  const { horarios } = dedupeMesclarHorarios(o.horarios);
  return horarios
    .filter((h) => {
      if (h.horaInicio < h.horaFim) return true;
      avisos.push(`Horário ${h.horaInicio} às ${h.horaFim} fora de ordem; fica de fora.`);
      return false;
    })
    .map((h) => ({
      diaSemana: h.diaSemana,
      horaInicio: h.horaInicio,
      horaFim: h.horaFim,
      sala: h.sala?.trim().slice(0, SALA_MAX) || null,
    }));
}

const SELECT_TURMA_DO_PERIODO = {
  id: true,
  disciplinaId: true,
  turma: true,
  ativa: true,
  professor: true,
  sala: true,
  vagas: true,
  vagasOcupadas: true,
  escopoMatricula: true,
  disciplina: { select: { codigo: true } },
  horarios: { select: { diaSemana: true, horaInicio: true, horaFim: true, sala: true } },
  _count: { select: { planejamentos: true } },
} satisfies Prisma.OfertaDisciplinaSelect;

type TurmaDoPeriodo = Prisma.OfertaDisciplinaGetPayload<{ select: typeof SELECT_TURMA_DO_PERIODO }>;

const dadosDaOferta = (o: TurmaDoPeriodo): DadosDaTurma => ({
  professor: o.professor,
  sala: o.sala,
  vagas: o.vagas,
  vagasOcupadas: o.vagasOcupadas,
  escopoMatricula: o.escopoMatricula,
  horarios: o.horarios,
});

const dadosDoRelatorio = (t: TurmaPrevia): DadosDaTurma => ({
  professor: t.docentes,
  sala: t.sala,
  vagas: t.vagas,
  vagasOcupadas: t.vagasOcupadas,
  escopoMatricula: t.escopo,
  horarios: t.horarios,
});

interface PlanoCompleto {
  previa: PreviaSie;
  leitura: Leitura;
  equivalencias: PlanoDeEquivalencias | null;
  turmasNovas: (TurmaPrevia & { disciplinaId: string | null; codigoDisciplina: string })[];
  turmasComMudanca: { ofertaId: string; relatorio: DadosDaTurma; atualizacao: AtualizacaoDaTurma }[];
  nomeMatriz: string;
}

async function montarPlano(
  arquivos: readonly ArquivoSie[],
  escolhas: EscolhasSie,
  nomes: { matriz?: string } = {},
): Promise<PlanoCompleto> {
  const universidade = await db.universidade.findUnique({
    where: { id: escolhas.universidadeId },
    select: { id: true, sigla: true, nome: true, ativa: true },
  });
  if (!universidade || !universidade.ativa) throw new RegraDeNegocio("Escolha uma universidade ativa.");

  const leitura = await lerArquivos(arquivos);
  if (!leitura.curriculo && !leitura.ofertas) throw new RegraDeNegocio("Envie ao menos um PDF.");
  const base = leitura.curriculo?.matriz.curso ?? leitura.ofertas!.curso;
  const doRelatorio: PreviaCurso["doRelatorio"] = {
    ...base,
    grau: base.grau ?? leitura.ofertas?.curso.grau ?? null,
    turno: base.turno ?? leitura.ofertas?.curso.turno ?? null,
    campus: campusDoRelatorio(leitura.ofertas?.cabecalho.campus ?? null),
  };
  const achado = await resolverCurso(universidade.id, doRelatorio, escolhas.curso);
  const cursoId = achado.escolha && achado.escolha !== CURSO_NOVO ? achado.escolha : null;
  const coordenacao = cursoId
    ? (
        await db.coordenacaoCurso.findMany({
          where: { cursoId, ativa: true, usuario: { ativo: true } },
          select: { usuario: { select: { nome: true } } },
        })
      ).map((c) => c.usuario.nome)
    : [];

  let matriz: PreviaMatriz | null = null;
  let equivalencias: PlanoDeEquivalencias | null = null;
  let nomeMatriz = "";
  if (leitura.curriculo) {
    const m = leitura.curriculo.matriz;
    const doCurso = cursoId
      ? await db.matrizCurricular.findMany({
          where: { cursoId },
          select: { id: true, nome: true, anoInicio: true, status: true, _count: { select: { disciplinas: true } } },
          orderBy: { anoInicio: "desc" },
        })
      : [];
    const existente = m.anoInicio !== null ? doCurso.find((x) => x.anoInicio === m.anoInicio) : undefined;
    const nomeSugerido = nomeSugeridoDaMatriz(
      m.versao,
      m.anoInicio,
      doCurso.map((x) => x.nome),
    );
    nomeMatriz = (nomes.matriz?.trim() || nomeSugerido).slice(0, 255);
    const doCursoEscolhido = cursoId ? await db.curso.findUnique({ where: { id: cursoId }, select: { campus: true } }) : null;
    equivalencias = await planejarEquivalencias({
      universidadeId: universidade.id,
      matriz: existente ? { id: existente.id, publicada: existente.status !== StatusMatriz.RASCUNHO } : null,
      codigosNovos: existente ? [] : m.disciplinas.map((d) => d.codigo),
      campus: doCursoEscolhido?.campus ?? doRelatorio.campus,
      blocos: blocosDoCurriculo(m.equivalencias),
    });
    matriz = {
      arquivo: leitura.curriculo.arquivo,
      versao: m.versao,
      anoInicio: m.anoInicio,
      situacaoVersao: m.situacaoVersao,
      existente: existente
        ? { id: existente.id, nome: existente.nome, status: existente.status, qtdeDisciplinas: existente._count.disciplinas }
        : null,
      nomeSugerido,
      qtdePeriodos: m.qtdePeriodos,
      carga: m.carga,
      chMaximaSemestre: m.chMaximaSemestre,
      disciplinas: m.disciplinas,
      porNatureza: contarPorNatureza(m.disciplinas),
      preRequisitos: m.disciplinas.reduce((n, d) => n + d.preRequisitos.length, 0),
      equivalencias: equivalencias.resumo,
      avisos: m.avisos,
      impedimentos: m.impedimentos,
    };
  }
  const criarMatriz = !!matriz && !matriz.existente && matriz.impedimentos.length === 0 && achado.escolha !== "";

  let horarios: PreviaHorarios | null = null;
  const turmasNovas: PlanoCompleto["turmasNovas"] = [];
  const turmasComMudanca: PlanoCompleto["turmasComMudanca"] = [];
  if (leitura.ofertas) {
    const o = leitura.ofertas;
    const { ano, semestre } = o.cabecalho;
    const periodo =
      cursoId && ano !== null && semestre !== null
        ? await db.periodoLetivo.findUnique({
            where: { cursoId_ano_semestre: { cursoId, ano, semestre } },
            select: { id: true, nome: true, status: true, ofertas: { select: SELECT_TURMA_DO_PERIODO } },
          })
        : null;
    const chaveDaOferta = (x: { disciplinaId: string; turma: string }) => `${x.disciplinaId}|${x.turma.toUpperCase()}`;
    const jaNoPeriodo = new Map(periodo?.ofertas.map((x) => [chaveDaOferta(x), x]) ?? []);
    const noRelatorio = new Set<string>();
    const pool = await poolDoCurso(
      cursoId,
      matriz?.anoInicio ?? null,
      criarMatriz ? matriz!.disciplinas : null,
      criarMatriz ? nomeMatriz : "",
    );

    const vistas = new Set<string>();
    const turmas: TurmaPrevia[] = o.ofertas.map((of, i) => {
      const avisos = [...of.avisos];
      const turma = of.turma?.trim().toUpperCase().slice(0, TURMA_MAX) || null;
      const ref = pool.get(of.codigo.toUpperCase()) ?? null;
      const chave = `${i}|${of.codigo}|${turma ?? ""}`;
      const existente = ref?.id && turma ? jaNoPeriodo.get(`${ref.id}|${turma}`) : undefined;
      let situacao: SituacaoTurmaSie;
      if (!turma) situacao = "sem-turma";
      else if (!ref) situacao = "sem-disciplina";
      else if (existente) situacao = "ja-existe";
      else if (vistas.has(`${ref.codigo}|${turma}`)) {
        situacao = "ja-existe";
        avisos.push("Turma repetida no relatório; vale a primeira.");
      } else situacao = "nova";
      if (ref && turma) vistas.add(`${ref.codigo}|${turma}`);
      const linha: TurmaPrevia = {
        chave,
        codigo: of.codigo,
        nome: of.nome,
        turma,
        docentes: of.docentes?.slice(0, 255) ?? null,
        sala: salaDaOferta(of.horarios),
        vagas: of.vagas,
        vagasOcupadas: of.vagasOcupadas,
        escopo: of.escopo?.slice(0, 255) ?? null,
        horarios: horariosValidos(of, avisos),
        situacao,
        matriz: ref?.matrizNome ?? null,
        mudancas: [],
        alunosNaSemana: existente?._count.planejamentos ?? 0,
        avisos,
      };
      if (situacao === "nova") turmasNovas.push({ ...linha, disciplinaId: ref!.id, codigoDisciplina: ref!.codigo });
      if (existente && !noRelatorio.has(chaveDaOferta(existente))) {
        noRelatorio.add(chaveDaOferta(existente));
        const relatorio = dadosDoRelatorio(linha);
        const atualizacao = atualizacaoDaTurma(dadosDaOferta(existente), relatorio);
        if (atualizacao) {
          linha.mudancas = atualizacao.mudancas;
          turmasComMudanca.push({ ofertaId: existente.id, relatorio, atualizacao });
        }
      }
      return linha;
    });

    horarios = {
      arquivo: o.arquivo,
      ano,
      semestre,
      nome: periodo?.nome ?? (ano !== null && semestre !== null ? `${ano}/${semestre}` : ""),
      campus: o.cabecalho.campus,
      dataRelatorio: o.cabecalho.dataRelatorio,
      existente: periodo ? { id: periodo.id, nome: periodo.nome, status: periodo.status, qtdeOfertas: periodo.ofertas.length } : null,
      turmas,
      foraDoRelatorio: (periodo?.ofertas ?? [])
        .filter((x) => x.ativa && !noRelatorio.has(chaveDaOferta(x)))
        .map((x) => ({ codigo: x.disciplina.codigo, turma: x.turma, alunosNaSemana: x._count.planejamentos }))
        .sort(ordemForaDoRelatorio),
      avisos: o.avisos,
    };
  }

  const semCurso = achado.escolha === "";
  const periodoArquivado = horarios?.existente?.status === StatusPeriodo.ARQUIVADO;
  const semSemestre = !!horarios && (horarios.ano === null || horarios.semestre === null);
  const periodoAcao =
    horarios && !semCurso && !periodoArquivado && !semSemestre && (turmasNovas.length > 0 || turmasComMudanca.length > 0)
      ? horarios.existente
        ? ("complementar" as const)
        : ("criar" as const)
      : null;
  const atualizaEquivalencias = Boolean(matriz?.existente && equivalencias?.mudam);
  const nadaAFazer = semCurso
    ? "Escolha o curso."
    : criarMatriz || periodoAcao || atualizaEquivalencias
      ? null
      : [
          matriz?.existente ? `A matriz ${matriz.existente.nome} já existe, e o relatório não muda nada nela.` : null,
          matriz && !matriz.existente && matriz.impedimentos.length ? "A matriz não pode ser criada com este relatório." : null,
          !horarios ? "O relatório de currículo não traz horários nem salas." : null,
          periodoArquivado ? `A oferta ${horarios!.existente!.nome} está arquivada e não recebe turmas.` : null,
          horarios && semSemestre ? "O relatório de oferta não diz o semestre." : null,
          horarios && !periodoArquivado && !semSemestre && turmasNovas.length === 0
            ? horarios.turmas.some((t) => t.situacao === "ja-existe")
              ? "Todas as turmas do relatório já estão na oferta, sem mudança."
              : "Nenhuma turma do relatório tem disciplina numa matriz do curso."
            : null,
        ]
          .filter(Boolean)
          .join(" ") || "Nada a importar.";

  const plano: PlanoSie = {
    criarCurso: achado.escolha === CURSO_NOVO && (criarMatriz || periodoAcao !== null),
    criarMatriz,
    periodo: periodoAcao,
    turmasNovas: periodoAcao ? turmasNovas.length : 0,
    turmasComMudanca: periodoAcao ? turmasComMudanca.length : 0,
    atualizaEquivalencias,
    nadaAFazer,
  };
  const assinatura = createHash("sha256")
    .update(
      JSON.stringify({
        curso: achado.escolha,
        plano,
        matriz: criarMatriz ? { ano: matriz!.anoInicio, d: matriz!.disciplinas.length } : null,
        equivalencias: equivalencias
          ? { novas: equivalencias.novas.map((n) => n.chave).sort(), informativas: equivalencias.informativas.length }
          : null,
        periodo: horarios?.existente?.id ?? null,
        turmas: periodoAcao ? turmasNovas.map((t) => `${t.codigoDisciplina}|${t.turma}`).sort() : [],
        mudancas: periodoAcao ? turmasComMudanca.map((t) => `${t.ofertaId}|${JSON.stringify(t.atualizacao.mudancas)}`).sort() : [],
      }),
    )
    .digest("hex")
    .slice(0, 16);

  return {
    previa: {
      universidade: { id: universidade.id, sigla: universidade.sigla, nome: universidade.nome },
      curso: { ...achado, doRelatorio, coordenacao },
      matriz,
      horarios,
      plano,
      assinatura,
    },
    leitura,
    equivalencias,
    turmasNovas: periodoAcao ? turmasNovas : [],
    turmasComMudanca: periodoAcao ? turmasComMudanca : [],
    nomeMatriz,
  };
}

export async function gerarPreviaSie(arquivos: readonly ArquivoSie[], escolhas: EscolhasSie): Promise<PreviaSie> {
  return (await montarPlano(arquivos, escolhas)).previa;
}

export interface EscolhasAplicarSie extends EscolhasSie {
  curso: string;
  nomeMatriz?: string;
  atualizarExistentes?: boolean;
  assinatura: string;
}

export interface ResultadoSie {
  cursoId: string;
  cursoNome: string;
  cursoCriado: boolean;
  matriz: { id: string; nome: string; disciplinas: number; preRequisitos: number } | null;
  equivalencias: ResultadoEquivalencias | null;
  periodo: { id: string; nome: string; criado: boolean; turmas: number; horarios: number; turmasAtualizadas: number } | null;
}

export async function aplicarImportacaoSie(
  usuarioId: string,
  arquivos: readonly ArquivoSie[],
  escolhas: EscolhasAplicarSie,
): Promise<ResultadoSie> {
  // O nome da matriz fica fora da assinatura porque o admin pode trocá-lo depois da prévia.
  const plano = await montarPlano(arquivos, escolhas, { matriz: escolhas.nomeMatriz });
  const { previa, leitura } = plano;
  if (previa.assinatura !== escolhas.assinatura) {
    throw new RegraDeNegocio("O curso mudou desde a prévia: alguém importou ou editou no meio. Leia os arquivos de novo.");
  }
  const atualizar = Boolean(escolhas.atualizarExistentes);
  const motivo = motivoSemImportacao(previa.plano, atualizar);
  if (motivo) throw new RegraDeNegocio(motivo);
  if (plano.nomeMatriz.length < 2 && previa.plano.criarMatriz) throw new RegraDeNegocio("Dê um nome à matriz.");

  const fonte = arquivos.map((a) => ({
    documento: a.nome.slice(0, 255),
    sha256: createHash("sha256").update(a.buffer).digest("hex"),
    bytes: a.buffer.length,
  }));
  const documentoDe = (arquivo: string) => fonte.find((f) => f.documento === arquivo.slice(0, 255))?.documento ?? arquivo.slice(0, 255);
  const coletadoEm = new Date();
  const doRelatorio = previa.curso.doRelatorio;

  const resultado = await db.$transaction(
    async (tx) => {
      const lote = await tx.importacaoLote.create({
        data: {
          dataset: DATASET_PDF_SIE,
          versao: fonte[0]!.sha256.slice(0, 12),
          executor: usuarioId,
          resumo: { status: "em_andamento" },
        },
        select: { id: true },
      });
      const proveniencia = (arquivo: string) => ({
        statusValidacao: StatusValidacaoDado.PENDENTE_CONFERENCIA,
        fonteDocumento: documentoDe(arquivo),
        coletadoEm,
        importacaoLoteId: lote.id,
      });

      let cursoId = previa.curso.escolha;
      let cursoNome = previa.curso.opcoes.find((c) => c.id === cursoId)?.nome ?? "";
      if (previa.plano.criarCurso) {
        try {
          const curso = await tx.curso.create({
            data: {
              universidadeId: previa.universidade.id,
              nome: doRelatorio.nome!.slice(0, 255),
              codigo: doRelatorio.codigo?.slice(0, 50) ?? null,
              grau: doRelatorio.grau,
              turno: doRelatorio.turno,
              campus: doRelatorio.campus?.slice(0, 120) ?? null,
            },
            select: { id: true, nome: true },
          });
          cursoId = curso.id;
          cursoNome = curso.nome;
        } catch (e) {
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
            throw new RecursoDuplicado("Já existe um curso com este nome na universidade. Leia os arquivos de novo e escolha o curso.");
          }
          throw e;
        }
      }

      let matrizResultado: ResultadoSie["matriz"] = null;
      const idPorCodigoNovo = new Map<string, string>();
      if (previa.plano.criarMatriz && previa.matriz && leitura.curriculo) {
        const m = previa.matriz;
        const origem = proveniencia(leitura.curriculo.arquivo);
        let matrizId: string;
        try {
          const criada = await tx.matrizCurricular.create({
            data: {
              cursoId,
              nome: plano.nomeMatriz,
              anoInicio: m.anoInicio!,
              qtdePeriodos: m.qtdePeriodos,
              chExigida: m.carga.total,
              chOptativas: m.carga.optativas,
              chComplementares: m.carga.complementares,
              chMaximaSemestre: m.chMaximaSemestre,
              ...origem,
            },
            select: { id: true },
          });
          matrizId = criada.id;
        } catch (e) {
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
            throw new RecursoDuplicado(`O curso já tem uma matriz com início em ${m.anoInicio}. Leia os arquivos de novo.`);
          }
          throw e;
        }

        const colunaOptativa = colunaDasOptativas(m.qtdePeriodos);
        const ordem = new Map<number, number>();
        const linhas = m.disciplinas.map((d) => {
          const coluna = d.periodo ?? colunaOptativa;
          const pos = ordem.get(coluna) ?? 0;
          ordem.set(coluna, pos + 1);
          const id = randomUUID();
          idPorCodigoNovo.set(d.codigo, id);
          return {
            id,
            matrizCurricularId: matrizId,
            codigo: d.codigo,
            nome: d.nome,
            periodoRecomendado: coluna,
            periodoVisual: coluna,
            ordemVisual: pos,
            cargaHoraria: d.cargaHoraria,
            tipo: d.tipo,
            chTeorica: d.chTeorica,
            chPratica: d.chPratica,
            unidadeOfertante: d.unidade,
            chVencidaMinima: d.chVencidaMinima,
            periodosVencidosMinimo: d.periodosVencidosMinimo,
            ...origem,
          };
        });
        await tx.disciplina.createMany({ data: linhas });

        const arestas = m.disciplinas.flatMap((d) =>
          d.preRequisitos.map((p) => ({
            matrizCurricularId: matrizId,
            disciplinaOrigemId: idPorCodigoNovo.get(p)!,
            disciplinaDestinoId: idPorCodigoNovo.get(d.codigo)!,
            tipo: TipoPreRequisito.OBRIGATORIO,
          })),
        );
        if (arestas.length) await tx.preRequisitoDisciplina.createMany({ data: arestas });

        const detalhes = m.disciplinas
          .filter((d) => d.requisitoTexto)
          .map((d) => ({
            disciplinaId: idPorCodigoNovo.get(d.codigo)!,
            preRequisitosTexto: d.requisitoTexto,
            statusValidacao: StatusValidacaoDado.PENDENTE_CONFERENCIA,
          }));
        if (detalhes.length) await tx.disciplinaDetalhe.createMany({ data: detalhes });

        matrizResultado = {
          id: matrizId,
          nome: plano.nomeMatriz,
          disciplinas: linhas.length,
          preRequisitos: arestas.length,
        };
      }

      let equivalenciasResultado: ResultadoSie["equivalencias"] = null;
      if (plano.equivalencias && (previa.plano.criarMatriz || previa.plano.atualizaEquivalencias)) {
        equivalenciasResultado = await aplicarPlanoDeEquivalencias(tx, plano.equivalencias, {
          cursoId,
          coletadoEm,
          importacaoLoteId: lote.id,
          idDaOrigemNova: new Map([...idPorCodigoNovo].map(([codigo, id]) => [codigo.toUpperCase(), id])),
        });
      }

      let periodoResultado: ResultadoSie["periodo"] = null;
      if (previa.plano.periodo && previa.horarios && leitura.ofertas) {
        const h = previa.horarios;
        const origem = proveniencia(leitura.ofertas.arquivo);
        const atualizacoes = atualizar ? plano.turmasComMudanca : [];
        let periodo = await tx.periodoLetivo.findUnique({
          where: { cursoId_ano_semestre: { cursoId, ano: h.ano!, semestre: h.semestre! } },
          select: { id: true, nome: true, status: true },
        });
        const criado = !periodo;
        if (!periodo) {
          periodo = await tx.periodoLetivo.create({
            data: { cursoId, nome: h.nome, ano: h.ano!, semestre: h.semestre!, ...origem },
            select: { id: true, nome: true, status: true },
          });
        } else {
          if (periodo.status === StatusPeriodo.ARQUIVADO)
            throw new RegraDeNegocio(`A oferta ${periodo.nome} está arquivada e não recebe turmas.`);
          if (plano.turmasNovas.length || atualizacoes.some((t) => t.atualizacao.voltaParaConferencia))
            await tx.periodoLetivo.update({ where: { id: periodo.id }, data: origem });
        }
        if (criado || atualizar)
          await tx.periodoLetivo.update({
            where: { id: periodo.id },
            data: { vagasAtualizadasEm: dataDasVagas(h.dataRelatorio, coletadoEm) },
          });

        const ja = new Set(
          (await tx.ofertaDisciplina.findMany({ where: { periodoLetivoId: periodo.id }, select: { disciplinaId: true, turma: true } })).map(
            (x) => `${x.disciplinaId}|${x.turma.toUpperCase()}`,
          ),
        );
        const ofertas = plano.turmasNovas
          .map((t) => ({ t, disciplinaId: t.disciplinaId ?? idPorCodigoNovo.get(t.codigoDisciplina) ?? null }))
          .filter(
            (x): x is { t: (typeof plano.turmasNovas)[number]; disciplinaId: string } =>
              !!x.disciplinaId && !ja.has(`${x.disciplinaId}|${x.t.turma}`),
          )
          .map(({ t, disciplinaId }) => ({
            id: randomUUID(),
            periodoLetivoId: periodo.id,
            disciplinaId,
            turma: t.turma!,
            professor: t.docentes,
            sala: t.sala,
            campus: h.campus?.slice(0, 120) ?? null,
            vagas: t.vagas,
            vagasOcupadas: t.vagasOcupadas,
            escopoMatricula: t.escopo,
            horarios: t.horarios,
            ...origem,
          }));
        if (ofertas.length !== plano.turmasNovas.length) {
          throw new RegraDeNegocio("A oferta mudou desde a prévia: alguém importou ou editou no meio. Leia os arquivos de novo.");
        }
        await tx.ofertaDisciplina.createMany({ data: ofertas.map(({ horarios: _h, ...o }) => o) });
        const aulas = ofertas.flatMap((o) => o.horarios.map((x) => ({ ofertaDisciplinaId: o.id, ...x })));
        if (aulas.length) await tx.horarioAula.createMany({ data: aulas });

        if (atualizacoes.length) {
          const hoje = new Map(
            (
              await tx.ofertaDisciplina.findMany({
                where: { id: { in: atualizacoes.map((t) => t.ofertaId) }, periodoLetivoId: periodo.id },
                select: SELECT_TURMA_DO_PERIODO,
              })
            ).map((x) => [x.id, x]),
          );
          for (const t of atualizacoes) {
            const atual = hoje.get(t.ofertaId);
            const deNovo = atual ? atualizacaoDaTurma(dadosDaOferta(atual), t.relatorio) : null;
            if (JSON.stringify(deNovo?.mudancas) !== JSON.stringify(t.atualizacao.mudancas)) {
              throw new RegraDeNegocio("A oferta mudou desde a prévia: alguém importou ou editou no meio. Leia os arquivos de novo.");
            }
            await tx.ofertaDisciplina.update({
              where: { id: t.ofertaId },
              data: { ...t.atualizacao.oferta, ...(t.atualizacao.voltaParaConferencia ? origem : {}) },
            });
          }
          const comAulasNovas = atualizacoes.filter((t) => t.atualizacao.horarios);
          if (comAulasNovas.length) {
            await tx.horarioAula.deleteMany({ where: { ofertaDisciplinaId: { in: comAulasNovas.map((t) => t.ofertaId) } } });
            await tx.horarioAula.createMany({
              data: comAulasNovas.flatMap((t) => t.atualizacao.horarios!.map((x) => ({ ofertaDisciplinaId: t.ofertaId, ...x }))),
            });
          }
        }
        periodoResultado = {
          id: periodo.id,
          nome: periodo.nome,
          criado,
          turmas: ofertas.length,
          horarios: aulas.length,
          turmasAtualizadas: atualizacoes.length,
        };
      }

      await tx.importacaoLote.update({
        where: { id: lote.id },
        data: {
          resumo: {
            status: "concluido",
            origem: "tela da administracao",
            arquivos: fonte,
            universidadeId: previa.universidade.id,
            cursoId,
            cursoCriado: previa.plano.criarCurso,
            matriz: matrizResultado,
            matrizExistente: previa.matriz?.existente?.id ?? null,
            equivalencias: equivalenciasResultado ? { ...equivalenciasResultado } : null,
            periodo: periodoResultado,
            dataRelatorio: previa.horarios?.dataRelatorio ?? null,
          },
        },
      });
      return { cursoId, cursoNome, matriz: matrizResultado, equivalencias: equivalenciasResultado, periodo: periodoResultado };
    },
    { timeout: 60000, maxWait: 10000 },
  );

  const arquivosAuditados = fonte.map((f) => ({ arquivo: f.documento, sha256: f.sha256 }));
  if (previa.plano.criarCurso) {
    await auditar({
      usuarioId,
      acao: "curso.criar",
      entidade: "Curso",
      entidadeId: resultado.cursoId,
      cursoId: resultado.cursoId,
      depois: { nome: resultado.cursoNome, universidadeId: previa.universidade.id, origem: "relatório da UFU" },
    });
  }
  if (resultado.matriz) {
    await auditar({
      usuarioId,
      acao: "grade.importar_pdf",
      entidade: "MatrizCurricular",
      entidadeId: resultado.matriz.id,
      cursoId: resultado.cursoId,
      depois: {
        nome: resultado.matriz.nome,
        criada: true,
        anoInicio: previa.matriz?.anoInicio,
        adicionadas: resultado.matriz.disciplinas,
        preRequisitos: resultado.matriz.preRequisitos,
        arquivos: arquivosAuditados,
      },
    });
  }
  if (resultado.equivalencias) {
    await auditar({
      usuarioId,
      acao: "equivalencia.importar_sie",
      entidade: "MatrizCurricular",
      entidadeId: (resultado.matriz?.id ?? previa.matriz?.existente?.id)!,
      cursoId: resultado.cursoId,
      depois: {
        nome: resultado.matriz?.nome ?? previa.matriz?.existente?.nome,
        novas: resultado.equivalencias.novas,
        informativas: resultado.equivalencias.informativas,
        arquivos: arquivosAuditados,
      },
    });
  }
  if (resultado.periodo) {
    await auditar({
      usuarioId,
      acao: "periodo.importar_pdf",
      entidade: "PeriodoLetivo",
      entidadeId: resultado.periodo.id,
      cursoId: resultado.cursoId,
      depois: {
        nome: resultado.periodo.nome,
        criado: resultado.periodo.criado,
        ano: previa.horarios?.ano,
        semestre: previa.horarios?.semestre,
        ofertasCriadas: resultado.periodo.turmas,
        horariosCriados: resultado.periodo.horarios,
        ofertasAtualizadas: resultado.periodo.turmasAtualizadas,
        dataRelatorio: previa.horarios?.dataRelatorio ?? null,
        arquivos: arquivosAuditados,
      },
    });
  }

  return { ...resultado, cursoCriado: previa.plano.criarCurso };
}
