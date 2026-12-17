import { Role } from "@prisma/client";

import { exigirRole } from "@/lib/auth/session";
import { situacaoDaConta } from "@/modules/primeiros-passos/consultas";

import { PrimeirosPassosAdmin } from "./tela";

export const dynamic = "force-dynamic";
export const metadata = { title: "Primeiros passos" };

export default async function PrimeirosPassosAdminPage() {
  const sessao = await exigirRole(Role.ADMIN_GERAL);
  const conta = await situacaoDaConta(sessao.user.id);
  return <PrimeirosPassosAdmin modo="rever" nome={sessao.user.nome.split(" ")[0]!} aberto={!conta?.primeirosPassosEm} />;
}
