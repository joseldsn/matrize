"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ErroDominio } from "@/lib/erros";
import { entrar, sair } from "@/modules/fila-espera/service";
import {
  adicionarOfertaNaSemana,
  limparPlanejamento,
  removerOferta,
  trocarNaSemana,
} from "@/modules/planejamentos/service";

type Resultado<T> = ({ ok: true } & T) | { ok: false; erro: string };

const id = z.string().uuid();

const idsValidos = (obrigatorios: unknown[], opcionais: unknown[] = []) =>
  obrigatorios.every((v) => id.safeParse(v).success) && opcionais.every((v) => v == null || id.safeParse(v).success);

async function naSemana<T extends object>(
  validos: boolean,
  fn: (alunoId: string) => Promise<T>,
): Promise<Resultado<T>> {
  const sessao = await exigirRole(Role.ALUNO);
  if (!validos) return { ok: false, erro: "Turma não encontrada." };
  try {
    const r = await fn(sessao.user.id);
    revalidatePath("/aluno", "layout");
    return { ok: true, ...r };
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    throw e;
  }
}

export async function adicionarTurmaAction(ofertaId: string, periodoId?: string | null, equivalenciaId?: string | null) {
  return naSemana(idsValidos([ofertaId], [periodoId, equivalenciaId]), (alunoId) =>
    adicionarOfertaNaSemana(alunoId, ofertaId, { periodoLetivoId: periodoId, equivalenciaId }),
  );
}

export async function removerTurmaAction(vinculoId: string) {
  return naSemana(idsValidos([vinculoId]), (alunoId) => removerOferta(vinculoId, alunoId));
}

export async function trocarTurmaAction(vinculoId: string, ofertaId: string, equivalenciaId?: string | null) {
  return naSemana(idsValidos([vinculoId, ofertaId], [equivalenciaId]), (alunoId) =>
    trocarNaSemana(alunoId, vinculoId, ofertaId, equivalenciaId ?? null),
  );
}

export async function limparSemanaAction(periodoId: string) {
  return naSemana(idsValidos([periodoId]), async (alunoId) => {
    const p = await db.planejamentoAluno.findUnique({
      where: { alunoId_periodoLetivoId: { alunoId, periodoLetivoId: periodoId } },
      select: { id: true },
    });
    return p ? limparPlanejamento(p.id, alunoId) : { removidas: 0 };
  });
}

export async function entrarNaFilaAction(ofertaId: string): Promise<Resultado<{ posicao: number | null; total: number | null }>> {
  return naSemana(idsValidos([ofertaId]), async (alunoId) => {
    const { lugar } = await entrar(alunoId, ofertaId);
    return { posicao: lugar?.posicao ?? null, total: lugar?.total ?? null };
  });
}

export async function sairDaFilaAction(ofertaId: string): Promise<Resultado<{ saiu: boolean }>> {
  return naSemana(idsValidos([ofertaId]), (alunoId) => sair(alunoId, ofertaId));
}
