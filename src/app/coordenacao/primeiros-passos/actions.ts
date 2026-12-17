"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";

import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { valoresDoFormulario, type ErrosCampos } from "@/lib/formularios";
import type { CodigoMensagem } from "@/lib/mensagens";
import { carregarFatosPassosCoordenacao } from "@/modules/coordenacao/consultas";
import { passosCoordenacao } from "@/modules/coordenacao/primeiros-passos";
import { encerrarPrimeirosPassos } from "@/modules/primeiros-passos/service";
import { CAMPOS_TROCAR_SENHA, type CampoTrocarSenha } from "@/modules/recuperar-senha/schemas";
import { trocarSenha } from "@/modules/recuperar-senha/service";

export async function encerrarPrimeirosPassosAction(): Promise<CodigoMensagem> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const fim = await encerrarPrimeirosPassos(sessao.user.id, passosCoordenacao(await carregarFatosPassosCoordenacao(sessao.user.id)));
  revalidatePath("/coordenacao", "layout");
  return fim === "concluir" ? "passos.concluidos" : "passos.pulados";
}

export type DefinirSenhaEstado = { ok?: boolean; erros?: ErrosCampos<CampoTrocarSenha>; erro?: string };

export async function definirSenhaAction(_estado: DefinirSenhaEstado, formData: FormData): Promise<DefinirSenhaEstado> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    const r = await trocarSenha(sessao.user.id, valoresDoFormulario(formData, CAMPOS_TROCAR_SENHA));
    if (!r.ok) return { erros: r.erros };
  } catch (erro) {
    if (erro instanceof ErroDominio) return { erro: erro.message };
    throw erro;
  }
  return { ok: true };
}
