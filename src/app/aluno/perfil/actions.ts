"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { signOut } from "@/auth";
import { auditar } from "@/lib/auditoria";
import { exigirRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { avisar } from "@/lib/mensagens-servidor";
import { conferirCursoEMatriz } from "@/modules/aluno/conta";
import { anoIngressoSchema, lerAno, semestreIngressoSchema } from "@/modules/aluno/perfil";
import { removerFilasDoAluno } from "@/modules/fila-espera/service";
import { apagarHistoricosGuardados } from "@/modules/historico-importacao/historicos";

const perfilSchema = z.object({
  nome: z.string().trim().min(2, "Escreva o nome completo.").max(100, "Use no máximo 100 caracteres."),
  cursoId: z.string().uuid("Escolha um curso da lista.").nullable(),
  matrizCurricularId: z.string().uuid("Escolha uma matriz da lista.").nullable(),
  anoIngresso: anoIngressoSchema,
  semestreIngresso: semestreIngressoSchema,
});

export type CampoPerfil = "nome" | "cursoId" | "matrizCurricularId" | "anoIngresso" | "semestreIngresso";
export type ResultadoPerfil = { ok: true } | { ok: false; erro: string; campo?: CampoPerfil };

function vazioParaNulo(v: FormDataEntryValue | null): string | null {
  const t = String(v ?? "").trim();
  return t || null;
}

export async function salvarPerfilAction(formData: FormData): Promise<ResultadoPerfil> {
  const sessao = await exigirRole(Role.ALUNO);
  const parsed = perfilSchema.safeParse({
    nome: String(formData.get("nome") ?? ""),
    cursoId: vazioParaNulo(formData.get("cursoId")),
    matrizCurricularId: vazioParaNulo(formData.get("matrizCurricularId")),
    anoIngresso: lerAno(String(formData.get("anoIngresso") ?? "")),
    semestreIngresso: lerAno(String(formData.get("semestreIngresso") ?? "")),
  });
  if (!parsed.success) {
    const e = parsed.error.errors[0];
    return { ok: false, erro: e?.message ?? "Dados inválidos.", campo: e?.path[0] as CampoPerfil | undefined };
  }
  const { nome, cursoId, anoIngresso, semestreIngresso } = parsed.data;
  const matrizCurricularId = cursoId ? parsed.data.matrizCurricularId : null;

  const antes = await db.usuario.findUnique({
    where: { id: sessao.user.id },
    select: { nome: true, cursoAtualId: true, matrizCurricularId: true, anoIngresso: true, semestreIngresso: true },
  });
  if (!antes) return { ok: false, erro: "Conta não encontrada. Entre de novo." };

  if (cursoId && (cursoId !== antes.cursoAtualId || matrizCurricularId !== antes.matrizCurricularId)) {
    const recusa = await conferirCursoEMatriz(cursoId, matrizCurricularId);
    if (recusa) return { ok: false, ...recusa };
  }

  const depois = { nome, cursoAtualId: cursoId, matrizCurricularId, anoIngresso, semestreIngresso };
  await db.usuario.update({ where: { id: sessao.user.id }, data: depois });
  await auditar({
    usuarioId: sessao.user.id,
    acao: "perfil.atualizar",
    entidade: "Usuario",
    entidadeId: sessao.user.id,
    antes,
    depois,
  });
  revalidatePath("/aluno", "layout");
  return { ok: true };
}

export async function excluirContaAction(): Promise<void> {
  const sessao = await exigirRole(Role.ALUNO);
  await db.usuario.update({ where: { id: sessao.user.id }, data: { ativo: false } });
  await apagarHistoricosGuardados(sessao.user.id);
  try {
    await removerFilasDoAluno(sessao.user.id);
  } catch (e) {
    console.error("[perfil] conta excluída, filas de espera não removidas", e);
  }
  await auditar({
    usuarioId: sessao.user.id,
    acao: "perfil.excluir",
    entidade: "Usuario",
    entidadeId: sessao.user.id,
    depois: { ativo: false },
  });
  await signOut({ redirect: false });
  await avisar("conta.excluida");
  redirect("/login");
}
