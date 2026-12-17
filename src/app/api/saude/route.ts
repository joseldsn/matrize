import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const PRAZO_MS = 3000;

export async function GET() {
  let banco: "ok" | "falhou" = "falhou";
  let prazo: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      db.$queryRaw`SELECT 1`,
      new Promise((_, recusar) => {
        prazo = setTimeout(() => recusar(new Error("prazo")), PRAZO_MS);
      }),
    ]);
    banco = "ok";
  } catch {
    // A resposta não traz detalhes, porque quem consulta só precisa saber que o banco não respondeu.
  } finally {
    clearTimeout(prazo);
  }
  return Response.json(
    { status: banco === "ok" ? "ok" : "indisponivel", banco },
    { status: banco === "ok" ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
