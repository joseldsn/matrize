"use server";

import { redirect } from "next/navigation";

import { ErroDominio } from "@/lib/erros";
import { temErros, valoresDoFormulario, type ErrosCampos } from "@/lib/formularios";
import { contaNoIp } from "@/lib/limite-tentativas";
import { ipDaAction, passouDoLimite, zerar } from "@/lib/limite-tentativas-servidor";
import { avisar } from "@/lib/mensagens-servidor";
import {
  pedirNovoLinkRedefinicao,
  redefinirSenha,
  type MotivoLinkInvalido,
} from "@/modules/recuperar-senha/service";
import { CAMPOS_NOVA_SENHA, validarNovaSenha, type CampoNovaSenha } from "@/modules/recuperar-senha/schemas";

export type RedefinirSenhaEstado = {
  erros?: ErrosCampos<CampoNovaSenha>;
  erro?: string;
  motivoToken?: MotivoLinkInvalido;
};

export async function redefinirSenhaAction(
  _estadoAnterior: RedefinirSenhaEstado,
  formData: FormData,
): Promise<RedefinirSenhaEstado> {
  const valores = valoresDoFormulario(formData, CAMPOS_NOVA_SENHA);
  const erros = validarNovaSenha(valores);
  if (temErros(erros)) return { erros };
  const ip = await ipDaAction();
  const limite = await passouDoLimite("redefinir.ip", ip);
  if (limite) return { erro: limite };

  const token = formData.get("token");
  let email: string;
  try {
    const resultado = await redefinirSenha({ token: typeof token === "string" ? token : "", ...valores });
    if (!resultado.ok) {
      return { motivoToken: resultado.motivo };
    }
    email = resultado.email;
  } catch (erro) {
    if (erro instanceof ErroDominio) {
      return { erro: erro.message };
    }
    throw erro;
  }

  await zerar("login.conta", contaNoIp(email, ip));
  redirect(`/login?senha-redefinida=1&email=${encodeURIComponent(email)}`);
}

export async function pedirNovoLinkRedefinicaoAction(formData: FormData): Promise<void> {
  if (await passouDoLimite("email.ip", await ipDaAction())) {
    await avisar("limite.excedido");
    redirect("/esqueci-senha");
  }
  const token = formData.get("token");
  const email = typeof token === "string" ? await pedirNovoLinkRedefinicao(token) : null;
  redirect(email ? `/esqueci-senha?email=${encodeURIComponent(email)}&enviado=1` : "/esqueci-senha");
}
