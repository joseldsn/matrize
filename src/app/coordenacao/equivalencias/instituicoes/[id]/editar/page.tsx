import { Role } from "@prisma/client";
import { notFound } from "next/navigation";
import { cache } from "react";

import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { carregarInstituicaoDoCatalogo } from "@/modules/catalogo-externo/consultas";
import { nomeCurtoDaInstituicao } from "@/modules/catalogo-externo/visao";

import { FormInstituicao } from "../../form-instituicao";

type Props = { params: Promise<{ id: string }> };

const LISTA = "/coordenacao/equivalencias/instituicoes";

const carregar = cache(async (id: string) => {
  try {
    return await carregarInstituicaoDoCatalogo(id);
  } catch (e) {
    if (e instanceof ErroDominio) notFound();
    throw e;
  }
});

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  return { title: `Editar ${nomeCurtoDaInstituicao(await carregar(id))}` };
}

export default async function EditarInstituicaoPage({ params }: Props) {
  await exigirRole(Role.COORDENACAO);
  const { id } = await params;
  const inst = await carregar(id);
  const nome = nomeCurtoDaInstituicao(inst);
  const voltar = `${LISTA}/${inst.id}`;
  return (
    <>
      <BarraSuperior titulo={`Editar ${nome}`} fechar={voltar} />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[{ rotulo: "Instituições externas", href: LISTA }, { rotulo: nome, href: voltar }, { rotulo: "Editar" }]}
        titulo={`Editar ${nome}`}
      />
      <FormInstituicao
        id={inst.id}
        inicial={{ nome: inst.nome, sigla: inst.sigla, cidade: inst.cidade, estado: inst.estado, observacoes: inst.observacoes }}
        voltar={voltar}
      />
    </>
  );
}
