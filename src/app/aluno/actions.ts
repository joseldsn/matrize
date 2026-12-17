"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { auditar } from "@/lib/auditoria";
import { exigirRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { conferirCursoEMatriz } from "@/modules/aluno/conta";
import { anoIngressoSchema, lerAno, semestreIngressoSchema } from "@/modules/aluno/perfil";

const escolhaSchema = z.object({
  cursoId: z.string().uuid("Escolha o curso."),
  matrizCurricularId: z.string().uuid("Escolha a matriz.").nullable(),
  anoIngresso: anoIngressoSchema,
  semestreIngresso: semestreIngressoSchema,
});

export type CampoPrimeiroAcesso = "cursoId" | "matrizCurricularId" | "anoIngresso" | "semestreIngresso";
export type ErroPrimeiroAcesso = { ok: false; erro: string; campo?: CampoPrimeiroAcesso };
export type ResultadoPrimeiroAcesso = { ok: true } | ErroPrimeiroAcesso;

export async function escolherCursoAction(formData: FormData): Promise<ResultadoPrimeiroAcesso> {
  const sessao = await exigirRole(Role.ALUNO);
  const matriz = String(formData.get("matrizCurricularId") ?? "").trim();
  const parsed = escolhaSchema.safeParse({
    cursoId: String(formData.get("cursoId") ?? ""),
    matrizCurricularId: matriz || null,
    anoIngresso: lerAno(String(formData.get("anoIngresso") ?? "")),
    semestreIngresso: lerAno(String(formData.get("semestreIngresso") ?? "")),
  });
  if (!parsed.success) {
    const e = parsed.error.errors[0];
    return { ok: false, erro: e?.message ?? "Dados inválidos.", campo: e?.path[0] as CampoPrimeiroAcesso | undefined };
  }
  const { cursoId, matrizCurricularId, anoIngresso, semestreIngresso } = parsed.data;

  const recusa = await conferirCursoEMatriz(cursoId, matrizCurricularId);
  if (recusa) return { ok: false, ...recusa };

  const antes = await db.usuario.findUnique({
    where: { id: sessao.user.id },
    select: { cursoAtualId: true, matrizCurricularId: true, anoIngresso: true, semestreIngresso: true },
  });
  await db.usuario.update({
    where: { id: sessao.user.id },
    data: { cursoAtualId: cursoId, matrizCurricularId, anoIngresso, semestreIngresso },
  });
  await auditar({
    usuarioId: sessao.user.id,
    acao: "perfil.atualizar",
    entidade: "Usuario",
    entidadeId: sessao.user.id,
    antes,
    depois: { cursoAtualId: cursoId, matrizCurricularId, anoIngresso, semestreIngresso },
  });
  revalidatePath("/aluno", "layout");
  return { ok: true };
}
