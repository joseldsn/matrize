"use server";

import { redirect } from "next/navigation";
import { AuthError } from "next-auth";

import { signIn } from "@/auth";
import { NAVEGACAO } from "@/components/shell/destinos";
import { ErroDominio } from "@/lib/erros";
import { temErros, valoresDoFormulario, type ErrosCampos } from "@/lib/formularios";
import { ipDaAction, passouDoLimite } from "@/lib/limite-tentativas-servidor";
import { cadastrarAluno } from "@/modules/registro/service";
import { CAMPOS_CADASTRO, validarCadastro, type CampoCadastro } from "@/modules/registro/schemas";

export type CadastroEstado = {
  erros?: ErrosCampos<CampoCadastro>;
  erro?: string;
};

export async function cadastroAction(
  _estadoAnterior: CadastroEstado,
  formData: FormData,
): Promise<CadastroEstado> {
  const valores = valoresDoFormulario(formData, CAMPOS_CADASTRO);
  const erros = validarCadastro(valores);
  if (temErros(erros)) return { erros };
  const limite = await passouDoLimite("cadastro.ip", await ipDaAction());
  if (limite) return { erro: limite };

  let destino: string;
  try {
    const { emailUsado, verificacaoPendente, contaNova } = await cadastrarAluno(valores);
    const email = encodeURIComponent(emailUsado);
    if (verificacaoPendente) {
      destino = `/verificar-email?email=${email}`;
    } else if (await entrarComACadastrada(emailUsado, valores.senha)) {
      destino = contaNova ? NAVEGACAO.ALUNO.inicio : "/login";
    } else {
      destino = `/login?cadastro=${contaNova ? "ok" : "existente"}&email=${email}`;
    }
  } catch (erro) {
    if (erro instanceof ErroDominio) {
      return { erro: erro.message };
    }
    throw erro;
  }
  redirect(destino);
}

async function entrarComACadastrada(email: string, senha: string): Promise<boolean> {
  try {
    await signIn("credentials", { email, senha, redirect: false });
    return true;
  } catch (erro) {
    if (erro instanceof AuthError) return false;
    throw erro;
  }
}
