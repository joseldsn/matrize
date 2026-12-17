"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { exigirRole } from "@/lib/auth/session";
import { ErroDominio, RecursoDuplicado } from "@/lib/erros";
import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";
import { avisar } from "@/lib/mensagens-servidor";
import { novaCoordenacaoSchema } from "@/modules/coordenacoes/schemas";
import { alternarAtivacaoCoordenacao, criarCoordenacao, excluirCoordenacao } from "@/modules/coordenacoes/service";

export type CampoVinculo = "cursoId" | "usuarioId" | "nome" | "email" | "senha";
export type EstadoVinculo = { erros?: ErrosCampos<CampoVinculo>; erro?: string };

export async function vincularCoordenacaoAction(_estadoAnterior: EstadoVinculo, formData: FormData): Promise<EstadoVinculo> {
  const sessao = await exigirRole(Role.ADMIN_GERAL);
  const modo = formData.get("modo") === "novoUsuario" ? "novoUsuario" : "usuarioExistente";
  const parsed = novaCoordenacaoSchema.safeParse(
    modo === "novoUsuario"
      ? {
          modo,
          cursoId: formData.get("cursoId") ?? "",
          nome: formData.get("nome") ?? "",
          email: formData.get("email") ?? "",
          senha: formData.get("senha") ?? "",
        }
      : { modo, cursoId: formData.get("cursoId") ?? "", usuarioId: formData.get("usuarioId") ?? "" },
  );
  if (!parsed.success) return { erros: errosPorCampo<CampoVinculo>(parsed.error) };

  try {
    await criarCoordenacao(parsed.data, sessao.user.id);
  } catch (e) {
    if (e instanceof RecursoDuplicado) return { erros: modo === "novoUsuario" ? { email: e.message } : { usuarioId: e.message } };
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }

  revalidatePath("/admin", "layout");
  await avisar("coordenacao.vinculada");
  redirect("/admin/coordenacoes");
}

export async function definirAtivacaoCoordenacaoAction(id: string, ativa: boolean): Promise<{ ok?: boolean; erro?: string }> {
  const sessao = await exigirRole(Role.ADMIN_GERAL);
  try {
    await alternarAtivacaoCoordenacao(id, sessao.user.id, ativa);
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function excluirCoordenacaoAction(id: string): Promise<{ ok?: boolean; erro?: string }> {
  const sessao = await exigirRole(Role.ADMIN_GERAL);
  try {
    await excluirCoordenacao(id, sessao.user.id);
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}
