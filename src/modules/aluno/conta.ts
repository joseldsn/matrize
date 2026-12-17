import { StatusMatriz } from "@prisma/client";

import { db } from "@/lib/db";

import type { CursoOpcao, MatrizOpcao } from "./perfil";

export async function opcoesDeCursoEMatriz(): Promise<{ cursos: CursoOpcao[]; matrizesPorCurso: Record<string, MatrizOpcao[]> }> {
  const [cursos, matrizes] = await Promise.all([
    db.curso.findMany({
      where: { ativo: true },
      select: { id: true, nome: true, universidade: { select: { sigla: true } } },
      orderBy: [{ universidade: { sigla: "asc" } }, { nome: "asc" }],
    }),
    db.matrizCurricular.findMany({
      where: { ativa: true, status: { in: [StatusMatriz.PUBLICADA, StatusMatriz.ARQUIVADA] }, curso: { ativo: true } },
      select: { id: true, nome: true, anoInicio: true, cursoId: true },
      orderBy: { anoInicio: "desc" },
    }),
  ]);
  const matrizesPorCurso: Record<string, MatrizOpcao[]> = {};
  for (const m of matrizes) (matrizesPorCurso[m.cursoId] ??= []).push({ id: m.id, nome: m.nome, anoInicio: m.anoInicio });
  return {
    cursos: cursos.map((c) => ({ id: c.id, rotulo: `${c.nome} · ${c.universidade.sigla}` })),
    matrizesPorCurso,
  };
}

export type CampoCursoMatriz = "cursoId" | "matrizCurricularId";

export async function conferirCursoEMatriz(
  cursoId: string,
  matrizId: string | null,
): Promise<{ erro: string; campo: CampoCursoMatriz } | null> {
  const curso = await db.curso.findUnique({ where: { id: cursoId }, select: { ativo: true } });
  if (!curso?.ativo) return { erro: "Este curso não está disponível.", campo: "cursoId" };
  if (matrizId) {
    const m = await db.matrizCurricular.findUnique({ where: { id: matrizId }, select: { cursoId: true, status: true } });
    if (!m || m.cursoId !== cursoId || m.status === StatusMatriz.RASCUNHO) {
      return { erro: "Escolha uma matriz deste curso.", campo: "matrizCurricularId" };
    }
  }
  return null;
}
