import type { StatusHistorico } from "@prisma/client";

import { listaPorExtenso } from "@/lib/contagem";

export type ProgressoDisciplina = "APROVADA" | "REPROVADA" | "CURSANDO" | "LIBERADA" | "BLOQUEADA" | "PENDENTE";

export function derivarProgresso(
  d: { id: string; registro: { status: StatusHistorico } | null },
  liberadas: ReadonlySet<string>,
  bloqueadas: ReadonlyMap<string, string[]>,
): ProgressoDisciplina {
  const status = d.registro?.status;
  if (status === "APROVADA" || status === "REPROVADA" || status === "CURSANDO") return status;
  if (liberadas.has(d.id)) return "LIBERADA";
  if (bloqueadas.has(d.id)) return "BLOQUEADA";
  return "PENDENTE";
}

export function marcaDoDocumento(
  situacao: string | null | undefined,
): "equivalencia" | "sem-aproveitamento" | null {
  const s = (situacao ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
  if (/^(s\/ ?aproveitamento|sem aproveitamento)/.test(s)) return "sem-aproveitamento";
  if (/^equivalencia/.test(s)) return "equivalencia";
  return null;
}

export function motivoDoBloqueio(
  faltando: readonly string[],
  codigoPorId: ReadonlyMap<string, string>,
): string | null {
  const codigos = faltando.map((id) => codigoPorId.get(id)).filter((c): c is string => Boolean(c));
  if (codigos.length === 0) return null;
  return `Falta ${listaPorExtenso(codigos)}`;
}
