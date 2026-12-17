import { Role } from "@prisma/client";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/shell/app-shell";
import { exigirRole } from "@/lib/auth/session";
import { caminhoPedido } from "@/lib/caminho-pedido";
import { alunoNosPassosObrigatorios } from "@/modules/aluno/consultas";

export default async function AlunoLayout({ children }: { children: React.ReactNode }) {
  const sessao = await exigirRole(Role.ALUNO);
  const preso = await alunoNosPassosObrigatorios(sessao.user.id);
  if (preso) {
    const caminho = await caminhoPedido();
    if (caminho && caminho !== "/aluno") redirect("/aluno");
  }

  return (
    <AppShell usuarioId={sessao.user.id} role={sessao.user.role} nome={sessao.user.nome} semNavegacao={preso}>
      {children}
    </AppShell>
  );
}
