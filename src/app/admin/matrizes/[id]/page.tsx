import { Role } from "@prisma/client";
import { notFound } from "next/navigation";
import { cache } from "react";

import { TelaMatrizCoordenacao } from "@/app/coordenacao/matriz/[id]/tela-matriz";
import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { carregarMatrizAdmin } from "@/modules/matrizes/consultas";

import { FaixaSemCoordenacao } from "../../_componentes/sem-coordenacao";
import { ementaDaDisciplinaAdminAction } from "./actions";

export const dynamic = "force-dynamic";

const carregar = cache(async (id: string) => {
  await exigirRole(Role.ADMIN_GERAL);
  try {
    return await carregarMatrizAdmin(id);
  } catch (e) {
    if (e instanceof ErroDominio) return null;
    throw e;
  }
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const dados = await carregar((await params).id);
  return { title: dados ? dados.matriz.nome : "Matriz" };
}

export default async function MatrizAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const dados = await carregar((await params).id);
  if (!dados) notFound();
  const { matriz, disciplinas, relacoes, comCoordenacao } = dados;
  return (
    <TelaMatrizCoordenacao
      matriz={matriz}
      disciplinas={disciplinas}
      relacoes={relacoes}
      leitura={{
        lista: "/admin/matrizes",
        ementa: ementaDaDisciplinaAdminAction,
        faixa: comCoordenacao || matriz.status === "ARQUIVADA" ? null : <FaixaSemCoordenacao cursoId={matriz.cursoId} />,
      }}
    />
  );
}
