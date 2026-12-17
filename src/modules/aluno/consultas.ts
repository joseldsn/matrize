import {
  EscopoEquivalencia,
  LadoEquivalencia,
  MotivoEquivalenciaDoSie,
  StatusEquivalencia,
  StatusHistorico,
  StatusImportacaoHistorico,
  StatusMatriz,
  StatusPeriodo,
  type Modalidade,
} from "@prisma/client";

import { corDsDaDisciplina } from "@/lib/cor-disciplina";
import { rotuloCursoCurriculo } from "@/lib/curso-curriculo";
import { dataCurta } from "@/lib/datas";
import { db } from "@/lib/db";
import type { DisciplinaDaEquivalencia, EquivalenciaDaMatriz } from "@/lib/equivalencia-cumprida";
import { MODALIDADE_ROTULOS } from "@/lib/rotulos";
import { listarEquivalenciasParaAluno } from "@/modules/equivalencias/service";
import { vagasParaOAluno } from "@/modules/ofertas/visao";
import { carregarSemanaDoAluno } from "@/modules/planejamentos/service";

import { equivalenciaDoAluno } from "./equivalencias";
import type {
  CamposCargaExigida,
  DisciplinaMatriz,
  EquivalenciasDoAluno,
  RegistroAluno,
  Registros,
  RelacaoMatriz,
} from "./matriz-derivacao";
import { escopoSoDoCurso, semOndeMaisCursar, turmasQueServem, type DadosOndeMaisCursar, type TurmaEquivalente } from "./onde-mais-cursar";
import type { FatosPassosAluno } from "./primeiros-passos";
import { formatarHorarios, montarSemana, type HorarioTurma, type TurmaDaSemana } from "./semana";

export interface ContaAluno {
  nome: string;
  email: string;
  curso: { id: string; nome: string } | null;
  campus: string | null;
  matrizCurricularId: string | null;
  anoIngresso: number | null;
  semestreIngresso: number | null;
  criadoEm: Date;
  primeirosPassosEm: Date | null;
}

export async function carregarContaAluno(alunoId: string): Promise<ContaAluno | null> {
  const u = await db.usuario.findUnique({
    where: { id: alunoId },
    select: {
      nome: true,
      email: true,
      anoIngresso: true,
      semestreIngresso: true,
      matrizCurricularId: true,
      criadoEm: true,
      primeirosPassosEm: true,
      cursoAtual: { select: { id: true, nome: true, campus: true } },
    },
  });
  if (!u) return null;
  return {
    nome: u.nome,
    email: u.email,
    curso: u.cursoAtual ? { id: u.cursoAtual.id, nome: u.cursoAtual.nome } : null,
    campus: u.cursoAtual?.campus ?? null,
    matrizCurricularId: u.matrizCurricularId,
    anoIngresso: u.anoIngresso,
    semestreIngresso: u.semestreIngresso,
    criadoEm: u.criadoEm,
    primeirosPassosEm: u.primeirosPassosEm,
  };
}

export async function alunoNosPassosObrigatorios(alunoId: string): Promise<boolean> {
  const u = await db.usuario.findUnique({ where: { id: alunoId }, select: { cursoAtualId: true } });
  return !u?.cursoAtualId;
}

export async function carregarFatosPassosAluno(
  alunoId: string,
  curso: { id: string; nome: string } | null,
  cursosDisponiveis: number,
): Promise<FatosPassosAluno> {
  if (!curso) {
    return { curso: null, cursosDisponiveis, matriz: null, registros: 0, historicos: null, periodo: null, turmasNaSemana: 0 };
  }
  const [resolucao, periodo, importacao] = await Promise.all([
    resolverMatrizDoAluno(alunoId),
    periodoPublicadoMaisRecente(curso.id),
    db.importacaoHistorico.findUnique({
      where: { alunoId_status: { alunoId, status: StatusImportacaoHistorico.APLICADA } },
      select: { aplicadaEm: true },
    }),
  ]);
  const matriz = resolucao.tipo === "ok" ? { id: resolucao.matriz.id, nome: resolucao.matriz.nome } : null;
  const [registros, semana] = await Promise.all([
    matriz
      ? db.historicoAlunoDisciplina.count({
          where: { alunoId, status: { not: StatusHistorico.PENDENTE }, disciplina: { matrizCurricularId: matriz.id, ativa: true } },
        })
      : 0,
    periodo ? carregarSemanaDoAluno(alunoId, periodo.id) : null,
  ]);
  return {
    curso,
    cursosDisponiveis,
    matriz,
    registros,
    historicos: importacao?.aplicadaEm ? { importadosEm: dataCurta(importacao.aplicadaEm) } : null,
    periodo: periodo ? { id: periodo.id, nome: periodo.nome } : null,
    turmasNaSemana: semana ? montarSemana(semana.turmas).turmas.length : 0,
  };
}

