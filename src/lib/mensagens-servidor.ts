import { randomUUID } from "node:crypto";

import { cookies } from "next/headers";

import { COOKIE_MENSAGEM, lerValorMensagem, type CodigoMensagem } from "./mensagens";

export async function avisar(codigo: CodigoMensagem): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE_MENSAGEM, `${codigo}~${randomUUID().slice(0, 8)}`, {
    path: "/",
    maxAge: 60,
    sameSite: "lax",
    httpOnly: false,
  });
}

export async function lerMensagem() {
  const jar = await cookies();
  return lerValorMensagem(jar.get(COOKIE_MENSAGEM)?.value);
}
