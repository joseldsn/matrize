import { StatusMatriz, type Modalidade, type StatusPeriodo, type StatusValidacaoDado } from "@prisma/client";

import {
  cursoTemCoordenacaoAtiva,
  exigirCoordenacaoDoCurso,
  filtroDeCurso,
  listarCursosCoordenadosPor,
  type ExigirCurso,
} from "@/lib/auth/permissoes";
import { detectarConflitosDeRecurso, type ConflitoRecurso, type OfertaRecurso } from "@/lib/conflito-recurso";
import { corDsDaDisciplina, type CorDs } from "@/lib/cor-disciplina";
import { db } from "@/lib/db";
import { RecursoNaoEncontrado } from "@/lib/erros";
import type { HorarioOferta, OfertaVisao } from "@/modules/ofertas/visao";

async function datasDeArquivamento(ids: string[]): Promise<Map<string, Date>> {
  if (ids.length === 0) return new Map();
  const logs = await db.auditoriaLog.findMany({
    where: { entidade: "PeriodoLetivo", acao: "periodo.arquivar", entidadeId: { in: ids } },
    select: { entidadeId: true, criadoEm: true },
    orderBy: { criadoEm: "desc" },
  });
  const r = new Map<string, Date>();
  for (const l of logs) if (!r.has(l.entidadeId)) r.set(l.entidadeId, l.criadoEm);
  return r;
}

const recursoDe = (o: {
  id: string;
  turma: string;
  professor: string | null;
  sala: string | null;
  campus: string | null;
  disciplina: { codigo: string };
  horarios: HorarioOferta[];
}): OfertaRecurso => ({
  ofertaId: o.id,
  ofertaRotulo: `${o.disciplina.codigo} Turma ${o.turma}`,
  professor: o.professor,
  sala: o.sala,
  campus: o.campus,
  horarios: o.horarios,
});

export interface LinhaPeriodo {
  id: string;
  nome: string;
  status: StatusPeriodo;
  ano: number;
  semestre: number;
  cursoId: string;
  cursoNome: string;
  universidadeSigla: string;
  ofertas: number;
  ofertasAtivas: number;
  conflitos: number;
  criadoEm: Date;
  alteradoEm: Date;
  publicadoEm: Date | null;
  arquivadoEm: Date | null;
}

export async function listarPeriodosDaCoordenacao(
  usuarioId: string,
  filtros: { busca?: string; cursoId?: string },
): Promise<LinhaPeriodo[]> {
  const cursoIds = await listarCursosCoordenadosPor(usuarioId);
  if (cursoIds.length === 0) return [];
  return listarPeriodos(cursoIds, filtros);
}

export async function listarPeriodosAdmin(filtros: { busca?: string; cursoId?: string }): Promise<LinhaPeriodo[]> {
  return listarPeriodos("todos", filtros);
}