export interface MatrizResolvida {
  id: string;
  nome: string;
  status: StatusMatriz;
  anoInicio: number;
  curso: { id: string; nome: string };
  campos: CamposCargaExigida;
  chMaximaSemestre: number | null;
  origem: "perfil" | "padrao" | "escolhida";
  doPerfil: { id: string; nome: string } | null;
}

export type ResolucaoMatriz =
  | { tipo: "sem-curso" }
  | { tipo: "sem-matriz"; curso: { id: string; nome: string } }
  | { tipo: "ok"; matriz: MatrizResolvida };

const SELECT_MATRIZ = {
  id: true,
  nome: true,
  status: true,
  anoInicio: true,
  chExigida: true,
  chOptativas: true,
  chComplementares: true,
  chMaximaSemestre: true,
  curso: { select: { id: true, nome: true } },
} as const;

export async function resolverMatrizDoAluno(alunoId: string, escolhidaId?: string | null): Promise<ResolucaoMatriz> {
  const aluno = await db.usuario.findUnique({
    where: { id: alunoId },
    select: { cursoAtualId: true, matrizCurricularId: true, cursoAtual: { select: { id: true, nome: true } } },
  });
  if (!aluno?.cursoAtualId || !aluno.cursoAtual) return { tipo: "sem-curso" };
  const visivel = { cursoId: aluno.cursoAtualId, status: { in: [StatusMatriz.PUBLICADA, StatusMatriz.ARQUIVADA] } };

  const doPerfil = aluno.matrizCurricularId
    ? await db.matrizCurricular.findFirst({ where: { id: aluno.matrizCurricularId, ...visivel }, select: SELECT_MATRIZ })
    : null;
  const escolhida =
    escolhidaId && escolhidaId !== doPerfil?.id
      ? await db.matrizCurricular.findFirst({ where: { id: escolhidaId, ativa: true, ...visivel }, select: SELECT_MATRIZ })
      : null;
  const padrao =
    escolhida || doPerfil
      ? null
      : await db.matrizCurricular.findFirst({
          where: { cursoId: aluno.cursoAtualId, status: StatusMatriz.PUBLICADA, ativa: true },
          select: SELECT_MATRIZ,
          orderBy: { anoInicio: "desc" },
        });

  const m = escolhida ?? doPerfil ?? padrao;
  if (!m) return { tipo: "sem-matriz", curso: aluno.cursoAtual };
  const { chExigida, chOptativas, chComplementares, ...resto } = m;
  return {
    tipo: "ok",
    matriz: {
      ...resto,
      campos: { chExigida, chOptativas, chComplementares },
      origem: escolhida ? "escolhida" : doPerfil ? "perfil" : "padrao",
      doPerfil: doPerfil ? { id: doPerfil.id, nome: doPerfil.nome } : null,
    },
  };
}

export async function listarMatrizesDoCurso(cursoId: string) {
  return db.matrizCurricular.findMany({
    where: { cursoId, ativa: true, status: { in: [StatusMatriz.PUBLICADA, StatusMatriz.ARQUIVADA] } },
    select: { id: true, nome: true, status: true, anoInicio: true },
    orderBy: { anoInicio: "desc" },
  });
}

export interface DadosMatrizAluno {
  disciplinas: DisciplinaMatriz[];
  relacoes: RelacaoMatriz[];
  registros: Registros;
  equivalencias: EquivalenciasDoAluno;
}

