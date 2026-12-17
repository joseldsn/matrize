import { Role } from "@prisma/client";

import { AppShell } from "@/components/shell/app-shell";
import { exigirRole } from "@/lib/auth/session";

export default async function CoordenacaoLayout({ children }: { children: React.ReactNode }) {
  const sessao = await exigirRole(Role.COORDENACAO);

  return (
    <AppShell usuarioId={sessao.user.id} role={sessao.user.role} nome={sessao.user.nome}>
      {children}
    </AppShell>
  );
}
