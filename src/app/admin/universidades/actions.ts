"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { exigirRole } from "@/lib/auth/session";
import { ErroDominio, RecursoDuplicado } from "@/lib/erros";
import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";
import { avisar } from "@/lib/mensagens-servidor";
import { universidadeSchema } from "@/modules/universidades/schemas";
import { alternarAtivacaoUniversidade, atualizarUniversidade, criarUniversidade } from "@/modules/universidades/service";

export type CampoUniversidade = "nome" | "sigla" | "cidade" | "estado";
export type EstadoUniversidade = { erros?: ErrosCampos<CampoUniversidade>; erro?: string };

export async function salvarUniversidadeAction(
  id: string | null,
  _estadoAnterior: EstadoUniversidade,
  formData: FormData,
): Promise<EstadoUniversidade> {
  const sessao = await exigirRole(Role.ADMIN_GERAL);
  const parsed = universidadeSchema.safeParse({
    nome: formData.get("nome") ?? "",
    sigla: formData.get("sigla") ?? "",
    cidade: formData.get("cidade") ?? "",
    estado: formData.get("estado") ?? "",
  });
  if (!parsed.success) return { erros: errosPorCampo<CampoUniversidade>(parsed.error) };

  try {
    if (id) await atualizarUniversidade(id, parsed.data, sessao.user.id);
    else await criarUniversidade(parsed.data, sessao.user.id);
  } catch (e) {
    if (e instanceof RecursoDuplicado) return { erros: { sigla: e.message } };
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }

  revalidatePath("/admin", "layout");
  await avisar(id ? "universidade.salva" : "universidade.criada");
  redirect("/admin/universidades");
}

export async function definirAtivacaoUniversidadeAction(id: string, ativa: boolean): Promise<{ ok?: boolean; erro?: string }> {
  const sessao = await exigirRole(Role.ADMIN_GERAL);
  try {
    await alternarAtivacaoUniversidade(id, sessao.user.id, ativa);
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}
