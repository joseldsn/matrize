// O servidor recalcula o fim do caminho porque o botão da tela pode estar desatualizado, depois de
// voltar no navegador ou numa segunda aba.
import { auditar } from "@/lib/auditoria";
import { db } from "@/lib/db";
import { RegraDeNegocio } from "@/lib/erros";

import { fechoDoCaminho, type Passo } from "./caminho";

export async function encerrarPrimeirosPassos(
  usuarioId: string,
  passos: readonly Passo[],
  opcoes: { pular?: boolean } = {},
): Promise<"concluir" | "pular"> {
  const fecho = fechoDoCaminho(passos, opcoes);
  if (fecho === "obrigatorio") {
    const falta = passos.find((p) => p.obrigatorio && p.estado !== "feito");
    throw new RegraDeNegocio(`Falta o passo ${falta?.numero ?? 1}: ${falta?.titulo ?? "obrigatório"}.`);
  }
  const { count } = await db.usuario.updateMany({
    where: { id: usuarioId, primeirosPassosEm: null },
    data: { primeirosPassosEm: new Date() },
  });
  if (count === 1) {
    await auditar({
      usuarioId,
      acao: fecho === "concluir" ? "primeiros_passos.concluir" : "primeiros_passos.pular",
      entidade: "Usuario",
      entidadeId: usuarioId,
      depois: { feitos: passos.filter((p) => p.estado === "feito").length, total: passos.length },
    });
  }
  return fecho;
}
