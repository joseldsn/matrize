import { Role } from "@prisma/client";

import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";

import { UniversidadeForm } from "../universidade-form";

export const metadata = { title: "Nova universidade" };

export default async function NovaUniversidadePage() {
  await exigirRole(Role.ADMIN_GERAL);
  return (
    <>
      <BarraSuperior titulo="Nova universidade" fechar="/admin/universidades" />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[{ rotulo: "Universidades", href: "/admin/universidades" }, { rotulo: "Nova universidade" }]}
        titulo="Nova universidade"
      />
      <UniversidadeForm id={null} />
    </>
  );
}
