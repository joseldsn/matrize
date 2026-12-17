// A chave guardada é o tipo do limite mais um HMAC do email, do IP ou da conta, para nada ficar em
// claro. A contagem acontece antes da tentativa e de forma atômica, para que pedidos simultâneos não
// passem juntos do limite. Uma recusa não soma (o contador para em máximo + 1), e assim o login
// certo, que devolve a tentativa, tira o IP do bloqueio.
import { createHmac } from "node:crypto";

import { headers } from "next/headers";

import { db } from "./db";
import {
  decidirLimite,
  ipDoPedido,
  LIMITES,
  maximoDe,
  textoDoLimite,
  type Decisao,
  type TipoLimite,
} from "./limite-tentativas";

const UM_DIA = 86_400_000;

function chave(tipo: TipoLimite, valor: string): string {
  const segredo = process.env.AUTH_SECRET;
  if (!segredo) throw new Error("AUTH_SECRET não definido.");
  return `${tipo}:${createHmac("sha256", segredo).update(valor).digest("base64url")}`;
}

export async function ipDaAction(): Promise<string> {
  return ipDoPedido(await headers());
}

export async function consumir(
  tipo: TipoLimite,
  valor: string,
  agora = new Date(),
): Promise<Decisao> {
  const vencida = new Date(agora.getTime() - LIMITES[tipo].minutos * 60_000);
  const maximo = maximoDe(tipo);
  const [linha] = await db.$queryRaw<{ inicio: Date; tentativas: number }[]>`
    INSERT INTO "LimiteTentativa" ("chave", "inicio", "tentativas")
    VALUES (${chave(tipo, valor)}, ${agora}, 1)
    ON CONFLICT ("chave") DO UPDATE SET
      "inicio" = CASE WHEN "LimiteTentativa"."inicio" <= ${vencida} THEN EXCLUDED."inicio"
        ELSE "LimiteTentativa"."inicio" END,
      "tentativas" = CASE WHEN "LimiteTentativa"."inicio" <= ${vencida} THEN 1
        ELSE LEAST("LimiteTentativa"."tentativas" + 1, ${maximo + 1}::int) END
    RETURNING "inicio", "tentativas"`;
  if (Math.random() < 0.02) {
    await db.limiteTentativa.deleteMany({
      where: { inicio: { lt: new Date(agora.getTime() - UM_DIA) } },
    });
  }
  return decidirLimite(
    tipo,
    { inicio: linha.inicio, tentativas: linha.tentativas - 1 },
    agora,
    maximo,
  );
}

export async function passouDoLimite(tipo: TipoLimite, valor: string): Promise<string | null> {
  const d = await consumir(tipo, valor);
  return d.pode ? null : textoDoLimite(d.esperaMin);
}

export async function devolver(tipo: TipoLimite, valor: string): Promise<void> {
  await db.limiteTentativa.updateMany({
    where: { chave: chave(tipo, valor), tentativas: { gt: 0 } },
    data: { tentativas: { decrement: 1 } },
  });
}

export async function zerar(tipo: TipoLimite, valor: string): Promise<void> {
  await db.limiteTentativa.deleteMany({ where: { chave: chave(tipo, valor) } });
}