const MATRIZ_VISIVEL: StatusMatriz[] = [StatusMatriz.PUBLICADA, StatusMatriz.ARQUIVADA];

/**
 * Equivalências internas, aprovadas e ativas com origem nesta matriz. Se uma disciplina equivalente
 * estiver fora das matrizes que o aluno vê, a equivalência sai inteira, porque o grupo nunca se
 * completaria.
 */
export async function equivalenciasDaMatriz(matrizId: string): Promise<EquivalenciaDaMatriz[]> {
  const linhas = await db.equivalencia.findMany({
    where: {
      ativa: true,
      status: StatusEquivalencia.APROVADA,
      escopo: EscopoEquivalencia.INTERNA,
      itens: { some: { lado: LadoEquivalencia.ORIGEM, disciplina: { matrizCurricularId: matrizId } } },
    },
    select: {
      id: true,
      tipo: true,
      itens: {
        select: {
          lado: true,
          disciplina: {
            select: { id: true, codigo: true, nome: true, cargaHoraria: true, matriz: { select: { cursoId: true, status: true } } },
          },
        },
      },
    },
    orderBy: { criadoEm: "asc" },
  });
  return linhas.flatMap((e) => {
    const lado = (l: LadoEquivalencia) => e.itens.filter((i) => i.lado === l);
    const visiveis = (l: LadoEquivalencia): DisciplinaDaEquivalencia[] =>
      lado(l)
        .flatMap((i) => (i.disciplina && MATRIZ_VISIVEL.includes(i.disciplina.matriz.status) ? [i.disciplina] : []))
        .map((d) => ({ id: d.id, codigo: d.codigo, nome: d.nome, cursoId: d.matriz.cursoId, cargaHoraria: d.cargaHoraria }))
        .sort((a, b) => a.codigo.localeCompare(b.codigo));
    const equivalentes = visiveis(LadoEquivalencia.EQUIVALENTE);
    if (!equivalentes.length || equivalentes.length !== lado(LadoEquivalencia.EQUIVALENTE).length) return [];
    return [{ id: e.id, tipo: e.tipo, origem: visiveis(LadoEquivalencia.ORIGEM), equivalentes }];
  });
}

const SELECT_REGISTRO = {
  disciplinaId: true,
  status: true,
  nota: true,
  frequencia: true,
  periodoCursado: true,
  situacaoDocumento: true,
} as const;

export async function temRegistroNoHistorico(alunoId: string): Promise<boolean> {
  const r = await db.historicoAlunoDisciplina.findFirst({
    where: { alunoId, status: { not: StatusHistorico.PENDENTE } },
    select: { disciplinaId: true },
  });
  return r !== null;
}

async function registrosDoAluno(alunoId: string, disciplinaIds: readonly string[]): Promise<Record<string, RegistroAluno>> {
  if (!disciplinaIds.length) return {};
  const linhas = await db.historicoAlunoDisciplina.findMany({
    where: { alunoId, disciplinaId: { in: [...disciplinaIds] } },
    select: SELECT_REGISTRO,
  });
  const registros: Record<string, RegistroAluno> = {};
  for (const r of linhas) {
    if (r.status === "PENDENTE") continue;
    registros[r.disciplinaId] = {
      status: r.status,
      nota: r.nota === null ? null : Number(r.nota),
      frequencia: r.frequencia,
      periodoCursado: r.periodoCursado,
      situacaoDocumento: r.situacaoDocumento,
    };
  }
  return registros;
}

