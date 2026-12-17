import { plural } from "@/lib/contagem";

import type { DisciplinaDaLista } from "./horarios";

export interface CartaoSoDeEquivalentes<E> {
  chave: string;
  disciplinaId: string;
  codigo: string;
  periodo: number;
  itens: never[];
  semTurmaPropria: DisciplinaDaLista;
  turmasFiltradas: boolean;
  equivalentes: E[];
  periodoNome: null;
}

export function cartoesSoDeEquivalentes<E>(
  porOrigem: ReadonlyMap<string, E[]>,
  {
    comCartao,
    daMatriz,
    comTurmaNaOferta,
  }: {
    comCartao: ReadonlySet<string>;
    daMatriz: ReadonlyMap<string, DisciplinaDaLista>;
    comTurmaNaOferta: ReadonlySet<string>;
  },
): CartaoSoDeEquivalentes<E>[] {
  return [...porOrigem].flatMap<CartaoSoDeEquivalentes<E>>(([id, equivalentes]) => {
    const d = comCartao.has(id) ? undefined : daMatriz.get(id);
    return d
      ? [
          {
            chave: `equivalentes-${id}`,
            disciplinaId: id,
            codigo: d.codigo,
            periodo: d.periodo,
            itens: [],
            semTurmaPropria: d,
            turmasFiltradas: comTurmaNaOferta.has(id),
            equivalentes,
            periodoNome: null,
          },
        ]
      : [];
  });
}

export interface ListasDoFiltro<T> {
  base: readonly T[];
  possiveis: readonly T[];
  livres: readonly T[];
}

export function contagemDosChips(
  turmas: ListasDoFiltro<unknown>,
  equivalentes: ListasDoFiltro<{ origem: { id: string } }>,
  semOferta: readonly { id: string }[],
): { posso: number; todas: number; semConflito: number } {
  const comEquivalente = new Set(equivalentes.base.map((e) => e.origem.id));
  return {
    posso: turmas.possiveis.length + equivalentes.possiveis.length,
    todas: turmas.base.length + equivalentes.base.length + semOferta.filter((d) => !comEquivalente.has(d.id)).length,
    semConflito: turmas.livres.length + equivalentes.livres.length,
  };
}

interface CartaoComTurmas {
  itens: readonly unknown[];
  equivalentes?: readonly unknown[];
}

export const turmasDoGrupo = (g: { itens: readonly CartaoComTurmas[] }) =>
  g.itens.reduce((n, d) => n + d.itens.length + (d.equivalentes?.length ?? 0), 0);

export function contagemDoGrupo(g: { itens: readonly CartaoComTurmas[] }): string {
  const turmas = turmasDoGrupo(g);
  const disciplinas = plural(g.itens.length, "disciplina", "disciplinas");
  return turmas ? `${disciplinas}, ${plural(turmas, "turma", "turmas")}` : `${disciplinas}, sem turma`;
}
