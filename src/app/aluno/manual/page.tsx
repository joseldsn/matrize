import { Role } from "@prisma/client";

import { TelaManual } from "@/components/manual/tela-manual";
import { exigirRole } from "@/lib/auth/session";
import { MANUAL_ALUNO } from "@/modules/manual/aluno";

export const dynamic = "force-dynamic";
export const metadata = { title: "Manual" };

export default async function ManualAlunoPage() {
  await exigirRole(Role.ALUNO);
  return <TelaManual manual={MANUAL_ALUNO} inicio="/aluno" />;
}
