export const GRAUS = ["Bacharelado", "Licenciatura", "Tecnólogo"] as const;
export const TURNOS = ["Integral", "Matutino", "Vespertino", "Noturno"] as const;

export function opcoesComExistentes(comuns: readonly string[], existentes: Array<string | null | undefined>): string[] {
  const vistos = new Set(comuns.map((c) => c.toLocaleLowerCase("pt-BR")));
  const extras = new Map<string, string>();
  for (const valor of existentes) {
    const v = valor?.trim();
    if (!v) continue;
    const chave = v.toLocaleLowerCase("pt-BR");
    if (vistos.has(chave) || extras.has(chave)) continue;
    extras.set(chave, v);
  }
  return [...comuns, ...[...extras.values()].sort((a, b) => a.localeCompare(b, "pt-BR"))];
}
