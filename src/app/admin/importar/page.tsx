import { Role } from "@prisma/client";
import { z } from "zod";

import { exigirRole } from "@/lib/auth/session";
import { opcoesDaImportacaoSie } from "@/modules/admin/consultas";

import { AssistenteImportacaoSie } from "./assistente-sie";

export const dynamic = "force-dynamic";
export const metadata = { title: "Importar relatórios" };

export default async function ImportarSiePage({ searchParams }: { searchParams: Promise<{ curso?: string }> }) {
  await exigirRole(Role.ADMIN_GERAL);
  const { curso } = await searchParams;
  const { universidades, universidadeInicial } = await opcoesDaImportacaoSie(
    curso && z.string().uuid().safeParse(curso).success ? curso : undefined,
  );
  return <AssistenteImportacaoSie universidades={universidades} universidadeInicial={universidadeInicial} />;
}
