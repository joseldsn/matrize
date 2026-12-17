import { StatusPeriodo } from "@prisma/client";

import { db } from "@/lib/db";
import { situacaoDasEquivalentes, textoValeComo } from "@/lib/equivalencia-cumprida";
import { filasParaATela, type FilaNaTurma } from "@/modules/fila-espera/tela";
import { lugaresDaMatriz } from "@/modules/planejamentos/entrada";
import { carregarSemanaDoAluno } from "@/modules/planejamentos/service";

import {
  carregarContaAluno,
  carregarDadosDaMatriz,
  carregarOndeMaisCursar,
  disciplinasSemOferta,
  listarOfertasParaAluno,
  resolverMatrizDoAluno,
  temRegistroNoHistorico,
  type OfertaAluno,
} from "./consultas";
import { derivarMatrizDoAluno, type DisciplinaComProgresso, type ProgressoDisciplina } from "./matriz-derivacao";
import { disciplinasEmConflito, juntarOndeMaisCursar, semOndeMaisCursar, type DadosOndeMaisCursar } from "./onde-mais-cursar";
import { pendentesDoAluno, type ResultadoPendentes } from "./pendentes";
import { codigoCoberto, type TurmaDaSemana } from "./semana";

export type AbaHorarios = "semana" | "ofertas";

export interface PeriodoOpcao {
  id: string;
  nome: string;
  ano: number;
  semestre: number;
  status: "PUBLICADO" | "ARQUIVADO";
  atualizadoEm: string;
  vagasDe: string | null;
}

export interface CursoHorarios {
  id: string;
  nome: string;
  rotulo: string;
  periodos: PeriodoOpcao[];
}

export interface DisciplinaDaLista {
  id: string;
  codigo: string;
  nome: string;
  periodo: number;
  cargaHoraria: number;
  optativa: boolean;
  cor: OfertaAluno["disciplina"]["cor"];
}

export interface DisciplinaSemOferta extends DisciplinaDaLista {
  equivalencias: number;
}

export interface DadosHorarios {
  cursos: CursoHorarios[];
  cursoDoAluno: string | null;
  curso: CursoHorarios | null;
  periodo: PeriodoOpcao | null;
  todos: boolean;
  avisoSoPublicados: boolean;
  ofertas: OfertaAluno[];
  semOferta: DisciplinaSemOferta[];
  semana: TurmaDaSemana[];
  situacao: Record<string, ProgressoDisciplina>;
  valeComo: Record<string, { texto: string; origem: string }>;
  chMaximaSemestre: number | null;
  requisitos: Record<string, string[]>;
  ondeMaisCursar: DadosOndeMaisCursar;
  filas: Record<string, FilaNaTurma>;
  disciplinasDaMatriz: DisciplinaDaLista[];
  lugarDe: Record<string, string>;
  pendentes: ResultadoPendentes | null;
}

const formatoData = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

async function listarCursos(cursoDoAluno: string | null): Promise<CursoHorarios[]> {
  const visiveis = [StatusPeriodo.PUBLICADO, StatusPeriodo.ARQUIVADO];
  const cursos = await db.curso.findMany({
    where: {
      ativo: true,
      OR: [
        { periodosLetivos: { some: { status: { in: visiveis } } } },
        ...(cursoDoAluno ? [{ id: cursoDoAluno }] : []),
      ],
    },
    select: {
      id: true,
      nome: true,
      universidade: { select: { sigla: true } },
      periodosLetivos: {
        where: { status: { in: visiveis } },
        select: {
          id: true,
          nome: true,
          ano: true,
          semestre: true,
          status: true,
          atualizadoEm: true,
          vagasAtualizadasEm: true,
        },
        orderBy: [{ status: "asc" }, { ano: "desc" }, { semestre: "desc" }],
      },
    },
    orderBy: [{ universidade: { sigla: "asc" } }, { nome: "asc" }],
  });
  return cursos.map((c) => ({
    id: c.id,
    nome: c.nome,
    rotulo: `${c.nome} · ${c.universidade.sigla}`,
    periodos: c.periodosLetivos.map((p) => ({
      id: p.id,
      nome: p.nome,
      ano: p.ano,
      semestre: p.semestre,
      status: p.status as PeriodoOpcao["status"],
      atualizadoEm: formatoData.format(p.atualizadoEm),
      vagasDe:
        p.status === "PUBLICADO" && p.vagasAtualizadasEm
          ? formatoData.format(p.vagasAtualizadasEm)
          : null,
    })),
  }));
}

interface MatrizDoAluno extends Pick<DadosHorarios, "situacao" | "valeComo" | "chMaximaSemestre" | "requisitos" | "lugarDe"> {
  disciplinas: DisciplinaComProgresso[];
  temRegistro: boolean;
}

async function situacaoNaMatriz(alunoId: string): Promise<MatrizDoAluno> {
  const resolucao = await resolverMatrizDoAluno(alunoId);
  if (resolucao.tipo !== "ok")
    return { situacao: {}, valeComo: {}, chMaximaSemestre: null, requisitos: {}, lugarDe: {}, disciplinas: [], temRegistro: false };
  const dados = await carregarDadosDaMatriz(resolucao.matriz.id, alunoId);
  const { disciplinas } = derivarMatrizDoAluno(dados.disciplinas, dados.relacoes, dados.registros, undefined, dados.equivalencias);
  const situacao: Record<string, ProgressoDisciplina> = Object.fromEntries(disciplinas.map((d) => [d.codigo, d.progresso]));
  const requisitos: DadosHorarios["requisitos"] = Object.fromEntries(
    disciplinas
      .filter((d) => d.requisitosPendentes.length)
      .map((d) => [d.codigo, d.requisitosPendentes]),
  );
  const valeComo: DadosHorarios["valeComo"] = {};
  for (const [codigo, v] of Object.entries(situacaoDasEquivalentes(disciplinas, dados.equivalencias.lista))) {
    if (codigo in situacao) continue;
    situacao[codigo] = v.progresso;
    valeComo[codigo] = { texto: textoValeComo(v), origem: v.origem[0]!.codigo };
    const daOrigem = requisitos[v.origem[0]!.codigo];
    if (daOrigem) requisitos[codigo] = daOrigem;
  }
  return {
    situacao,
    valeComo,
    chMaximaSemestre: resolucao.matriz.chMaximaSemestre,
    requisitos,
    disciplinas,
    temRegistro: Object.keys(dados.registros).length + Object.keys(dados.equivalencias.registros).length > 0,
    lugarDe: resolucao.matriz.origem === "perfil" ? lugaresDaMatriz(dados.disciplinas, dados.equivalencias.lista) : {},
  };
}

