import { Role } from "@prisma/client";

import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";

import { FormInstituicao } from "../form-instituicao";

export const metadata = { title: "Nova instituição" };

const LISTA = "/coordenacao/equivalencias/instituicoes";

export default async function NovaInstituicaoPage() {
  await exigirRole(Role.COORDENACAO);
  return (
    <>
      <BarraSuperior titulo="Nova instituição" fechar={LISTA} />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[{ rotulo: "Instituições externas", href: LISTA }, { rotulo: "Nova instituição" }]}
        titulo="Nova instituição"
      />
      <FormInstituicao id={null} voltar={LISTA} />
    </>
  );
}
