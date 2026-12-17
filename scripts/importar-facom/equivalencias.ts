import type { StatusValidacaoDado, TipoEquivalencia } from "@prisma/client";

export const ACOES_DA_COORDENACAO = [
  "equivalencia.atualizar",
  "equivalencia.aprovar",
  "equivalencia.rejeitar",
  "equivalencia.reabrir",
  "equivalencia.inativar",
  "equivalencia.reativar",
] as const;

export interface ItemDaEquivalencia {
  disciplinaId: string | null;
  lado: "ORIGEM" | "EQUIVALENTE";
}

export interface ConteudoDaEquivalencia {
  tipo: TipoEquivalencia;
  cargaHoraria: number | null;
  observacoes: string | null;
  statusValidacao: StatusValidacaoDado | null;
  fonteUrl: string | null;
  itens: readonly ItemDaEquivalencia[];
}

export type DestinoDaEquivalencia = "inalterada" | "atualizar" | "preservada";

const chaveDoItem = (i: ItemDaEquivalencia) => `${i.lado}:${i.disciplinaId}`;

function mesmoConteudo(a: ConteudoDaEquivalencia, b: ConteudoDaEquivalencia): boolean {
  const deA = new Set(a.itens.map(chaveDoItem));
  const deB = new Set(b.itens.map(chaveDoItem));
  return (
    deA.size === deB.size &&
    [...deB].every((c) => deA.has(c)) &&
    a.tipo === b.tipo &&
    a.cargaHoraria === b.cargaHoraria &&
    a.observacoes === b.observacoes &&
    a.statusValidacao === b.statusValidacao &&
    a.fonteUrl === b.fonteUrl
  );
}

export function destinoDaEquivalencia(
  noBanco: ConteudoDaEquivalencia & { ativa: boolean },
  doDataset: ConteudoDaEquivalencia,
  decididaPelaCoordenacao: boolean,
): DestinoDaEquivalencia {
  if (mesmoConteudo(noBanco, doDataset)) return "inalterada";
  return noBanco.ativa && !decididaPelaCoordenacao ? "atualizar" : "preservada";
}