const paraLista = (d: DisciplinaComProgresso): DisciplinaDaLista => ({
  id: d.id,
  codigo: d.codigo,
  nome: d.nome,
  periodo: d.periodo,
  cargaHoraria: d.cargaHoraria,
  optativa: d.optativa,
  cor: d.cor,
});

export async function carregarHorarios(
  alunoId: string,
  aba: AbaHorarios,
  pedido: { curso?: string | null; periodo?: string | null },
): Promise<DadosHorarios> {
  const conta = await carregarContaAluno(alunoId);
  const cursoDoAluno = conta?.curso?.id ?? null;
  const campus = conta?.campus ?? null;
  const [cursos, naMatriz] = await Promise.all([listarCursos(cursoDoAluno), situacaoNaMatriz(alunoId)]);
  const { situacao, valeComo, chMaximaSemestre, requisitos } = naMatriz;

  const curso =
    cursos.find((c) => c.id === pedido.curso) ??
    cursos.find((c) => c.id === cursoDoAluno) ??
    (cursos.length === 1 ? cursos[0]! : null);

  let periodo: PeriodoOpcao | null = null;
  let todos = false;
  let avisoSoPublicados = false;
  if (curso) {
    const publicados = curso.periodos.filter((p) => p.status === "PUBLICADO");
    const escolhido = curso.periodos.find((p) => p.id === pedido.periodo) ?? null;
    if (aba === "semana") {
      periodo = escolhido?.status === "PUBLICADO" ? escolhido : (publicados[0] ?? null);
      avisoSoPublicados = pedido.periodo === "todos" || escolhido?.status === "ARQUIVADO";
    } else if (pedido.periodo === "todos") {
      todos = true;
    } else {
      periodo = escolhido ?? publicados[0] ?? null;
    }
  }

  const doAluno = periodo?.status === "PUBLICADO" && curso?.id === cursoDoAluno && naMatriz.disciplinas.length > 0;
  const origens = doAluno ? naMatriz.disciplinas.map((d) => d.id) : [];
  const [ofertas, daLista, temHistorico] = await Promise.all([
    curso && (periodo || todos) ? listarOfertasParaAluno({ cursoId: curso.id, periodoId: periodo?.id ?? null }) : Promise.resolve([]),
    periodo && origens.length ? carregarOndeMaisCursar(origens, periodo, campus) : Promise.resolve(null),
    doAluno && !naMatriz.temRegistro ? temRegistroNoHistorico(alunoId) : Promise.resolve(naMatriz.temRegistro),
  ]);
  const [semOferta, semana] = await Promise.all([
    periodo ? disciplinasSemOferta(ofertas) : Promise.resolve([]),
    periodo?.status === "PUBLICADO"
      ? carregarSemanaDoAluno(alunoId, periodo.id).then((s) => s.turmas)
      : Promise.resolve([]),
  ]);
  const semanaDoAluno = semana.map((t) => ({
    ...t,
    bloqueada: situacao[codigoCoberto(t)] === "BLOQUEADA",
    requisitosPendentes: requisitos[codigoCoberto(t)] ?? [],
  }));
  const emConflito = periodo?.status === "PUBLICADO" ? disciplinasEmConflito(semanaDoAluno) : [];
  const faltam = emConflito.filter((id) => !daLista?.origens.includes(id));
  const doConflito = periodo && faltam.length ? await carregarOndeMaisCursar(faltam, periodo, campus) : null;
  const ondeMaisCursar = daLista && doConflito ? juntarOndeMaisCursar(daLista, doConflito) : (daLista ?? doConflito ?? semOndeMaisCursar());
  const filas = periodo?.status === "PUBLICADO"
    ? await filasParaATela(alunoId, [...new Set([...ofertas.map((o) => o.id), ...ondeMaisCursar.turmas.map((t) => t.id), ...semanaDoAluno.map((t) => t.ofertaId)])])
    : {};
  const pendentes =
    doAluno && periodo
      ? pendentesDoAluno({
          ingresso: { ano: conta?.anoIngresso ?? null, semestre: conta?.semestreIngresso ?? null },
          oferta: { ano: periodo.ano, semestre: periodo.semestre },
          temHistorico,
          disciplinas: naMatriz.disciplinas,
        })
      : null;

  return {
    cursos,
    cursoDoAluno,
    curso,
    periodo,
    todos,
    avisoSoPublicados,
    ofertas,
    semOferta,
    semana: semanaDoAluno,
    situacao,
    valeComo,
    chMaximaSemestre,
    requisitos,
    ondeMaisCursar,
    filas,
    disciplinasDaMatriz: doAluno ? naMatriz.disciplinas.map(paraLista) : [],
    lugarDe: doAluno ? naMatriz.lugarDe : {},
    pendentes,
  };
}
