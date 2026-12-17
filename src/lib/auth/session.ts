import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";

import { auth } from "@/auth";

export async function obterSessao() {
  return auth();
}

export async function exigirSessao() {
  const sessao = await auth();
  if (!sessao?.user) {
    redirect("/login");
  }
  return sessao;
}

export async function exigirRole(roleEsperada: Role) {
  const sessao = await exigirSessao();
  if (sessao.user.role !== roleEsperada) {
    redirect("/403");
  }
  return sessao;
}

export async function exigirAlgumaRole(...rolesEsperadas: Role[]) {
  const sessao = await exigirSessao();
  if (!rolesEsperadas.includes(sessao.user.role)) {
    redirect("/403");
  }
  return sessao;
}
