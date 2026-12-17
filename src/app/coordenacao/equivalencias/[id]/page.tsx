import { Role } from "@prisma/client";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";

import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { carregarAnalise } from "@/modules/equivalencias/consultas";
import { rotuloDaTrilha } from "@/modules/equivalencias/visao";

import { TelaAnalise } from "../tela-analise";

export const dynamic = "force-dynamic";

const carregar = cache(async (id: string) => {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    return await carregarAnalise(id, sessao.user.id);
  } catch (e) {
    if (e instanceof ErroDominio) return null;
    throw e;
  }
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const a = await carregar((await params).id);
  return { title: a ? rotuloDaTrilha(a.escopo, a.precisa.disciplinas, a.aproveitado.disciplinas) : "Equivalência" };
}

export default async function EquivalenciaPage({ params }: { params: Promise<{ id: string }> }) {
  const analise = await carregar((await params).id);
  if (!analise) notFound();
  if (analise.escopo === "EXTERNA") redirect(`/coordenacao/equivalencias/externas/${analise.id}`);
  return <TelaAnalise analise={analise} />;
}
