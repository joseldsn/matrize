import { headers } from "next/headers";

export const CABECALHO_CAMINHO = "x-matrize-caminho";

export async function caminhoPedido(): Promise<string | null> {
  return (await headers()).get(CABECALHO_CAMINHO);
}
