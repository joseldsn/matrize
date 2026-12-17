import type { ChoqueOferta } from "@/components/ds/cartoes";

import type { ProgressoDisciplina } from "./matriz-derivacao";
import type { ResultadoPendentes } from "./pendentes";
import { conflitoComSemana, disciplinaCoberta, type HorarioTurma, type TurmaDaSemana } from "./semana";

export function possoCursar(progresso: ProgressoDisciplina | undefined): boolean {
  return progresso !== "APROVADA" && progresso !== "BLOQUEADA";
}

const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export function casaBusca(
  o: { codigo: string; nome: string; professor?: string | null },
  busca: string,
): boolean {
  const termo = normalizar(busca.trim());
  if (!termo) return true;
  return [o.codigo, o.nome, o.professor ?? ""].some((c) => normalizar(c).includes(termo));
}

export interface GrupoPorPeriodo<T> {
  chave: string;
  rotulo: string;
  curto: string;
  periodo: number | null;
  itens: T[];
}

export function agruparPorPeriodoRecomendado<T>(
  itens: readonly T[],
  periodoDe: (t: T) => number,
): GrupoPorPeriodo<T>[] {
  const mapa = new Map<number | null, T[]>();
  for (const t of itens) {
    const p = periodoDe(t);
    const k = p > 0 ? p : null;
    const lista = mapa.get(k);
    if (lista) lista.push(t);
    else mapa.set(k, [t]);
  }
  return [...mapa.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a - b))
    .map(([p, lista]) => ({
      chave: p === null ? "outras" : `periodo-${p}`,
      rotulo: p === null ? "Outras" : `${p}º período`,
      curto: p === null ? "Outras" : `${p}º`,
      periodo: p,
      itens: lista,
    }));
}

export const CHAVE_ANTERIORES = "anteriores";

export function anterioresNoTopo<T>(grupos: GrupoPorPeriodo<T>[], ehAnterior: (t: T) => boolean): GrupoPorPeriodo<T>[] {
  const anteriores = grupos.flatMap((g) => g.itens.filter(ehAnterior));
  if (!anteriores.length) return grupos;
  const resto = grupos.map((g) => ({ ...g, itens: g.itens.filter((t) => !ehAnterior(t)) })).filter((g) => g.itens.length > 0);
  return [{ chave: CHAVE_ANTERIORES, rotulo: "De períodos anteriores", curto: "Anteriores", periodo: null, itens: anteriores }, ...resto];
}

export function notaDasPendentes(r: ResultadoPendentes | null): { texto: string; acao: { rotulo: string; href: string } } | null {
  const perfil = { rotulo: "Ir ao Perfil", href: "/aluno/perfil" };
  if (!r) return null;
  if (r.estado === "sem-ingresso")
    return { texto: "Informe o semestre de ingresso para ver as disciplinas de períodos anteriores.", acao: perfil };
  if (r.periodoAtual !== null && r.periodoAtual < 1) {
    return { texto: "Esta oferta é anterior ao seu ingresso. Confira o semestre de ingresso.", acao: perfil };
  }
  if (r.estado === "sem-historico" && r.periodoAtual !== 1) {
    return {
      texto: "Registre o que você já cursou para ver as disciplinas de períodos anteriores.",
      acao: { rotulo: "Registrar", href: "/aluno/matriz/importar" },
    };
  }
  return null;
}

export function agruparPorDisciplina<T>(itens: readonly T[], chaveDe: (t: T) => string): Array<{ chave: string; itens: T[] }> {
  const mapa = new Map<string, T[]>();
  for (const t of itens) {
    const k = chaveDe(t);
    const lista = mapa.get(k);
    if (lista) lista.push(t);
    else mapa.set(k, [t]);
  }
  return [...mapa].map(([chave, lista]) => ({ chave, itens: lista }));
}

export function resumoDasTurmas(
  optativa: boolean,
  turmas: ReadonlyArray<{ turma: string; naSemana: boolean; conflito: boolean | null }>,
): string {
  const carater = optativa ? "Optativa" : "Obrigatória";
  const n = turmas.length;
  if (n < 2) return carater;
  if (turmas.some((t) => t.conflito === null)) return `${carater} · ${n} turmas`;
  const naSemana = turmas.find((t) => t.naSemana);
  const livres = turmas.filter((t) => !t.conflito).length;
  const como = naSemana
    ? `a ${naSemana.turma} na sua semana`
    : livres === n
      ? `as ${n} sem conflito`
      : livres === 0
        ? `as ${n} em conflito`
        : `${livres} sem conflito`;
  return `${carater} · ${n} turmas, ${como}`;
}

export function cabeNaSemana(
  oferta: { id: string; disciplinaId: string; horarios: readonly HorarioTurma[] },
  semana: readonly TurmaDaSemana[],
): boolean {
  return !semana.some((t) => t.ofertaId === oferta.id) && conflitoComSemana(oferta, semana) === null;
}

export const noLugarDaOrigem = <T extends { disciplinaId: string }>(t: T, lugarDe: Readonly<Record<string, string>>): T => ({
  ...t,
  disciplinaId: lugarDe[t.disciplinaId] ?? t.disciplinaId,
});

export type AcaoOferta =
  | { tipo: "adicionar" }
  | { tipo: "remover"; vinculoId: string }
  | { tipo: "trocar"; vinculoId: string; turmaAtual: string };

type TurmaNaSemana = Pick<TurmaDaSemana, "vinculoId" | "ofertaId" | "disciplinaId" | "codigo" | "turma" | "equivalente" | "valeComo">;

export function acaoDaOferta(
  oferta: { id: string; disciplinaId: string; codigo?: string },
  semana: readonly TurmaNaSemana[],
  periodoPublicado: boolean,
): AcaoOferta | null {
  if (!periodoPublicado) return null;
  const mesma = semana.find((t) => t.ofertaId === oferta.id);
  if (mesma) return { tipo: "remover", vinculoId: mesma.vinculoId };
  const outra = semana.find((t) => disciplinaCoberta(t) === oferta.disciplinaId);
  if (outra) {
    const comCodigo = outra.equivalente !== null || (oferta.codigo !== undefined && outra.codigo !== oferta.codigo);
    const turmaAtual = comCodigo ? `${outra.codigo}, turma ${outra.turma}` : `Turma ${outra.turma}`;
    return { tipo: "trocar", vinculoId: outra.vinculoId, turmaAtual };
  }
  return { tipo: "adicionar" };
}

export interface AlternativaTurma<O> {
  oferta: O;
  conflito: ChoqueOferta[] | null;
}

export function alternativasDeTurma<O extends { id: string; disciplinaId: string; horarios: readonly HorarioTurma[] }>(
  atual: Pick<TurmaDaSemana, "ofertaId" | "disciplinaId" | "equivalente" | "valeComo">,
  ofertas: readonly O[],
  semana: readonly TurmaDaSemana[],
): AlternativaTurma<O>[] {
  const resto = semana.filter((t) => t.ofertaId !== atual.ofertaId);
  const lugar = disciplinaCoberta(atual);
  return ofertas
    .filter((o) => o.disciplinaId === lugar && o.id !== atual.ofertaId)
    .map((o) => ({ oferta: o, conflito: conflitoComSemana(o, resto) }))
    .sort((a, b) => Number(Boolean(a.conflito)) - Number(Boolean(b.conflito)));
}
