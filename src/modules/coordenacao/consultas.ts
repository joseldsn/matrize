import { EscopoEquivalencia, StatusEquivalencia, StatusPeriodo } from "@prisma/client";

import { detectarConflitosDeRecurso } from "@/lib/conflito-recurso";
import { db } from "@/lib/db";

import type { DadosInicioCoordenacao, PeriodoDoInicio } from "./inicio";
import type { FatosPassosCoordenacao } from "./primeiros-passos";

export async function cursosDaConta(usuarioId: string): Promise<Array<{ id: string; nome: string }>> {
  const vinculos = await db.coordenacaoCurso.findMany({
    where: { usuarioId, ativa: true },
    select: { curso: { select: { id: true, nome: true } } },
    orderBy: { curso: { nome: "asc" } },
  });
  return vinculos.map((v) => v.curso);
}

export async function carregarInicioCoordenacao(usuarioId: string): Promise<DadosInicioCoordenacao> {
  const cursos = await cursosDaConta(usuarioId);
  const cursoIds = cursos.map((c) => c.id);
  if (cursoIds.length === 0) return { cursos: [], matrizes: [], periodos: [], analises: { internas: 0, externas: 0 } };

  const [matrizes, periodos, analises] = await Promise.all([
    db.matrizCurricular.findMany({
      where: { cursoId: { in: cursoIds }, ativa: true },
      select: { cursoId: true, status: true },
    }),
    db.periodoLetivo.findMany({
      where: { cursoId: { in: cursoIds }, status: { not: StatusPeriodo.ARQUIVADO } },
      select: {
        id: true,
        cursoId: true,
        nome: true,
        status: true,
        ano: true,
        semestre: true,
        ofertas: {
          where: { ativa: true },
          select: {
            id: true,
            turma: true,
            professor: true,
            sala: true,
            campus: true,
            disciplina: { select: { nome: true } },
            horarios: { select: { diaSemana: true, horaInicio: true, horaFim: true } },
          },
        },
      },
    }),
    db.equivalencia.groupBy({
      by: ["escopo"],
      where: { cursoId: { in: cursoIds }, ativa: true, status: StatusEquivalencia.EM_ANALISE },
      _count: { _all: true },
    }),
  ]);

  const doPeriodo = periodos.map((p): PeriodoDoInicio => {
    const conflitos = detectarConflitosDeRecurso(
      p.ofertas.map((o) => ({
        ofertaId: o.id,
        ofertaRotulo: `${o.disciplina.nome} (Turma ${o.turma})`,
        professor: o.professor,
        sala: o.sala,
        campus: o.campus,
        horarios: o.horarios,
      })),
    );
    return {
      id: p.id,
      cursoId: p.cursoId,
      nome: p.nome,
      status: p.status,
      ano: p.ano,
      semestre: p.semestre,
      ofertas: p.ofertas.length,
      conflitos: {
        sala: conflitos.filter((c) => c.tipo === "sala").length,
        professor: conflitos.filter((c) => c.tipo === "professor").length,
      },
    };
  });
  const contar = (escopo: EscopoEquivalencia) => analises.find((a) => a.escopo === escopo)?._count._all ?? 0;
  return {
    cursos,
    matrizes,
    periodos: doPeriodo,
    analises: { internas: contar(EscopoEquivalencia.INTERNA), externas: contar(EscopoEquivalencia.EXTERNA) },
  };
}

export async function carregarFatosPassosCoordenacao(usuarioId: string): Promise<FatosPassosCoordenacao> {
  const [conta, cursos] = await Promise.all([
    db.usuario.findUnique({ where: { id: usuarioId }, select: { senhaProvisoria: true, primeirosPassosEm: true } }),
    cursosDaConta(usuarioId),
  ]);
  const cursoIds = cursos.map((c) => c.id);
  const [matrizes, periodos] = await Promise.all([
    db.matrizCurricular.findMany({
      where: { cursoId: { in: cursoIds }, ativa: true },
      select: {
        id: true,
        nome: true,
        cursoId: true,
        status: true,
        _count: { select: { disciplinas: { where: { ativa: true } }, preRequisitos: true } },
      },
      orderBy: { atualizadoEm: "desc" },
    }),
    db.periodoLetivo.findMany({
      where: { cursoId: { in: cursoIds } },
      select: { id: true, nome: true, cursoId: true, status: true, _count: { select: { ofertas: { where: { ativa: true } } } } },
      orderBy: [{ ano: "desc" }, { semestre: "desc" }],
    }),
  ]);
  return {
    senhaProvisoria: conta?.senhaProvisoria ?? false,
    caminhoAberto: !conta?.primeirosPassosEm,
    cursos,
    matrizes: matrizes.map(({ _count, ...m }) => ({ ...m, disciplinasAtivas: _count.disciplinas, preRequisitos: _count.preRequisitos })),
    periodos: periodos.map(({ _count, ...p }) => ({ ...p, ofertasAtivas: _count.ofertas })),
  };
}
