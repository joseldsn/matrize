export type Genero = "m" | "f";

export function listaPorExtenso(itens: string[]): string {
  if (itens.length <= 1) return itens[0] ?? "";
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}

export function plural(n: number, um: string, varios: string): string {
  return `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
}

export function resumoAtivos(ativos: number, inativos: number, genero: Genero): string {
  const a = genero === "f" ? "a" : "o";
  const partes = [
    ativos > 0 ? plural(ativos, `ativ${a}`, `ativ${a}s`) : null,
    inativos > 0 ? plural(inativos, `inativ${a}`, `inativ${a}s`) : null,
  ].filter(Boolean);
  if (partes.length) return partes.join(" · ");
  return genero === "f" ? "Nenhuma cadastrada" : "Nenhum cadastrado";
}

export function comPontos(partes: Array<string | null | undefined | false>): string {
  return partes.filter(Boolean).join(" · ");
}
