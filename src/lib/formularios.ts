import type { ZodError } from "zod";

export type ErrosCampos<C extends string> = Partial<Record<C, string>>;

export function errosPorCampo<C extends string>(erro: ZodError): ErrosCampos<C> {
  const saida: Record<string, string> = {};
  for (const problema of erro.errors) {
    const campo = problema.path[0];
    if (typeof campo === "string" && !(campo in saida)) saida[campo] = problema.message;
  }
  return saida as ErrosCampos<C>;
}

export function temErros(erros: Partial<Record<string, string>>): boolean {
  return Object.values(erros).some(Boolean);
}

export function valoresDoFormulario<C extends string>(dados: FormData, campos: readonly C[]): Record<C, string> {
  const saida = {} as Record<C, string>;
  for (const campo of campos) {
    const valor = dados.get(campo);
    saida[campo] = typeof valor === "string" ? valor : "";
  }
  return saida;
}
