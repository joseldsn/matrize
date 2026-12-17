import { Role } from "@prisma/client";
import { redirect } from "next/navigation";

import { exigirRole } from "@/lib/auth/session";
import { cursosDaConta } from "@/modules/coordenacao/consultas";
import { situacaoDaConta } from "@/modules/primeiros-passos/consultas";

import { PrimeirosPassosCoordenacao } from "./tela";

export const dynamic = "force-dynamic";
export const metadata = { title: "Primeiros passos" };

export default async function PrimeirosPassosCoordenacaoPage() {
  const sessao = await exigirRole(Role.COORDENACAO);
  const [conta, cursos] = await Promise.all([situacaoDaConta(sessao.user.id), cursosDaConta(sessao.user.id)]);
  if (cursos.length === 0) redirect("/coordenacao");
  return <PrimeirosPassosCoordenacao modo="rever" usuarioId={sessao.user.id} nome={sessao.user.nome} email={conta?.email ?? ""} />;
}
