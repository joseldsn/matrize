"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";

import { exigirRole } from "@/lib/auth/session";
import type { CodigoMensagem } from "@/lib/mensagens";
import { carregarContaAluno, carregarFatosPassosAluno } from "@/modules/aluno/consultas";
import { passosAluno } from "@/modules/aluno/primeiros-passos";
import { encerrarPrimeirosPassos } from "@/modules/primeiros-passos/service";

export async function encerrarPrimeirosPassosAction(): Promise<CodigoMensagem> {
  const sessao = await exigirRole(Role.ALUNO);
  const conta = await carregarContaAluno(sessao.user.id);
  const passos = passosAluno(await carregarFatosPassosAluno(sessao.user.id, conta?.curso ?? null, 0));
  await encerrarPrimeirosPassos(sessao.user.id, passos, { pular: false });
  revalidatePath("/aluno", "layout");
  return "passos.concluidos";
}
