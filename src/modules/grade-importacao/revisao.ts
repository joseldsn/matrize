import type { StatusMatriz } from "@prisma/client";

export const QTDE_PERIODOS_PADRAO = 8;
export const PERIODO_MAX = 20;

export function periodosDaImportacao(itens: ReadonlyArray<{ periodoRecomendado: number | null }>): number {
  const periodos = itens
    .map((i) => i.periodoRecomendado)
    .filter((p): p is number => p !== null && p > 0);
  return Math.min(PERIODO_MAX, Math.max(QTDE_PERIODOS_PADRAO, ...periodos));
}

export type ModoImportacao = "criar" | "completar" | "copia";

export function modoDaImportacao(existente: { status: StatusMatriz } | null): ModoImportacao {
  if (!existente) return "criar";
  return existente.status === "RASCUNHO" ? "completar" : "copia";
}

export function rotuloAplicar(modo: ModoImportacao, n: number): string {
  const base =
    modo === "completar"
      ? "Completar o rascunho"
      : modo === "copia"
        ? "Criar cópia e importar"
        : "Criar matriz e importar";
  if (n <= 0) return base;
  return modo === "completar" ? `${base} com ${n}` : `${base} ${n}`;
}

export function nomeSugerido(
  sigla: string | null | undefined,
  rotulo: string | number | null,
  nomesDoCurso: readonly string[] = [],
): string {
  for (const nome of nomesDoCurso) {
    const m = nome.match(/^(.*\S)\s+\d{4}(?:-\d)?$/);
    if (m && !/[—–]/.test(m[1]!)) return `${m[1]} ${rotulo ?? ""}`.trim();
  }
  return `${sigla ?? ""} ${rotulo ?? ""}`.trim();
}

export interface LinhaRevisaoGrade {
  chave: string;
  codigo: string;
  nome: string;
  cargaHoraria: number;
  chTeorica: number | null;
  chPratica: number | null;
  periodo: number | null;
  preRequisitos?: readonly string[];
  requisitoTexto?: string | null;
  aviso: boolean;
  jaExiste: boolean;
  incluir: boolean;
}

export type SituacaoRevisao = "ja-existe" | "fora" | "aviso" | "nova";

export function situacaoDaLinha(l: LinhaRevisaoGrade): SituacaoRevisao {
  if (l.jaExiste) return "ja-existe";
  if (!l.incluir) return "fora";
  return l.aviso ? "aviso" : "nova";
}

export const entraNaImportacao = (l: LinhaRevisaoGrade) => !l.jaExiste && l.incluir;

export function marcarExistentes<T extends LinhaRevisaoGrade>(linhas: readonly T[], codigos: readonly string[]): T[] {
  const existentes = new Set(codigos.map((c) => c.toUpperCase()));
  return linhas.map((l) => ({ ...l, jaExiste: existentes.has(l.codigo.toUpperCase()) }));
}

export type FiltroRevisao = "todas" | "aviso" | "novas";

export function passaNoFiltro(l: LinhaRevisaoGrade, filtro: FiltroRevisao): boolean {
  if (filtro === "aviso") return !l.jaExiste && l.aviso;
  if (filtro === "novas") return !l.jaExiste;
  return true;
}

export function contarFiltros(linhas: readonly LinhaRevisaoGrade[]): Record<FiltroRevisao, number> {
  return {
    todas: linhas.length,
    aviso: linhas.filter((l) => passaNoFiltro(l, "aviso")).length,
    novas: linhas.filter((l) => passaNoFiltro(l, "novas")).length,
  };
}

export function resumoDaLeitura(linhas: ReadonlyArray<{ periodo: number | null }>) {
  const optativas = linhas.filter((l) => l.periodo === null).length;
  return { total: linhas.length, obrigatorias: linhas.length - optativas, optativas };
}

export interface GrupoRevisao<T> {
  chave: string;
  titulo: string;
  linhas: T[];
  quantidade: number;
  horas: number;
}

export function agruparRevisao<T extends LinhaRevisaoGrade>(
  linhas: readonly T[],
  filtro: FiltroRevisao = "todas",
): GrupoRevisao<T>[] {
  const porPeriodo = new Map<number | null, T[]>();
  for (const l of linhas) porPeriodo.set(l.periodo, [...(porPeriodo.get(l.periodo) ?? []), l]);
  const chaves = [...porPeriodo.keys()].sort((a, b) => (a === null ? 1 : b === null ? -1 : a - b));
  return chaves
    .map((p) => {
      const todas = porPeriodo.get(p)!;
      return {
        chave: p === null ? "optativas" : `periodo-${p}`,
        titulo: p === null ? "Optativas (sem período)" : `${p}º período`,
        linhas: todas.filter((l) => passaNoFiltro(l, filtro)),
        quantidade: todas.length,
        horas: todas.reduce((s, l) => s + l.cargaHoraria, 0),
      };
    })
    .filter((g) => g.linhas.length > 0);
}
