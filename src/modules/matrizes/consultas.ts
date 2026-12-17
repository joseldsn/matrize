import {
  StatusMatriz,
  TipoDisciplina,
  type CorDisciplina,
  type StatusValidacaoDado,
} from "@prisma/client";

import {
  cursoTemCoordenacaoAtiva,
  exigirCoordenacaoDoCurso,
  filtroDeCurso,
  listarCursosCoordenadosPor,
  type ExigirCurso,
} from "@/lib/auth/permissoes";
import { corDsDaDisciplina } from "@/lib/cor-disciplina";
import { db } from "@/lib/db";
import { RecursoNaoEncontrado } from "@/lib/erros";

import { cargaExigida, type CamposCargaExigida, type DisciplinaMatriz, type RelacaoMatriz } from "./visao";

async function datasDeArquivamento(ids: string[]): Promise<Map<string, Date>> {
  if (ids.length === 0) return new Map();
  const logs = await db.auditoriaLog.findMany({
    where: { entidade: "MatrizCurricular", acao: "matriz.arquivar", entidadeId: { in: ids } },
    select: { entidadeId: true, criadoEm: true },
    orderBy: { criadoEm: "desc" },
  });
  const r = new Map<string, Date>();
  for (const l of logs) if (!r.has(l.entidadeId)) r.set(l.entidadeId, l.criadoEm);
  return r;
}

export interface LinhaMatriz {
  id: string;
  nome: string;
  status: StatusMatriz;
  anoInicio: number;
  cursoId: string;
  cursoNome: string;
  universidadeSigla: string;
  periodos: number;
  disciplinas: number;
  obrigatorias: number;
  optativas: number;
  horas: number;
  alteradaEm: Date;
  publicadaEm: Date | null;
  arquivadaEm: Date | null;
}

export interface CursoDaCoordenacao {
  id: string;
  nome: string;
  ativo: boolean;
}

export async function cursosDaCoordenacao(usuarioId: string): Promise<CursoDaCoordenacao[]> {
  const ids = await listarCursosCoordenadosPor(usuarioId);
  if (ids.length === 0) return [];
  return db.curso.findMany({
    where: { id: { in: ids } },
    select: { id: true, nome: true, ativo: true },
    orderBy: { nome: "asc" },
  });
}

export interface CursoDoFiltroAdmin extends CursoDaCoordenacao {
  universidadeSigla: string;
}

export async function cursosDoFiltroAdmin(): Promise<CursoDoFiltroAdmin[]> {
  const cursos = await db.curso.findMany({
    select: { id: true, nome: true, ativo: true, universidade: { select: { sigla: true } } },
    orderBy: [{ universidade: { sigla: "asc" } }, { nome: "asc" }],
  });
  return cursos.map(({ universidade, ...c }) => ({ ...c, universidadeSigla: universidade.sigla }));
}

export async function listarMatrizesDaCoordenacao(
  usuarioId: string,
  filtros: { busca?: string; cursoId?: string },
): Promise<LinhaMatriz[]> {
  const cursoIds = await listarCursosCoordenadosPor(usuarioId);
  if (cursoIds.length === 0) return [];
  return listarMatrizes(cursoIds, filtros);
}

export async function listarMatrizesAdmin(filtros: { busca?: string; cursoId?: string }): Promise<LinhaMatriz[]> {
  return listarMatrizes("todos", filtros);
}

