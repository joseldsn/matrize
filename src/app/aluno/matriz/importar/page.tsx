import { Role } from "@prisma/client";
import { redirect } from "next/navigation";

import { exigirRole } from "@/lib/auth/session";
import { carregarDadosDaMatriz, resolverMatrizDoAluno } from "@/modules/aluno/consultas";

import { AssistenteImportacao } from "./assistente-importacao";

export const dynamic = "force-dynamic";
export const metadata = { title: "Importar histórico" };

export default async function ImportarHistoricoPage({
  searchParams,
}: {
  searchParams: Promise<{ matriz?: string }>;
}) {
  const sessao = await exigirRole(Role.ALUNO);
  const { matriz: escolhida } = await searchParams;
  const resolucao = await resolverMatrizDoAluno(sessao.user.id, escolhida ?? null);
  if (resolucao.tipo !== "ok") redirect("/aluno/matriz");

  const m = resolucao.matriz;
  const dados = await carregarDadosDaMatriz(m.id, sessao.user.id);
  return (
    <AssistenteImportacao
      matriz={{ id: m.id, nome: m.nome }}
      voltar={m.origem === "escolhida" ? `/aluno/matriz?matriz=${m.id}` : "/aluno/matriz"}
      disciplinas={dados.disciplinas}
      relacoes={dados.relacoes}
      registros={dados.registros}
      equivalencias={dados.equivalencias}
    />
  );
}