async function listarPeriodos(
  visiveis: readonly string[] | "todos",
  filtros: { busca?: string; cursoId?: string },
): Promise<LinhaPeriodo[]> {
  const busca = filtros.busca?.trim();
  const periodos = await db.periodoLetivo.findMany({
    where: {
      cursoId: filtroDeCurso(visiveis, filtros.cursoId),
      ...(busca
        ? {
            OR: [
              { nome: { contains: busca, mode: "insensitive" } },
              { curso: { nome: { contains: busca, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    orderBy: [{ ano: "desc" }, { semestre: "desc" }, { nome: "asc" }],
    select: {
      id: true,
      nome: true,
      status: true,
      ano: true,
      semestre: true,
      cursoId: true,
      criadoEm: true,
      atualizadoEm: true,
      publicadoEm: true,
      curso: { select: { nome: true, universidade: { select: { sigla: true } } } },
    },
  });
  if (periodos.length === 0) return [];
  const ids = periodos.map((p) => p.id);
  const vivos = periodos.filter((p) => p.status !== "ARQUIVADO").map((p) => p.id);
  const [contagens, ativas, arquivados] = await Promise.all([
    db.ofertaDisciplina.groupBy({
      by: ["periodoLetivoId", "ativa"],
      where: { periodoLetivoId: { in: ids } },
      _count: { _all: true },
      _max: { atualizadoEm: true },
    }),
    db.ofertaDisciplina.findMany({
      where: { periodoLetivoId: { in: vivos }, ativa: true },
      select: {
        id: true,
        periodoLetivoId: true,
        turma: true,
        professor: true,
        sala: true,
        campus: true,
        disciplina: { select: { codigo: true } },
        horarios: { select: { diaSemana: true, horaInicio: true, horaFim: true } },
      },
    }),
    datasDeArquivamento(periodos.filter((p) => p.status === "ARQUIVADO").map((p) => p.id)),
  ]);
  const ativasPorPeriodo = new Map<string, typeof ativas>();
  for (const o of ativas) {
    const lista = ativasPorPeriodo.get(o.periodoLetivoId);
    if (lista) lista.push(o);
    else ativasPorPeriodo.set(o.periodoLetivoId, [o]);
  }
  return periodos.map((p) => {
    const grupos = contagens.filter((c) => c.periodoLetivoId === p.id);
    const doPeriodo = ativasPorPeriodo.get(p.id) ?? [];
    const ultimaOferta = grupos.reduce<Date | null>((ultima, c) => {
      const data = c._max.atualizadoEm;
      return data && (!ultima || data > ultima) ? data : ultima;
    }, null);
    return {
      id: p.id,
      nome: p.nome,
      status: p.status,
      ano: p.ano,
      semestre: p.semestre,
      cursoId: p.cursoId,
      cursoNome: p.curso.nome,
      universidadeSigla: p.curso.universidade.sigla,
      ofertas: grupos.reduce((soma, c) => soma + c._count._all, 0),
      ofertasAtivas: grupos.find((c) => c.ativa)?._count._all ?? 0,
      conflitos: detectarConflitosDeRecurso(doPeriodo.map(recursoDe)).length,
      criadoEm: p.criadoEm,
      alteradoEm: ultimaOferta && ultimaOferta > p.atualizadoEm ? ultimaOferta : p.atualizadoEm,
      publicadoEm: p.publicadoEm,
      arquivadoEm: arquivados.get(p.id) ?? null,
    };
  });
}

export interface OfertaDaCoordenacao extends OfertaVisao {
  vagas: number | null;
  vagasOcupadas: number | null;
  observacoes: string | null;
  disciplina: OfertaVisao["disciplina"] & { id: string; cor: CorDs; cargaHoraria: number };
  matrizNome: string;
  naFila: number;
}

export interface PeriodoDaCoordenacao {
  id: string;
  nome: string;
  status: StatusPeriodo;
  ano: number;
  semestre: number;
  cursoId: string;
  cursoNome: string;
  publicadoEm: Date | null;
  arquivadoEm: Date | null;
  ofertas: number;
  ofertasAtivas: number;
  proveniencia: { status: StatusValidacaoDado | null; fonteDocumento: string | null; coletadoEm: Date | null };
}

export interface PeriodoCarregado {
  periodo: PeriodoDaCoordenacao;
  ofertas: OfertaDaCoordenacao[];
  conflitos: ConflitoRecurso[];
}

export async function carregarPeriodoParaCoordenacao(id: string, usuarioId: string): Promise<PeriodoCarregado> {
  return montarPeriodo(id, (cursoId) => exigirCoordenacaoDoCurso(usuarioId, cursoId));
}

export async function carregarPeriodoAdmin(id: string): Promise<PeriodoCarregado & { comCoordenacao: boolean }> {
  const dados = await montarPeriodo(id, null);
  return { ...dados, comCoordenacao: await cursoTemCoordenacaoAtiva(dados.periodo.cursoId) };
}

async function montarPeriodo(id: string, exigir: ExigirCurso): Promise<PeriodoCarregado> {
  const p = await db.periodoLetivo.findUnique({
    where: { id },
    include: {
      curso: { select: { nome: true } },
      ofertas: {
        include: {
          disciplina: {
            select: {
              id: true,
              codigo: true,
              nome: true,
              cor: true,
              tipo: true,
              cargaHoraria: true,
              periodoRecomendado: true,
              matriz: { select: { nome: true } },
            },
          },
          horarios: {
            select: { diaSemana: true, horaInicio: true, horaFim: true },
            orderBy: [{ diaSemana: "asc" }, { horaInicio: "asc" }],
          },
          _count: { select: { filasEspera: true } },
        },
      },
    },
  });
  if (!p) throw new RecursoNaoEncontrado("Oferta");
  await exigir?.(p.cursoId);
  const arquivadoEm = p.status === "ARQUIVADO" ? ((await datasDeArquivamento([p.id])).get(p.id) ?? null) : null;

  const ofertas: OfertaDaCoordenacao[] = p.ofertas
    .map((o) => ({
      id: o.id,
      turma: o.turma,
      ativa: o.ativa,
      professor: o.professor,
      sala: o.sala,
      campus: o.campus,
      modalidade: o.modalidade as Modalidade | null,
      vagas: o.vagas,
      vagasOcupadas: o.vagasOcupadas,
      observacoes: o.observacoes,
      matrizNome: o.disciplina.matriz.nome,
      disciplina: {
        id: o.disciplina.id,
        codigo: o.disciplina.codigo,
        nome: o.disciplina.nome,
        cor: corDsDaDisciplina(o.disciplina),
        cargaHoraria: o.disciplina.cargaHoraria,
        periodoRecomendado: o.disciplina.periodoRecomendado,
        optativa: o.disciplina.tipo === "OPTATIVA",
      },
      horarios: o.horarios,
      naFila: o._count.filasEspera,
    }))
    .sort(
      (a, b) =>
        a.disciplina.codigo.localeCompare(b.disciplina.codigo, "pt-BR") || a.turma.localeCompare(b.turma, "pt-BR", { numeric: true }),
    );
  const ativas = ofertas.filter((o) => o.ativa);
  return {
    periodo: {
      id: p.id,
      nome: p.nome,
      status: p.status,
      ano: p.ano,
      semestre: p.semestre,
      cursoId: p.cursoId,
      cursoNome: p.curso.nome,
      publicadoEm: p.publicadoEm,
      arquivadoEm,
      ofertas: ofertas.length,
      ofertasAtivas: ativas.length,
      proveniencia: { status: p.statusValidacao, fonteDocumento: p.fonteDocumento, coletadoEm: p.coletadoEm },
    },
    ofertas,
    conflitos: detectarConflitosDeRecurso(ativas.map(recursoDe)),
  };
}

export interface DisciplinaOfertavelForm {
  id: string;
  codigo: string;
  nome: string;
  cargaHoraria: number;
  cor: CorDs;
  matrizNome: string;
  periodo: string;
}

export async function disciplinasOfertaveisDoCurso(cursoId: string): Promise<DisciplinaOfertavelForm[]> {
  const ds = await db.disciplina.findMany({
    where: { ativa: true, matriz: { cursoId, status: StatusMatriz.PUBLICADA } },
    select: {
      id: true,
      codigo: true,
      nome: true,
      cor: true,
      tipo: true,
      cargaHoraria: true,
      periodoRecomendado: true,
      matriz: { select: { nome: true } },
    },
    orderBy: [{ matriz: { anoInicio: "desc" } }, { periodoRecomendado: "asc" }, { codigo: "asc" }],
  });
  return ds.map((d) => ({
    id: d.id,
    codigo: d.codigo,
    nome: d.nome,
    cargaHoraria: d.cargaHoraria,
    cor: corDsDaDisciplina(d),
    matrizNome: d.matriz.nome,
    periodo: d.tipo === "OPTATIVA" ? "Optativa" : `${d.periodoRecomendado}º período`,
  }));
}

export interface OrigemDuplicacao {
  id: string;
  nome: string;
  status: StatusPeriodo;
  cursoNome: string;
  ofertasAtivas: number;
}

export async function origensDeDuplicacao(usuarioId: string): Promise<OrigemDuplicacao[]> {
  const cursoIds = await listarCursosCoordenadosPor(usuarioId);
  if (cursoIds.length === 0) return [];
  const ps = await db.periodoLetivo.findMany({
    where: { cursoId: { in: cursoIds } },
    orderBy: [{ ano: "desc" }, { semestre: "desc" }, { nome: "asc" }],
    select: {
      id: true,
      nome: true,
      status: true,
      curso: { select: { nome: true } },
      _count: { select: { ofertas: { where: { ativa: true } } } },
    },
  });
  return ps.map((p) => ({ id: p.id, nome: p.nome, status: p.status, cursoNome: p.curso.nome, ofertasAtivas: p._count.ofertas }));
}
