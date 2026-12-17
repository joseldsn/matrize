import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { NAVEGACAO } from "@/components/shell/destinos";
import { MolduraPublica, emailDoEndereco } from "@/components/shell/publico";

import { EsqueciSenhaForm } from "./esqueci-senha-form";

export const metadata: Metadata = { title: "Recuperar senha" };

export default async function EsqueciSenhaPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; enviado?: string }>;
}) {
  const sessao = await auth();
  if (sessao?.user) {
    redirect(NAVEGACAO[sessao.user.role].inicio);
  }

  const params = await searchParams;
  const email = emailDoEndereco(params.email);
  return (
    <MolduraPublica titulo="Recuperar senha">
      <EsqueciSenhaForm
        emailInicial={email}
        enviadoPara={email && params.enviado === "1" ? email : undefined}
      />
    </MolduraPublica>
  );
}
