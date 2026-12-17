import { Role } from "@prisma/client";
import { notFound } from "next/navigation";
import { cache } from "react";

import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { filasDaOferta } from "@/modules/fila-espera/consultas";
import { carregarPeriodoParaCoordenacao } from "@/modules/periodos/consultas";

import { TelaPeriodo } from "./tela-periodo";

export const dynamic = "force-dynamic";

const carregar = cache(async (id: string) => {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    const [dados, filas] = await Promise.all([carregarPeriodoParaCoordenacao(id, sessao.user.id), filasDaOferta(sessao.user.id, id)]);
    return { ...dados, filas };
  } catch (e) {
    if (e instanceof ErroDominio) return null;
    throw e;
  }
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const dados = await carregar((await params).id);
  return { title: dados ? dados.periodo.nome : "Oferta" };
}

export default async function PeriodoPage({ params }: { params: Promise<{ id: string }> }) {
  const dados = await carregar((await params).id);
  if (!dados) notFound();
  return <TelaPeriodo periodo={dados.periodo} ofertas={dados.ofertas} conflitos={dados.conflitos} filas={dados.filas} />;
}
