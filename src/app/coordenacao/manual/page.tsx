import { Role } from "@prisma/client";

import { TelaManual } from "@/components/manual/tela-manual";
import { exigirRole } from "@/lib/auth/session";
import { MANUAL_COORDENACAO } from "@/modules/manual/coordenacao";

export const dynamic = "force-dynamic";
export const metadata = { title: "Manual" };

export default async function ManualCoordenacaoPage() {
  await exigirRole(Role.COORDENACAO);
  return <TelaManual manual={MANUAL_COORDENACAO} inicio="/coordenacao" />;
}
