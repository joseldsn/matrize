"use server";

import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";
import { ipDaAction, passouDoLimite } from "@/lib/limite-tentativas-servidor";
import { solicitarReset } from "@/modules/recuperar-senha/service";
import { solicitarResetSchema } from "@/modules/recuperar-senha/schemas";

export type EsqueciSenhaEstado = {
  enviadoPara?: string;
  erros?: ErrosCampos<"email">;
  erro?: string;
};

export async function esqueciSenhaAction(
  _estadoAnterior: EsqueciSenhaEstado,
  formData: FormData,
): Promise<EsqueciSenhaEstado> {
  const parsed = solicitarResetSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return { erros: errosPorCampo<"email">(parsed.error) };
  }

  const limite = await passouDoLimite("email.ip", await ipDaAction());
  if (limite) return { erro: limite };

  await solicitarReset(parsed.data.email);
  return { enviadoPara: parsed.data.email };
}
