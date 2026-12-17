import type { StatusPeriodo } from "@prisma/client";

import { exigirCoordenacaoDoCurso } from "@/lib/auth/permissoes";
import { db } from "@/lib/db";
import { RecursoNaoEncontrado } from "@/lib/erros";
import { vagasParaOAluno } from "@/modules/ofertas/visao";

import { agruparPorTurma, compararFilasDoAluno, numerarFila, posicoesNasFilas } from "./regras";

export interface EntradaDaLista {
  id: string;
  posicao: number;
  nome: string;
  email: string;
  entrouEm: Date;
}

const paraLista = (e: { id: string; posicao: number; criadoEm: Date; aluno: { nome: string; email: string } }): EntradaDaLista => ({
  id: e.id,
  posicao: e.posicao,
  nome: e.aluno.nome,
  email: e.aluno.email,
  entrouEm: e.criadoEm,
});

export interface FilaDaTurma {
  ofertaId: string;
  turma: string;
  ativa: boolean;
  vagas: number | null;
  vagasOcupadas: number | null;
  disciplina: { codigo: string; nome: string };
  periodo: { id: string; nome: string; ano: number; semestre: number; status: StatusPeriodo; cursoId: string; curso: string };
  entradas: EntradaDaLista[];
}

export async function filaDaTurma(usuarioId: string, ofertaId: string): Promise<FilaDaTurma> {
  const t = await db.ofertaDisciplina.findUnique({
    where: { id: ofertaId },
    select: {
      turma: true,
      ativa: true,
      vagas: true,
      vagasOcupadas: true,
      disciplina: { select: { codigo: true, nome: true } },
      periodoLetivo: {
        select: { id: true, nome: true, ano: true, semestre: true, status: true, cursoId: true, curso: { select: { nome: true } } },
      },
    },
  });
  if (!t) throw new RecursoNaoEncontrado("Turma");
  await exigirCoordenacaoDoCurso(usuarioId, t.periodoLetivo.cursoId);
  const linhas = await db.filaEspera.findMany({
    where: { ofertaId },
    select: { id: true, criadoEm: true, aluno: { select: { nome: true, email: true } } },
  });
  const { periodoLetivo: p, ...turma } = t;
  return {
    ofertaId,
    ...turma,
    periodo: { id: p.id, nome: p.nome, ano: p.ano, semestre: p.semestre, status: p.status, cursoId: p.cursoId, curso: p.curso.nome },
    entradas: numerarFila(linhas).map(paraLista),
  };
}

export interface FilaDaOferta {
  ofertaId: string;
  turma: string;
  ativa: boolean;
  disciplina: { codigo: string; nome: string };
  entradas: EntradaDaLista[];
}

export async function filasDaOferta(usuarioId: string, periodoLetivoId: string): Promise<FilaDaOferta[]> {
  const oferta = await db.periodoLetivo.findUnique({ where: { id: periodoLetivoId }, select: { cursoId: true } });
  if (!oferta) throw new RecursoNaoEncontrado("Oferta");
  await exigirCoordenacaoDoCurso(usuarioId, oferta.cursoId);
  const linhas = await db.filaEspera.findMany({
    where: { oferta: { periodoLetivoId } },
    select: {
      id: true,
      ofertaId: true,
      criadoEm: true,
      aluno: { select: { nome: true, email: true } },
      oferta: { select: { turma: true, ativa: true, disciplina: { select: { codigo: true, nome: true } } } },
    },
  });
  return agruparPorTurma(linhas).map(({ ofertaId, oferta: { turma, ativa, disciplina }, entradas }) => ({
    ofertaId,
    turma,
    ativa,
    disciplina,
    entradas: entradas.map(paraLista),
  }));
}

export interface FilaDoAluno {
  entradaId: string;
  ofertaId: string;
  posicao: number;
  total: number;
  entrouEm: Date;
  turma: string;
  ativa: boolean;
  disciplina: { codigo: string; nome: string };
  periodo: { id: string; nome: string; ano: number; semestre: number; status: StatusPeriodo };
  curso: { id: string; nome: string };
  vagas: number | null;
  vagasOcupadas: number | null;
}

export async function filasDoAluno(alunoId: string): Promise<FilaDoAluno[]> {
  const minhas = await db.filaEspera.findMany({
    where: { alunoId },
    select: {
      id: true,
      ofertaId: true,
      criadoEm: true,
      oferta: {
        select: {
          turma: true,
          ativa: true,
          vagas: true,
          vagasOcupadas: true,
          disciplina: { select: { codigo: true, nome: true } },
          periodoLetivo: {
            select: {
              id: true,
              nome: true,
              ano: true,
              semestre: true,
              status: true,
              vagasAtualizadasEm: true,
              curso: { select: { id: true, nome: true } },
            },
          },
        },
      },
    },
  });
  if (!minhas.length) return [];
  const todas = await db.filaEspera.findMany({
    where: { ofertaId: { in: minhas.map((m) => m.ofertaId) } },
    select: { id: true, ofertaId: true, criadoEm: true },
  });
  const posicoes = posicoesNasFilas(todas);
  return minhas
    .flatMap(({ id, ofertaId, criadoEm, oferta: t }) => {
      const lugar = posicoes.get(id);
      if (!lugar) return [];
      const p = t.periodoLetivo;
      return [
        {
          entradaId: id,
          ofertaId,
          ...lugar,
          entrouEm: criadoEm,
          turma: t.turma,
          ativa: t.ativa,
          disciplina: t.disciplina,
          periodo: { id: p.id, nome: p.nome, ano: p.ano, semestre: p.semestre, status: p.status },
          curso: p.curso,
          ...vagasParaOAluno(t, p),
        },
      ];
    })
    .sort(compararFilasDoAluno);
}

/** Turmas em que o aluno está na fila, numa só consulta. O id do aluno vem da sessão, nunca do formulário. */
export async function ofertasNaFila(alunoId: string): Promise<Set<string>> {
  const entradas = await db.filaEspera.findMany({ where: { alunoId }, select: { ofertaId: true } });
  return new Set(entradas.map((e) => e.ofertaId));
}
