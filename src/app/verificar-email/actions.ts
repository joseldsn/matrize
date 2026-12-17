"use server";

import { redirect } from "next/navigation";

import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";
import { ipDaAction, passouDoLimite } from "@/lib/limite-tentativas-servidor";
import { avisar } from "@/lib/mensagens-servidor";
import { pedirNovoLinkVerificacao, reenviarVerificacao } from "@/modules/registro/service";
import { reenvioVerificacaoSchema } from "@/modules/registro/schemas";

export type ReenvioEstado = { ok?: boolean; erros?: ErrosCampos<"email">; erro?: string };

export async function reenviarVerificacaoAction(
  _estadoAnterior: ReenvioEstado,
  formData: FormData,
): Promise<ReenvioEstado> {
  const parsed = reenvioVerificacaoSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return { erros: errosPorCampo<"email">(parsed.error) };
  }

  const limite = await passouDoLimite("email.ip", await ipDaAction());
  if (limite) return { erro: limite };

  await reenviarVerificacao(parsed.data.email);
  return { ok: true };
}

export async function reenviarLinkDoLoginAction(formData: FormData): Promise<void> {
  const parsed = reenvioVerificacaoSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) redirect("/verificar-email");
  if (await passouDoLimite("email.ip", await ipDaAction())) {
    await avisar("limite.excedido");
    redirect("/verificar-email");
  }
  await reenviarVerificacao(parsed.data.email);
  redirect(`/verificar-email?email=${encodeURIComponent(parsed.data.email)}`);
}

export async function pedirNovoLinkVerificacaoAction(formData: FormData): Promise<void> {
  if (await passouDoLimite("email.ip", await ipDaAction())) {
    await avisar("limite.excedido");
    redirect("/verificar-email");
  }
  const token = formData.get("token");
  const email = typeof token === "string" ? await pedirNovoLinkVerificacao(token) : null;
  redirect(email ? `/verificar-email?email=${encodeURIComponent(email)}` : "/verificar-email");
}
