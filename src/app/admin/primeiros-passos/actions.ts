"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";

import { exigirRole } from "@/lib/auth/session";
import type { CodigoMensagem } from "@/lib/mensagens";
import { carregarFatosPassosAdmin } from "@/modules/admin/consultas";
import { passosAdmin } from "@/modules/admin/primeiros-passos";
import { encerrarPrimeirosPassos } from "@/modules/primeiros-passos/service";

export async function encerrarPrimeirosPassosAction(): Promise<CodigoMensagem> {
  const sessao = await exigirRole(Role.ADMIN_GERAL);
  const fim = await encerrarPrimeirosPassos(sessao.user.id, passosAdmin(await carregarFatosPassosAdmin()));
  revalidatePath("/admin", "layout");
  return fim === "concluir" ? "passos.concluidos" : "passos.pulados";
}
