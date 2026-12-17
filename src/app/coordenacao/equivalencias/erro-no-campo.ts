import { ErroDominio, RecursoDuplicado, RegraDeNegocio } from "@/lib/erros";
import type { ErrosCampos } from "@/lib/formularios";

export function erroNoCampo<C extends string>(
  e: unknown,
  campos: readonly C[],
  padrao?: C,
): { erros?: ErrosCampos<C>; erro?: string } {
  if (e instanceof RecursoDuplicado || e instanceof RegraDeNegocio) {
    const campo = e.campo && (campos as readonly string[]).includes(e.campo) ? (e.campo as C) : padrao;
    if (campo) return { erros: { [campo]: e.message } as ErrosCampos<C> };
  }
  if (e instanceof ErroDominio) return { erro: e.message };
  throw e;
}

export function erroDaAcao(e: unknown): { erro: string } {
  if (e instanceof ErroDominio) return { erro: e.message };
  throw e;
}
