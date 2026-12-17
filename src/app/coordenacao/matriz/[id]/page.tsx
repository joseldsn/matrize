import { Role } from "@prisma/client";
import { notFound } from "next/navigation";
import { cache } from "react";

import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { carregarMatrizDaCoordenacao } from "@/modules/matrizes/consultas";

import { TelaMatrizCoordenacao } from "./tela-matriz";

export const dynamic = "force-dynamic";

const carregar = cache(async (id: string) => {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    return await carregarMatrizDaCoordenacao(id, sessao.user.id);
  } catch (e) {
    if (e instanceof ErroDominio) return null;
    throw e;
  }
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const dados = await carregar((await params).id);
  return { title: dados ? dados.matriz.nome : "Matriz" };
}

export default async function MatrizPage({ params }: { params: Promise<{ id: string }> }) {
  const dados = await carregar((await params).id);
  if (!dados) notFound();
  return <TelaMatrizCoordenacao matriz={dados.matriz} disciplinas={dados.disciplinas} relacoes={dados.relacoes} />;
}
