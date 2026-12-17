import { Role } from "@prisma/client";
import { notFound, redirect } from "next/navigation";

import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { carregarSeletorDaUfu, valoresDaEquivalencia, type ValoresDaEquivalencia } from "@/modules/equivalencias/consultas";
import { rotuloDaTrilha } from "@/modules/equivalencias/visao";

import { FormEquivalencia } from "../../form-equivalencia";

export const dynamic = "force-dynamic";
export const metadata = { title: "Editar equivalência" };

const LISTA = "/coordenacao/equivalencias";

export default async function EditarEquivalenciaPage({ params }: { params: Promise<{ id: string }> }) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const { id } = await params;
  let v: ValoresDaEquivalencia;
  try {
    v = await valoresDaEquivalencia(id, sessao.user.id);
  } catch (e) {
    if (e instanceof ErroDominio) notFound();
    throw e;
  }
  if (v.escopo === "EXTERNA") redirect(`${LISTA}/externas/${id}/editar`);
  const seletor = await carregarSeletorDaUfu(sessao.user.id);
  const porId = new Map(v.extras.map((d) => [d.id, d]));
  const lado = (ids: string[]) => ids.flatMap((x) => porId.get(x) ?? []);
  const analise = `${LISTA}/${id}`;
  return (
    <>
      <BarraSuperior titulo="Editar equivalência" fechar={analise} />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[
          { rotulo: "Equivalências", href: LISTA },
          { rotulo: "Internas", href: LISTA },
          { rotulo: rotuloDaTrilha("INTERNA", lado(v.origem), lado(v.equivalente)), href: analise },
          { rotulo: "Editar" },
        ]}
        titulo="Editar equivalência"
      />
      <FormEquivalencia
        id={id}
        seletor={seletor}
        extras={v.extras}
        inicial={{
          origem: v.origem,
          equivalente: v.equivalente,
          observacoes: v.observacoes ?? "",
          status: v.status,
        }}
        voltar={analise}
      />
    </>
  );
}
