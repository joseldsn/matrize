import { Role } from "@prisma/client";
import { notFound } from "next/navigation";
import { cache } from "react";

import { TelaPeriodo } from "@/app/coordenacao/horarios/[id]/tela-periodo";
import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { carregarPeriodoAdmin } from "@/modules/periodos/consultas";

import { FaixaSemCoordenacao } from "../../_componentes/sem-coordenacao";

export const dynamic = "force-dynamic";

const carregar = cache(async (id: string) => {
  await exigirRole(Role.ADMIN_GERAL);
  try {
    return await carregarPeriodoAdmin(id);
  } catch (e) {
    if (e instanceof ErroDominio) return null;
    throw e;
  }
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const dados = await carregar((await params).id);
  return { title: dados ? dados.periodo.nome : "Oferta" };
}

export default async function PeriodoAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const dados = await carregar((await params).id);
  if (!dados) notFound();
  const { periodo, ofertas, conflitos, comCoordenacao } = dados;
  return (
    <TelaPeriodo
      periodo={periodo}
      ofertas={ofertas}
      conflitos={conflitos}
      leitura={{
        lista: "/admin/periodos",
        faixa: comCoordenacao || periodo.status === "ARQUIVADO" ? null : <FaixaSemCoordenacao cursoId={periodo.cursoId} />,
      }}
    />
  );
}
