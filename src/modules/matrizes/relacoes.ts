import { calcularCaminhosCriticos } from "@/lib/grafo-caminho-critico";
import { ALTURA_NO, LARGURA_NO, VAO_X, VAO_Y } from "@/lib/grafo-rotas";

import type { DisciplinaMatriz, FiltroRelacao, RelacaoMatriz } from "./visao";

export { ALTURA_NO, LARGURA_NO };

const valeNoFiltro = (r: RelacaoMatriz, filtro: FiltroRelacao) => filtro === "todas" || r.tipo === "OBRIGATORIO";

export function relacoesEntreObrigatorias(
  disciplinas: readonly DisciplinaMatriz[],
  relacoes: readonly RelacaoMatriz[],
  filtro: FiltroRelacao,
): RelacaoMatriz[] {
  const obrigatorias = new Set(disciplinas.filter((d) => !d.optativa).map((d) => d.id));
  return relacoes.filter((r) => obrigatorias.has(r.origemId) && obrigatorias.has(r.destinoId) && valeNoFiltro(r, filtro));
}

export interface Cadeia {
  ids: string[];
  horas: number;
}

export function cadeiasCriticas(
  disciplinas: readonly DisciplinaMatriz[],
  relacoes: readonly RelacaoMatriz[],
  filtro: FiltroRelacao,
): Cadeia[] {
  const obrigatorias = disciplinas.filter((d) => !d.optativa);
  const arestas = relacoesEntreObrigatorias(disciplinas, relacoes, filtro).map((r) => ({ origem: r.origemId, destino: r.destinoId }));
  const pesos = new Map(obrigatorias.map((d) => [d.id, d.cargaHoraria]));
  return calcularCaminhosCriticos(
    obrigatorias.map((d) => d.id),
    arestas,
    pesos,
    3,
  ).caminhos.map((c) => ({ ids: [...c.nosOrdenados], horas: c.cargaTotal }));
}

export function vizinhancaTransitiva(
  id: string,
  relacoes: readonly Pick<RelacaoMatriz, "origemId" | "destinoId">[],
): { antes: Set<string>; depois: Set<string> } {
  const percorrer = (de: "origemId" | "destinoId", para: "origemId" | "destinoId") => {
    const vistas = new Set<string>();
    const fila = [id];
    while (fila.length) {
      const atual = fila.pop()!;
      for (const r of relacoes) {
        if (r[de] !== atual || r[para] === id || vistas.has(r[para])) continue;
        vistas.add(r[para]);
        fila.push(r[para]);
      }
    }
    return vistas;
  };
  return { antes: percorrer("destinoId", "origemId"), depois: percorrer("origemId", "destinoId") };
}

export function focoComRelacao<T extends DisciplinaMatriz>(
  disciplinas: readonly T[],
  relacoes: readonly RelacaoMatriz[],
  preferida?: (disciplinas: T[]) => T | undefined,
): T | undefined {
  const ligadas = new Set(relacoes.flatMap((r) => [r.origemId, r.destinoId]));
  const comRelacao = disciplinas.filter((d) => ligadas.has(d.id));
  return preferida?.(comRelacao) ?? preferida?.([...disciplinas]) ?? comRelacao.find((d) => !d.optativa) ?? disciplinas[0];
}

const MARGEM_X = VAO_X / 2;
const TOPO = 40;

export interface NoPosicionado {
  id: string;
  x: number;
  y: number;
}

export interface LayoutGrafo {
  nos: NoPosicionado[];
  colunas: Array<{ rotulo: string; x: number }>;
  largura: number;
  altura: number;
}

export function posicionarGrafo(
  disciplinas: readonly DisciplinaMatriz[],
  relacoes: readonly RelacaoMatriz[],
  opcoes: { filtro: FiltroRelacao; soComRelacao: boolean },
): LayoutGrafo {
  const arestas = relacoesEntreObrigatorias(disciplinas, relacoes, opcoes.filtro);
  const comRelacao = new Set(arestas.flatMap((r) => [r.origemId, r.destinoId]));
  const visiveis = disciplinas.filter((d) => !d.optativa && (!opcoes.soComRelacao || comRelacao.has(d.id)));
  const periodos = [...new Set(visiveis.map((d) => d.periodo))].sort((a, b) => a - b);
  const pais = new Map<string, string[]>();
  for (const r of arestas) pais.set(r.destinoId, [...(pais.get(r.destinoId) ?? []), r.origemId]);

  const linhaDe = new Map<string, number>();
  const nos: NoPosicionado[] = [];
  const colunas = periodos.map((p, i) => {
    const x = MARGEM_X + i * (LARGURA_NO + VAO_X);
    const doPeriodo = visiveis
      .filter((d) => d.periodo === p)
      .map((d, j) => {
        const linhas = (pais.get(d.id) ?? []).flatMap((id) => linhaDe.get(id) ?? []);
        const alvo = linhas.length ? Math.round(linhas.reduce((s, l) => s + l, 0) / linhas.length) : j;
        return { d, ancorada: linhas.length > 0, alvo };
      })
      .sort((a, b) => Number(b.ancorada) - Number(a.ancorada) || a.alvo - b.alvo || a.d.codigo.localeCompare(b.d.codigo));
    const ocupadas = new Set<number>();
    for (const { d, alvo } of doPeriodo) {
      const linha = linhaLivre(alvo, ocupadas);
      ocupadas.add(linha);
      linhaDe.set(d.id, linha);
      nos.push({ id: d.id, x, y: TOPO + linha * (ALTURA_NO + VAO_Y) });
    }
    return { rotulo: p > 0 ? `${p}º período` : "Sem período", x };
  });
  const linhas = Math.max(0, ...linhaDe.values()) + 1;
  return {
    nos,
    colunas,
    largura: Math.max(periodos.length, 1) * (LARGURA_NO + VAO_X),
    altura: TOPO + linhas * (ALTURA_NO + VAO_Y),
  };
}

function linhaLivre(alvo: number, ocupadas: ReadonlySet<number>): number {
  for (let d = 0; ; d++) {
    if (!ocupadas.has(alvo + d)) return alvo + d;
    if (d > 0 && alvo - d >= 0 && !ocupadas.has(alvo - d)) return alvo - d;
  }
}