export async function carregarDadosDaMatriz(matrizId: string, alunoId: string): Promise<DadosMatrizAluno> {
  const [disciplinas, relacoes, equivalencias] = await Promise.all([
    db.disciplina.findMany({
      where: { matrizCurricularId: matrizId, ativa: true },
      select: {
        id: true,
        codigo: true,
        nome: true,
        periodoRecomendado: true,
        cargaHoraria: true,
        chTeorica: true,
        chPratica: true,
        tipo: true,
        cor: true,
        chVencidaMinima: true,
        periodosVencidosMinimo: true,
      },
      orderBy: [{ periodoRecomendado: "asc" }, { ordemVisual: "asc" }, { codigo: "asc" }],
    }),
    db.preRequisitoDisciplina.findMany({
      where: { matrizCurricularId: matrizId },
      select: { disciplinaOrigemId: true, disciplinaDestinoId: true, tipo: true },
    }),
    equivalenciasDaMatriz(matrizId),
  ]);
  const ids = new Set(disciplinas.map((d) => d.id));
  const equivalentes = [...new Set(equivalencias.flatMap((e) => e.equivalentes.map((q) => q.id)))].filter((id) => !ids.has(id));
  const todos = await registrosDoAluno(alunoId, [...ids, ...equivalentes]);
  const registros: Record<string, RegistroAluno> = {};
  const registrosEquivalentes: Record<string, RegistroAluno> = {};
  for (const [id, r] of Object.entries(todos)) (ids.has(id) ? registros : registrosEquivalentes)[id] = r;
  return {
    disciplinas: disciplinas.map((d) => ({
      id: d.id,
      codigo: d.codigo,
      nome: d.nome,
      periodo: d.periodoRecomendado,
      cargaHoraria: d.cargaHoraria,
      chTeorica: d.chTeorica,
      chPratica: d.chPratica,
      optativa: d.tipo === "OPTATIVA",
      cor: corDsDaDisciplina(d),
      chVencidaMinima: d.chVencidaMinima,
      periodosVencidosMinimo: d.periodosVencidosMinimo,
    })),
    relacoes: relacoes
      .filter((r) => ids.has(r.disciplinaOrigemId) && ids.has(r.disciplinaDestinoId))
      .map((r) => ({ origemId: r.disciplinaOrigemId, destinoId: r.disciplinaDestinoId, tipo: r.tipo })),
    registros,
    equivalencias: { lista: equivalencias, registros: registrosEquivalentes },
  };
}

export async function obterEmentaParaAluno(disciplinaId: string): Promise<string | null> {
  const d = await db.disciplina.findFirst({
    where: { id: disciplinaId, matriz: { status: { in: [StatusMatriz.PUBLICADA, StatusMatriz.ARQUIVADA] } } },
    select: { detalhe: { select: { ementa: true } } },
  });
  return d?.detalhe?.ementa?.trim() || null;
}

export interface PeriodoResumo {
  id: string;
  nome: string;
  ano: number;
  semestre: number;
  status: StatusPeriodo;
  atualizadoEm: Date;
}

const SELECT_PERIODO = { id: true, nome: true, ano: true, semestre: true, status: true, atualizadoEm: true } as const;

export async function periodoPublicadoMaisRecente(cursoId: string): Promise<PeriodoResumo | null> {
  return db.periodoLetivo.findFirst({
    where: { cursoId, status: StatusPeriodo.PUBLICADO },
    select: SELECT_PERIODO,
    orderBy: [{ ano: "desc" }, { semestre: "desc" }],
  });
}

export async function periodosArquivados(cursoId: string): Promise<Array<{ ano: number; semestre: number }>> {
  return db.periodoLetivo.findMany({ where: { cursoId, status: StatusPeriodo.ARQUIVADO }, select: { ano: true, semestre: true } });
}

export interface OfertaAluno {
  id: string;
  turma: string;
  professor: string | null;
  sala: string | null;
  modalidade: string | null;
  observacoes: string | null;
  vagas: number | null;
  vagasOcupadas: number | null;
  horarios: HorarioTurma[];
  disciplina: {
    id: string;
    codigo: string;
    nome: string;
    periodo: number;
    cargaHoraria: number;
    optativa: boolean;
    cor: DisciplinaMatriz["cor"];
    matriz: string;
  };
  periodo: { id: string; nome: string; status: StatusPeriodo };
}

const rotuloModalidade = (m: Modalidade | null) => (m ? MODALIDADE_ROTULOS[m] : null);

