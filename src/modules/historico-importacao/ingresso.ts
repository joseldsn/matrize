export interface IngressoPerfil {
  ano: number | null;
  semestre: number | null;
}

const anoValido = (ano: number | null | undefined): ano is number => typeof ano === "number" && ano >= 1990 && ano <= 2100;
const semestreValido = (s: number | null | undefined): s is 1 | 2 => s === 1 || s === 2;

export function resolverIngresso(antes: IngressoPerfil, lido: { ano?: number | null; semestre?: number | null } | null): IngressoPerfil {
  if (!lido || !anoValido(lido.ano)) return antes;
  if (semestreValido(lido.semestre)) return { ano: lido.ano, semestre: lido.semestre };
  return { ano: lido.ano, semestre: lido.ano === antes.ano ? antes.semestre : null };
}
