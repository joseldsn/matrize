"use server";

import type { Role } from "@prisma/client";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";

import { MuitasTentativas, signIn, SistemaOcupado } from "@/auth";
import { NAVEGACAO } from "@/components/shell/destinos";
import { db } from "@/lib/db";
import { avisar } from "@/lib/mensagens-servidor";
import { CAMPOS_ENTRAR, destinoSeguro, validarEntrada, type CampoEntrar } from "@/lib/auth/entrar";
import { temErros, valoresDoFormulario, type ErrosCampos } from "@/lib/formularios";
import { textoDoLimite } from "@/lib/limite-tentativas";

type PerfilDev = Role;

const TEXTO_SISTEMA_OCUPADO = "O sistema está ocupado agora. Tente de novo em alguns instantes.";

export type LoginEstado = {
  erros?: ErrosCampos<CampoEntrar>;
  /** Email ou senha recusados. O erro é o mesmo para conta inexistente, inativa ou sem confirmação. */
  recusado?: boolean;
  erro?: string;
};

export async function loginAction(
  _estadoAnterior: LoginEstado,
  formData: FormData,
): Promise<LoginEstado> {
  const valores = valoresDoFormulario(formData, CAMPOS_ENTRAR);
  const erros = validarEntrada(valores);
  if (temErros(erros)) return { erros };

  const email = valores.email.trim().toLowerCase();
  try {
    await signIn("credentials", { email, senha: valores.senha, redirect: false });
  } catch (erro) {
    if (erro instanceof MuitasTentativas) return { erro: textoDoLimite(erro.esperaMin) };
    if (erro instanceof SistemaOcupado) return { erro: TEXTO_SISTEMA_OCUPADO };
    if (erro instanceof AuthError) {
      return { recusado: true };
    }
    throw erro;
  }

  const conta = await db.usuario
    .findUnique({ where: { email }, select: { role: true } })
    .catch(() => null);
  const destinoPadrao = conta ? NAVEGACAO[conta.role].inicio : "/";
  const solicitado = formData.get("redirecionar");
  redirect(destinoSeguro(typeof solicitado === "string" ? solicitado : null, destinoPadrao));
}

export async function loginDevAction(perfil: PerfilDev): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    redirect("/login");
  }

  const credenciais: Record<PerfilDev, { email: string; senha: string }> = {
    ALUNO: { email: "ana.teste@ufu.br", senha: "Teste@2026" },
    COORDENACAO: { email: "coord.teste@ufu.br", senha: "Teste@2026" },
    ADMIN_GERAL: {
      email: (process.env.SEED_ADMIN_EMAIL ?? "").trim().toLowerCase(),
      senha: process.env.SEED_ADMIN_SENHA ?? "",
    },
  };

  const { email, senha } = credenciais[perfil];

  if (!email || !senha) {
    await avisar("entrar.dev-sem-credenciais");
    redirect("/login");
  }

  let falhou = false;
  try {
    await signIn("credentials", { email, senha, redirect: false });
  } catch (erro) {
    if (erro instanceof AuthError) {
      falhou = true;
    } else {
      throw erro;
    }
  }

  if (falhou) {
    await avisar("entrar.dev-falhou");
    redirect("/login");
  }

  redirect(NAVEGACAO[perfil].inicio);
}