export async function listarOfertasParaAluno(filtro: { cursoId: string; periodoId?: string | null }): Promise<OfertaAluno[]> {
  const ofertas = await db.ofertaDisciplina.findMany({
    where: {
      ativa: true,
      periodoLetivo: { cursoId: filtro.cursoId, status: { in: [StatusPeriodo.PUBLICADO, StatusPeriodo.ARQUIVADO] } },
      ...(filtro.periodoId ? { periodoLetivoId: filtro.periodoId } : {}),
    },
    select: {
      id: true,
      turma: true,
      professor: true,
      sala: true,
      modalidade: true,
      observacoes: true,
      vagas: true,
      vagasOcupadas: true,
      horarios: {
        select: { diaSemana: true, horaInicio: true, horaFim: true, sala: true },
        orderBy: [{ diaSemana: "asc" }, { horaInicio: "asc" }],
      },
      disciplina: {
        select: {
          id: true,
          codigo: true,
          nome: true,
          periodoRecomendado: true,
          cargaHoraria: true,
          tipo: true,
          cor: true,
          matriz: { select: { nome: true } },
        },
      },
      periodoLetivo: { select: { id: true, nome: true, status: true, ano: true, semestre: true, vagasAtualizadasEm: true } },
    },
    orderBy: [{ periodoLetivo: { ano: "desc" } }, { periodoLetivo: { semestre: "desc" } }, { disciplina: { codigo: "asc" } }, { turma: "asc" }],
  });
  return ofertas.map((o) => ({
    id: o.id,
    turma: o.turma,
    professor: o.professor,
    sala: o.sala,
    modalidade: rotuloModalidade(o.modalidade),
    observacoes: o.observacoes,
    ...vagasParaOAluno(o, o.periodoLetivo),
    horarios: o.horarios,
    disciplina: {
      id: o.disciplina.id,
      codigo: o.disciplina.codigo,
      nome: o.disciplina.nome,
      periodo: o.disciplina.periodoRecomendado,
      cargaHoraria: o.disciplina.cargaHoraria,
      optativa: o.disciplina.tipo === "OPTATIVA",
      cor: corDsDaDisciplina(o.disciplina),
      matriz: o.disciplina.matriz.nome,
    },
    periodo: { id: o.periodoLetivo.id, nome: o.periodoLetivo.nome, status: o.periodoLetivo.status },
  }));
}

export async function disciplinasSemOferta(ofertas: readonly OfertaAluno[]) {
  const ofertadas = new Set(ofertas.map((o) => o.disciplina.id));
  if (!ofertadas.size) return [];
  const matrizes = await db.disciplina.findMany({ where: { id: { in: [...ofertadas] } }, select: { matrizCurricularId: true }, distinct: ["matrizCurricularId"] });
  const disciplinas = await db.disciplina.findMany({
    where: { matrizCurricularId: { in: matrizes.map((m) => m.matrizCurricularId) }, ativa: true, id: { notIn: [...ofertadas] } },
    select: {
      id: true,
      codigo: true,
      nome: true,
      periodoRecomendado: true,
      cargaHoraria: true,
      chTeorica: true,
      chPratica: true,
      tipo: true,
      cor: true,
      _count: {
        select: {
          equivalenciaItens: {
            where: {
              lado: LadoEquivalencia.ORIGEM,
              equivalencia: { ativa: true, status: StatusEquivalencia.APROVADA, escopo: EscopoEquivalencia.INTERNA },
            },
          },
          equivalenciasDoSie: { where: { motivo: { not: MotivoEquivalenciaDoSie.OUTRO_CAMPUS } } },
        },
      },
    },
    orderBy: [{ periodoRecomendado: "asc" }, { codigo: "asc" }],
  });
  return disciplinas.map((d) => ({
    equivalencias: d._count.equivalenciaItens + d._count.equivalenciasDoSie,
    id: d.id,
    codigo: d.codigo,
    nome: d.nome,
    periodo: d.periodoRecomendado,
    cargaHoraria: d.cargaHoraria,
    chTeorica: d.chTeorica,
    chPratica: d.chPratica,
    optativa: d.tipo === "OPTATIVA",
    cor: corDsDaDisciplina(d),
  }));
}

export interface TurmaResumo {
  ofertaId: string;
  turma: string;
  horarios: string;
  sala: string | null;
  professor: string | null;
  como?: string;
}

