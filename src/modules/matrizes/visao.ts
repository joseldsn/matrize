import { listaPorExtenso, plural } from "@/lib/contagem";
import type { CorDs } from "@/lib/cor-disciplina";
import type { TipoAresta } from "@/lib/grafo";

export interface DisciplinaMatriz {
  id: string;
  codigo: string;
  nome: string;
  periodo: number;
  cargaHoraria: number;
  chTeorica: number | null;
  chPratica: number | null;
  optativa: boolean;
  cor: CorDs;
  chVencidaMinima?: number | null;
  periodosVencidosMinimo?: number | null;
}

export interface RelacaoMatriz {
  origemId: string;
  destinoId: string;
  tipo: TipoAresta;
}

export interface GrupoPeriodo<T> {
  chave: string;
  rotulo: string;
  curto: string;
  numero: number | null;
  disciplinas: T[];
  horas: number;
}

export function agruparPorPeriodo<T extends DisciplinaMatriz>(
  disciplinas: readonly T[],
  opcoes: { ate?: number } = {},
): GrupoPeriodo<T>[] {
  const porPeriodo = new Map<number, T[]>();
  for (let n = 1; n <= (opcoes.ate ?? 0); n++) porPeriodo.set(n, []);
  const optativas: T[] = [];
  for (const d of disciplinas) {
    if (d.optativa) {
      optativas.push(d);
      continue;
    }
    const lista = porPeriodo.get(d.periodo) ?? [];
    lista.push(d);
    porPeriodo.set(d.periodo, lista);
  }
  const grupos: GrupoPeriodo<T>[] = [...porPeriodo.entries()]
    .sort(([a], [b]) => a - b)
    .map(([n, lista]) => ({
      chave: `periodo-${n}`,
      rotulo: n > 0 ? `${n}º período` : "Sem período",
      curto: n > 0 ? `${n}º` : "Sem",
      numero: n,
      disciplinas: lista,
      horas: lista.reduce((s, d) => s + d.cargaHoraria, 0),
    }));
  if (optativas.length) {
    grupos.push({
      chave: "optativas",
      rotulo: "Optativas",
      curto: "Optativas",
      numero: null,
      disciplinas: optativas,
      horas: optativas.reduce((s, d) => s + d.cargaHoraria, 0),
    });
  }
  return grupos;
}

export type FiltroRelacao = "todas" | "obrigatorias";

export interface Vizinho<T> {
  disciplina: T;
  tipo: TipoAresta;
}

export function relacoesDaDisciplina<T extends DisciplinaMatriz>(
  id: string,
  disciplinas: readonly T[],
  relacoes: readonly RelacaoMatriz[],
  filtro: FiltroRelacao = "todas",
): { antes: Vizinho<T>[]; depois: Vizinho<T>[] } {
  const porId = new Map(disciplinas.map((d) => [d.id, d]));
  const ordem = new Map(disciplinas.map((d, i) => [d.id, i]));
  const vale = (r: RelacaoMatriz) => filtro === "todas" || r.tipo === "OBRIGATORIO";
  const montar = (lista: Array<{ outro: string; tipo: TipoAresta }>) =>
    lista
      .map(({ outro, tipo }) => {
        const disciplina = porId.get(outro);
        return disciplina ? { disciplina, tipo } : null;
      })
      .filter((x): x is Vizinho<T> => x !== null)
      .sort((a, b) => (ordem.get(a.disciplina.id) ?? 0) - (ordem.get(b.disciplina.id) ?? 0));
  return {
    antes: montar(relacoes.filter((r) => r.destinoId === id && vale(r)).map((r) => ({ outro: r.origemId, tipo: r.tipo }))),
    depois: montar(relacoes.filter((r) => r.origemId === id && vale(r)).map((r) => ({ outro: r.destinoId, tipo: r.tipo }))),
  };
}

export const rotuloPeriodo = (d: { periodo: number; optativa: boolean }) =>
  d.optativa ? "Optativa" : d.periodo > 0 ? `${d.periodo}º período` : "Sem período";

export interface CamposCargaExigida {
  chExigida: number | null;
  chOptativas: number | null;
  chComplementares: number | null;
}

export interface CargaExigida {
  total: number;
  obrigatorias: number;
  optativas: number | null;
  /** O MATRIZE não registra atividades complementares, então elas entram no total e nunca no cumprido. */
  complementares: number | null;
  foraDaGrade: number;
}

/**
 * Sem o total na matriz, vale a soma das partes. A soma das optativas da grade nunca entra, porque é o
 * catálogo inteiro e o curso pede só o mínimo.
 */
export function cargaExigida(campos: CamposCargaExigida, horasObrigatorias: number): CargaExigida {
  const partes = horasObrigatorias + (campos.chOptativas ?? 0) + (campos.chComplementares ?? 0);
  const total = campos.chExigida ?? partes;
  return {
    total,
    obrigatorias: horasObrigatorias,
    optativas: campos.chOptativas,
    complementares: campos.chComplementares,
    foraDaGrade: Math.max(total - partes, 0),
  };
}

export function contagemPorTipo(obrigatorias: number, optativas: number): string {
  const partes = [
    obrigatorias || !optativas ? plural(obrigatorias, "obrigatória", "obrigatórias") : null,
    optativas ? plural(optativas, "optativa", "optativas") : null,
  ].filter((p): p is string => p !== null);
  return listaPorExtenso(partes);
}
