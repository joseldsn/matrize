import { Role } from "@prisma/client";

import { exigirRole } from "@/lib/auth/session";
import { carregarContaAluno } from "@/modules/aluno/consultas";
import { primeiroNome } from "@/modules/aluno/perfil";

import { PrimeirosPassosAluno } from "./tela";

export const dynamic = "force-dynamic";
export const metadata = { title: "Primeiros passos" };

export default async function PrimeirosPassosAlunoPage() {
  const sessao = await exigirRole(Role.ALUNO);
  const conta = await carregarContaAluno(sessao.user.id);
  return (
    <PrimeirosPassosAluno
      modo="rever"
      usuarioId={sessao.user.id}
      nome={primeiroNome(conta?.nome ?? sessao.user.nome)}
      curso={conta?.curso ?? null}
      aberto={!conta?.primeirosPassosEm}
    />
  );
}