export function turmasPorCodigo(ofertas: readonly OfertaAluno[]): Record<string, TurmaResumo[]> {
  const r: Record<string, TurmaResumo[]> = {};
  for (const o of ofertas) {
    (r[o.disciplina.codigo] ??= []).push({
      ofertaId: o.id,
      turma: o.turma,
      horarios: formatarHorarios(o.horarios),
      sala: o.sala,
      professor: o.professor,
    });
  }
  return r;
}

export interface EquivalenciaResumo {
  id: string;
  texto: string;
}

export async function equivalenciasPorDisciplina(matrizId: string): Promise<Record<string, EquivalenciaResumo[]>> {
  const linhas = await listarEquivalenciasParaAluno({ matrizCurricularId: matrizId });
  const r: Record<string, EquivalenciaResumo[]> = {};
  for (const l of linhas) {
    const primeira = l.equivalentes[0];
    const texto = primeira
      ? `${l.equivalentes.map((e) => e.codigo).join(" e ")} (${rotuloCursoCurriculo(primeira.matriz.curso.nome, primeira.matriz.nome)})`
      : "";
    for (const o of l.origem) {
      if (o.matriz.id !== matrizId) continue;
      (r[o.id] ??= []).push({ id: l.id, texto });
    }
  }
  return r;
}

export async function carregarOndeMaisCursar(
  origemIds: readonly string[],
  periodo: { id: string; ano: number; semestre: number },
  campus: string | null,
): Promise<DadosOndeMaisCursar> {
  if (!origemIds.length) return semOndeMaisCursar();
  const [linhas, doCurriculo] = await Promise.all([
    listarEquivalenciasParaAluno({ origemDisciplinaIds: origemIds }),
    db.equivalenciaDoSie.groupBy({
      by: ["origemId"],
      where: { origemId: { in: [...origemIds] }, motivo: { not: MotivoEquivalenciaDoSie.OUTRO_CAMPUS } },
      _count: { _all: true },
    }),
  ]);
  const equivalencias = linhas.map(equivalenciaDoAluno);
  const equivalentes = [...new Set(equivalencias.flatMap((e) => e.equivalentes.map((d) => d.id)))];
  const turmas = equivalentes.length
    ? await db.ofertaDisciplina.findMany({
        where: {
          ativa: true,
          disciplinaId: { in: equivalentes },
          periodoLetivo: { status: StatusPeriodo.PUBLICADO, ano: periodo.ano, semestre: periodo.semestre },
        },
        select: {
          id: true,
          disciplinaId: true,
          turma: true,
          professor: true,
          sala: true,
          campus: true,
          modalidade: true,
          vagas: true,
          vagasOcupadas: true,
          escopoMatricula: true,
          horarios: {
            select: { diaSemana: true, horaInicio: true, horaFim: true, sala: true },
            orderBy: [{ diaSemana: "asc" }, { horaInicio: "asc" }],
          },
          periodoLetivo: {
            select: {
              id: true,
              nome: true,
              ano: true,
              semestre: true,
              status: true,
              vagasAtualizadasEm: true,
              curso: { select: { nome: true } },
            },
          },
        },
        orderBy: [{ turma: "asc" }],
      })
    : [];
  const lidas: TurmaEquivalente[] = turmas.map((t) => ({
    id: t.id,
    disciplinaId: t.disciplinaId,
    turma: t.turma,
    professor: t.professor,
    sala: t.sala,
    campus: t.campus,
    modalidade: rotuloModalidade(t.modalidade),
    ...vagasParaOAluno(t, t.periodoLetivo),
    soAlunosDoCurso: escopoSoDoCurso(t.escopoMatricula),
    horarios: t.horarios,
    periodo: {
      id: t.periodoLetivo.id,
      nome: t.periodoLetivo.nome,
      ano: t.periodoLetivo.ano,
      semestre: t.periodoLetivo.semestre,
      publicado: t.periodoLetivo.status === StatusPeriodo.PUBLICADO,
      curso: t.periodoLetivo.curso.nome,
    },
  }));
  return {
    origens: [...origemIds],
    equivalencias,
    doCurriculo: Object.fromEntries(doCurriculo.map((l) => [l.origemId, l._count._all])),
    ...turmasQueServem(lidas, periodo.id, campus),
  };
}

export type { TurmaDaSemana };
