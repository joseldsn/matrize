import type { Prisma } from "@prisma/client";

import type { AlunoDaFila } from "./regras";

export const SELECAO_TURMA_DA_FILA = {
  turma: true,
  ativa: true,
  vagas: true,
  vagasOcupadas: true,
  escopoMatricula: true,
  disciplina: { select: { codigo: true } },
  periodoLetivo: {
    select: { status: true, vagasAtualizadasEm: true, cursoId: true, curso: { select: { nome: true, universidadeId: true } } },
  },
} satisfies Prisma.OfertaDisciplinaSelect;

export const SELECAO_ALUNO_DA_FILA = {
  role: true,
  ativo: true,
  cursoAtualId: true,
  cursoAtual: { select: { universidadeId: true } },
} satisfies Prisma.UsuarioSelect;

export function paraAlunoDaFila(u: Prisma.UsuarioGetPayload<{ select: typeof SELECAO_ALUNO_DA_FILA }>): AlunoDaFila {
  return { role: u.role, ativo: u.ativo, cursoAtualId: u.cursoAtualId, universidadeId: u.cursoAtual?.universidadeId ?? null };
}