async function listarMatrizes(
  visiveis: readonly string[] | "todos",
  filtros: { busca?: string; cursoId?: string },
): Promise<LinhaMatriz[]> {
  const busca = filtros.busca?.trim();
  const matrizes = await db.matrizCurricular.findMany({
    where: {
      cursoId: filtroDeCurso(visiveis, filtros.cursoId),
      ativa: true,
      ...(busca
        ? {
            OR: [
              { nome: { contains: busca, mode: "insensitive" } },
              { curso: { nome: { contains: busca, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    orderBy: [{ status: "asc" }, { anoInicio: "desc" }, { nome: "asc" }],
    select: {
      id: true,
      nome: true,
      status: true,
      anoInicio: true,
      qtdePeriodos: true,
      cursoId: true,
      publicadoEm: true,
      atualizadoEm: true,
      chExigida: true,
      chOptativas: true,
      chComplementares: true,
      curso: { select: { nome: true, universidade: { select: { sigla: true } } } },
    },
  });
  const ids = matrizes.map((m) => m.id);
  const [totais, arquivadas] = await Promise.all([
    ids.length
      ? db.disciplina.groupBy({
          by: ["matrizCurricularId", "ativa", "tipo"],
          where: { matrizCurricularId: { in: ids } },
          _count: { _all: true },
          _sum: { cargaHoraria: true },
          _max: { atualizadoEm: true },
        })
      : Promise.resolve([]),
    datasDeArquivamento(matrizes.filter((m) => m.status === StatusMatriz.ARQUIVADA).map((m) => m.id)),
  ]);
  return matrizes.map((m) => {
    const grupos = totais.filter((t) => t.matrizCurricularId === m.id);
    const obrigatorias = grupos.find((t) => t.ativa && t.tipo === TipoDisciplina.OBRIGATORIA);
    const optativas = grupos.find((t) => t.ativa && t.tipo === TipoDisciplina.OPTATIVA);
    const ultima = grupos.reduce<Date>(
      (max, t) => (t._max.atualizadoEm && t._max.atualizadoEm > max ? t._max.atualizadoEm : max),
      m.atualizadoEm,
    );
    return {
      id: m.id,
      nome: m.nome,
      status: m.status,
      anoInicio: m.anoInicio,
      cursoId: m.cursoId,
      cursoNome: m.curso.nome,
      universidadeSigla: m.curso.universidade.sigla,
      periodos: m.qtdePeriodos,
      disciplinas: (obrigatorias?._count._all ?? 0) + (optativas?._count._all ?? 0),
      obrigatorias: obrigatorias?._count._all ?? 0,
      optativas: optativas?._count._all ?? 0,
      horas: cargaExigida(m, obrigatorias?._sum.cargaHoraria ?? 0).total,
      alteradaEm: ultima,
      publicadaEm: m.publicadoEm,
      arquivadaEm: arquivadas.get(m.id) ?? null,
    };
  });
}

export interface DisciplinaCoordenacao extends DisciplinaMatriz {
  ativa: boolean;
  tipo: TipoDisciplina;
  corEscolhida: CorDisciplina | null;
  periodoRecomendado: number;
  periodoVisual: number;
  preRequisitos: number;
}

export interface MatrizDaCoordenacao {
  id: string;
  nome: string;
  status: StatusMatriz;
  anoInicio: number;
  qtdePeriodos: number;
  cursoId: string;
  cursoNome: string;
  publicadaEm: Date | null;
  arquivadaEm: Date | null;
  proveniencia: {
    status: StatusValidacaoDado | null;
    fonteDocumento: string | null;
    coletadoEm: Date | null;
  };
  campos: CamposCargaExigida;
  anosOcupados: number[];
}

export interface MatrizCarregada {
  matriz: MatrizDaCoordenacao;
  disciplinas: DisciplinaCoordenacao[];
  relacoes: RelacaoMatriz[];
}

export async function carregarMatrizDaCoordenacao(id: string, usuarioId: string): Promise<MatrizCarregada> {
  return montarMatriz(id, (cursoId) => exigirCoordenacaoDoCurso(usuarioId, cursoId));
}

export async function carregarMatrizAdmin(id: string): Promise<MatrizCarregada & { comCoordenacao: boolean }> {
  const dados = await montarMatriz(id, null);
  return { ...dados, comCoordenacao: await cursoTemCoordenacaoAtiva(dados.matriz.cursoId) };
}

async function montarMatriz(id: string, exigir: ExigirCurso): Promise<MatrizCarregada> {
  const m = await db.matrizCurricular.findUnique({
    where: { id },
    select: {
      id: true,
      nome: true,
      status: true,
      anoInicio: true,
      qtdePeriodos: true,
      cursoId: true,
      publicadoEm: true,
      statusValidacao: true,
      fonteDocumento: true,
      coletadoEm: true,
      chExigida: true,
      chOptativas: true,
      chComplementares: true,
      curso: { select: { nome: true, matrizes: { select: { anoInicio: true } } } },
      disciplinas: {
        select: {
          id: true,
          codigo: true,
          nome: true,
          periodoRecomendado: true,
          periodoVisual: true,
          ordemVisual: true,
          cargaHoraria: true,
          chTeorica: true,
          chPratica: true,
          tipo: true,
          cor: true,
          ativa: true,
        },
      },
      preRequisitos: { select: { disciplinaOrigemId: true, disciplinaDestinoId: true, tipo: true } },
    },
  });
  if (!m) throw new RecursoNaoEncontrado("Matriz");
  await exigir?.(m.cursoId);

  const arquivadaEm =
    m.status === StatusMatriz.ARQUIVADA ? ((await datasDeArquivamento([m.id])).get(m.id) ?? null) : null;
  const rascunho = m.status === StatusMatriz.RASCUNHO;
  const relacoes: RelacaoMatriz[] = m.preRequisitos.map((p) => ({
    origemId: p.disciplinaOrigemId,
    destinoId: p.disciplinaDestinoId,
    tipo: p.tipo,
  }));
  const preRequisitos = new Map<string, number>();
  for (const r of relacoes) preRequisitos.set(r.destinoId, (preRequisitos.get(r.destinoId) ?? 0) + 1);

  const disciplinas = m.disciplinas
    .map((d) => ({ d, periodo: rascunho ? d.periodoVisual : d.periodoRecomendado }))
    .sort((a, b) => a.periodo - b.periodo || a.d.ordemVisual - b.d.ordemVisual || a.d.codigo.localeCompare(b.d.codigo))
    .map(
      ({ d, periodo }): DisciplinaCoordenacao => ({
        id: d.id,
        codigo: d.codigo,
        nome: d.nome,
        periodo,
        cargaHoraria: d.cargaHoraria,
        chTeorica: d.chTeorica,
        chPratica: d.chPratica,
        optativa: d.tipo === "OPTATIVA",
        cor: corDsDaDisciplina(d),
        ativa: d.ativa,
        tipo: d.tipo,
        corEscolhida: d.cor,
        periodoRecomendado: d.periodoRecomendado,
        periodoVisual: d.periodoVisual,
        preRequisitos: preRequisitos.get(d.id) ?? 0,
      }),
    );

  return {
    matriz: {
      id: m.id,
      nome: m.nome,
      status: m.status,
      anoInicio: m.anoInicio,
      qtdePeriodos: m.qtdePeriodos,
      cursoId: m.cursoId,
      cursoNome: m.curso.nome,
      publicadaEm: m.publicadoEm,
      arquivadaEm,
      proveniencia: { status: m.statusValidacao, fonteDocumento: m.fonteDocumento, coletadoEm: m.coletadoEm },
      campos: { chExigida: m.chExigida, chOptativas: m.chOptativas, chComplementares: m.chComplementares },
      anosOcupados: m.curso.matrizes.map((x) => x.anoInicio),
    },
    disciplinas,
    relacoes,
  };
}

export async function ementaDaDisciplina(disciplinaId: string, usuarioId: string): Promise<string | null> {
  return lerEmenta(disciplinaId, (cursoId) => exigirCoordenacaoDoCurso(usuarioId, cursoId));
}

export async function ementaDaDisciplinaAdmin(disciplinaId: string): Promise<string | null> {
  return lerEmenta(disciplinaId, null);
}

async function lerEmenta(disciplinaId: string, exigir: ExigirCurso): Promise<string | null> {
  const d = await db.disciplina.findUnique({
    where: { id: disciplinaId },
    select: { matriz: { select: { cursoId: true } }, detalhe: { select: { ementa: true } } },
  });
  if (!d) throw new RecursoNaoEncontrado("Disciplina");
  await exigir?.(d.matriz.cursoId);
  return d.detalhe?.ementa ?? null;
}
