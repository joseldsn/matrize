import { z } from "zod";

import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";

export const CAMPOS_ENTRAR = ["email", "senha"] as const;
export type CampoEntrar = (typeof CAMPOS_ENTRAR)[number];

export const entrarSchema = z.object({
  email: z.string().trim().toLowerCase().email({ message: "Informe um email válido." }).max(255),
  senha: z.string().min(1, { message: "Informe sua senha." }).max(255),
});

export function validarEntrada(valores: Record<CampoEntrar, string>): ErrosCampos<CampoEntrar> {
  const r = entrarSchema.safeParse(valores);
  return r.success ? {} : errosPorCampo<CampoEntrar>(r.error);
}

/**
 * Usa o destino pedido em `redirecionar` só quando ele é um caminho deste site, e senão usa o padrão.
 * "//x" e "/\x" ficam de fora porque o navegador os lê como outro endereço.
 */
export function destinoSeguro(solicitado: string | null | undefined, padrao: string): string {
  if (!solicitado || !solicitado.startsWith("/")) return padrao;
  if (solicitado.startsWith("//") || solicitado.startsWith("/\\")) return padrao;
  // Quebra de linha e caractere de controle não podem chegar ao cabeçalho Location.
  for (let i = 0; i < solicitado.length; i++) {
    const codigo = solicitado.charCodeAt(i);
    if (codigo < 32 || codigo === 127) return padrao;
  }
  return solicitado;
}
