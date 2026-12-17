// Primeira barreira de acesso: sem sessão leva para /login, e com outro perfil leva para /403. A
// garantia mesmo é a conferência que cada página e cada ação fazem no servidor, com exigirRole, em
// src/lib/auth/session.ts.

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { CABECALHO_CAMINHO } from "@/lib/caminho-pedido";

const PREFIXOS_PROTEGIDOS = [
  { path: "/admin", role: "ADMIN_GERAL" as const },
  { path: "/coordenacao", role: "COORDENACAO" as const },
  { path: "/aluno", role: "ALUNO" as const },
];

export default auth((req) => {
  const { pathname } = req.nextUrl;

  const regra = PREFIXOS_PROTEGIDOS.find(
    (r) => pathname === r.path || pathname.startsWith(`${r.path}/`),
  );

  if (!regra) {
    return NextResponse.next();
  }

  const sessao = req.auth;

  if (!sessao?.user) {
    const loginUrl = new URL("/login", req.nextUrl);
    loginUrl.searchParams.set("redirecionar", `${pathname}${req.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (sessao.user.role !== regra.role) {
    // Só a área vai no endereço, e a tela mostra "Sua conta (...) não pode abrir /admin".
    const negado = new URL("/403", req.nextUrl);
    negado.searchParams.set("de", regra.path);
    return NextResponse.redirect(negado);
  }

  const cabecalhos = new Headers(req.headers);
  cabecalhos.set(CABECALHO_CAMINHO, pathname);
  return NextResponse.next({ request: { headers: cabecalhos } });
});

export const config = {
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico).*)"],
  // Roda no Node, e não no Edge, porque o @/auth usa o bcrypt nativo e o jose, que o Edge Runtime não suporta.
  runtime: "nodejs",
};
