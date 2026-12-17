import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { NAVEGACAO } from "@/components/shell/destinos";
import { MolduraPublica } from "@/components/shell/publico";
import { verificacaoEmailAtiva } from "@/modules/registro/service";

import { CadastroForm } from "./cadastro-form";

export const metadata: Metadata = { title: "Criar conta de aluno" };

export default async function CadastroPage() {
  const sessao = await auth();
  if (sessao?.user) {
    redirect(NAVEGACAO[sessao.user.role].inicio);
  }

  return (
    <MolduraPublica titulo="Criar conta de aluno" voltar="/">
      <CadastroForm confirmacaoEmail={verificacaoEmailAtiva()} />
    </MolduraPublica>
  );
}
