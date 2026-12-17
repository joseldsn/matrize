import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { NAVEGACAO } from "@/components/shell/destinos";
import { MolduraPublica, emailDoEndereco } from "@/components/shell/publico";
import { verificacaoEmailAtiva } from "@/modules/registro/service";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

// Atalhos só de desenvolvimento, com as contas do pnpm db:ficticios:aplicar. Se elas mudarem lá,
// mude aqui também.
const PRESETS_DEV: Record<string, { email: string; senha: string }> = {
  aluno: { email: "ana.teste@ufu.br", senha: "Teste@2026" },
};

const ehDev = process.env.NODE_ENV !== "production";

// O aviso vem de um código fixo no endereço, e nunca de texto livre.
const AVISOS_ORIGEM = {
  "senha-redefinida": "Senha redefinida. Entre com a nova senha.",
  cadastro: "Conta criada. Entre com seu email e senha.",
  existente: 'Este email já tem conta. Entre com a senha dela ou use "Esqueci minha senha".',
} as const;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    redirecionar?: string;
    preset?: string;
    email?: string;
    "senha-redefinida"?: string;
    cadastro?: string;
  }>;
}) {
  const sessao = await auth();
  const params = await searchParams;

  if (sessao?.user) {
    redirect(NAVEGACAO[sessao.user.role].inicio);
  }

  const preset = ehDev && params.preset ? PRESETS_DEV[params.preset] : undefined;
  const aviso =
    params["senha-redefinida"] === "1"
      ? AVISOS_ORIGEM["senha-redefinida"]
      : params.cadastro === "ok"
        ? AVISOS_ORIGEM.cadastro
        : params.cadastro === "existente"
          ? AVISOS_ORIGEM.existente
          : undefined;

  return (
    <MolduraPublica titulo="Entrar">
      <LoginForm
        redirecionar={params.redirecionar}
        emailInicial={preset?.email ?? emailDoEndereco(params.email)}
        senhaInicial={preset?.senha}
        aviso={aviso}
        tomAviso={params.cadastro === "existente" ? "info" : "sucesso"}
        confirmacaoEmail={verificacaoEmailAtiva()}
      />
    </MolduraPublica>
  );
}
