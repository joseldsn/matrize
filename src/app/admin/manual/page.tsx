import { Role } from "@prisma/client";

import { TelaManual } from "@/components/manual/tela-manual";
import { exigirRole } from "@/lib/auth/session";
import { MANUAL_ADMIN } from "@/modules/manual/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Manual" };

export default async function ManualAdminPage() {
  await exigirRole(Role.ADMIN_GERAL);
  return <TelaManual manual={MANUAL_ADMIN} inicio="/admin" />;
}
