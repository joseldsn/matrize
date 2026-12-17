import type { DiaSemana, Modalidade } from "@prisma/client";

import { normalizarBusca } from "@/lib/busca";
import type { ConflitoRecurso } from "@/lib/conflito-recurso";
import { listaPorExtenso, plural } from "@/lib/contagem";
import { DIA_SEMANA_CURTO, DIA_SEMANA_ROTULOS } from "@/lib/rotulos";

export interface HorarioOferta {
  diaSemana: DiaSemana;
  horaInicio: string;
  horaFim: string;
}

export interface OfertaVisao {
  id: string;
  turma: string;
  ativa: boolean;
  professor: string | null;
  sala: string | null;
  campus: string | null;
  modalidade: Modalidade | null;
  disciplina: { codigo: string; nome: string; periodoRecomendado: number; optativa: boolean };
  horarios: HorarioOferta[];
}

export type FiltroModalidade = "todas" | Modalidade;

export const FILTROS_MODALIDADE: FiltroModalidade[] = ["todas", "PRESENCIAL", "HIBRIDA", "REMOTA"];

export const ROTULO_MODALIDADE: Record<FiltroModalidade, string> = {
  todas: "Todas",
  PRESENCIAL: "Presencial",
  HIBRIDA: "Híbrida",
  REMOTA: "Remota",
};

export function lerFiltroModalidade(valor: string | null | undefined): FiltroModalidade {
  const v = (valor ?? "").toUpperCase();
  return FILTROS_MODALIDADE.includes(v as FiltroModalidade) ? (v as FiltroModalidade) : "todas";
}

export function filtrarOfertas<T extends OfertaVisao>(
  ofertas: readonly T[],
  f: { busca?: string; modalidade?: FiltroModalidade; inativas?: boolean },
): T[] {
  const termo = normalizarBusca(f.busca ?? "");
  return ofertas.filter((o) => {
    if (f.inativas === false && !o.ativa) return false;
    if (f.modalidade && f.modalidade !== "todas" && o.modalidade !== f.modalidade) return false;
    if (!termo) return true;
    return [o.disciplina.codigo, o.disciplina.nome, o.turma, o.professor ?? ""].some((c) => normalizarBusca(c).includes(termo));
  });
}

export interface GrupoOfertas<T> {
  chave: string;
  titulo: string;
  ofertas: T[];
}

export function agruparOfertas<T extends OfertaVisao>(ofertas: readonly T[]): GrupoOfertas<T>[] {
  const mapa = new Map<number | null, T[]>();
  for (const o of ofertas) {
    const p = o.disciplina.optativa || o.disciplina.periodoRecomendado <= 0 ? null : o.disciplina.periodoRecomendado;
    const lista = mapa.get(p);
    if (lista) lista.push(o);
    else mapa.set(p, [o]);
  }
  const ordem = (a: T, b: T) =>
    a.disciplina.codigo.localeCompare(b.disciplina.codigo, "pt-BR") || a.turma.localeCompare(b.turma, "pt-BR", { numeric: true });
  return [...mapa.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a - b))
    .map(([p, lista]) => ({
      chave: p === null ? "optativas" : `periodo-${p}`,
      titulo: p === null ? "Optativas" : `${p}º período`,
      ofertas: [...lista].sort(ordem),
    }));
}

const ORDEM_DIA: Record<DiaSemana, number> = { SEGUNDA: 0, TERCA: 1, QUARTA: 2, QUINTA: 3, SEXTA: 4, SABADO: 5 };

const ordenarHorarios = (hs: readonly HorarioOferta[]) =>
  [...hs].sort((a, b) => ORDEM_DIA[a.diaSemana] - ORDEM_DIA[b.diaSemana] || a.horaInicio.localeCompare(b.horaInicio));

export function linhasDeHorario(horarios: readonly HorarioOferta[]): string[] {
  const faixas = new Map<string, DiaSemana[]>();
  for (const h of ordenarHorarios(horarios)) {
    const faixa = `${h.horaInicio}–${h.horaFim}`;
    const dias = faixas.get(faixa);
    if (dias) {
      if (!dias.includes(h.diaSemana)) dias.push(h.diaSemana);
    } else faixas.set(faixa, [h.diaSemana]);
  }
  return [...faixas.entries()].map(([faixa, dias]) => `${dias.map((d) => DIA_SEMANA_CURTO[d]).join(", ")} ${faixa}`);
}

export function ocupacaoDaOferta(vagas: number | null, ocupadas: number | null): { texto: string; cheia: boolean } | null {
  if (vagas === null && ocupadas === null) return null;
  if (vagas === null) return { texto: plural(ocupadas!, "matriculado", "matriculados"), cheia: false };
  if (ocupadas === null) return { texto: plural(vagas, "vaga", "vagas"), cheia: false };
  const cheia = vagas > 0 && ocupadas >= vagas;
  return { texto: `${ocupadas}/${vagas}${cheia ? " (cheia)" : ""}`, cheia };
}

export function ocupacaoPorExtenso(vagas: number | null, ocupadas: number | null): string | null {
  const o = ocupacaoDaOferta(vagas, ocupadas);
  if (!o || vagas === null || ocupadas === null) return o?.texto ?? null;
  return `${ocupadas}/${vagas} matriculados${o.cheia ? " (cheia)" : ""}`;
}

export const DOCENTE_A_DEFINIR = "Docente a definir";

export function saldoDeVagas(vagas: number | null, ocupadas: number | null): { texto: string; cheia: boolean } | null {
  if (vagas === null || ocupadas === null || vagas <= 0) return null;
  const saldo = vagas - ocupadas;
  return saldo > 0 ? { texto: plural(saldo, "vaga", "vagas"), cheia: false } : { texto: "Cheia", cheia: true };
}

/**
 * As vagas só chegam ao aluno em período publicado e com a data do relatório, porque saldo sem data
 * engana e período arquivado já não tem matrícula.
 */
export function vagasParaOAluno(
  oferta: { vagas: number | null; vagasOcupadas: number | null },
  periodo: { status: string; vagasAtualizadasEm: Date | null },
): { vagas: number | null; vagasOcupadas: number | null } {
  return periodo.status === "PUBLICADO" && periodo.vagasAtualizadasEm
    ? { vagas: oferta.vagas, vagasOcupadas: oferta.vagasOcupadas }
    : { vagas: null, vagasOcupadas: null };
}

export type TipoConflito = ConflitoRecurso["tipo"];

export interface ConflitoDaOferta {
  chave: string;
  tipo: TipoConflito;
  outraId: string;
  janelas: ConflitoRecurso["intersecoes"];
}

export function conflitosDaOferta(ofertaId: string, conflitos: readonly ConflitoRecurso[]): ConflitoDaOferta[] {
  return conflitos
    .filter((c) => c.ofertaA.id === ofertaId || c.ofertaB.id === ofertaId)
    .map((c) => ({
      chave: c.chave,
      tipo: c.tipo,
      outraId: c.ofertaA.id === ofertaId ? c.ofertaB.id : c.ofertaA.id,
      janelas: c.intersecoes,
    }));
}

export function ofertasEmConflito(conflitos: readonly ConflitoRecurso[]): Set<string> {
  return new Set(conflitos.flatMap((c) => [c.ofertaA.id, c.ofertaB.id]));
}

const janelaCurta = (j: ConflitoRecurso["intersecoes"][number]) => `${DIA_SEMANA_CURTO[j.diaSemana]} ${j.inicio}–${j.fim}`;

export function marcaDeConflito(cs: readonly ConflitoDaOferta[], codigoDe: (ofertaId: string) => string): string | null {
  if (cs.length === 0) return null;
  if (cs.length > 1) return plural(cs.length, "conflito", "conflitos");
  const c = cs[0]!;
  const dia = c.janelas[0] ? ` na ${DIA_SEMANA_CURTO[c.janelas[0].diaSemana]}` : "";
  return `Conflito de ${c.tipo === "sala" ? "sala" : "professor"}${dia} com ${codigoDe(c.outraId)}`;
}

export function fraseDoConflito(
  c: ConflitoDaOferta,
  oferta: Pick<OfertaVisao, "sala" | "campus" | "professor">,
  outra: { codigo: string; turma: string },
): string {
  const quem = `${outra.codigo} Turma ${outra.turma}`;
  const quando = listaPorExtenso(c.janelas.map(janelaCurta));
  if (c.tipo === "sala") {
    const sala = oferta.campus ? `${oferta.sala} (${oferta.campus})` : oferta.sala;
    return `Conflita com ${quem} na sala ${sala}, ${quando}.`;
  }
  return `Conflita com ${quem}, mesmo professor (${oferta.professor}), ${quando}.`;
}

export function janelasPorExtenso(janelas: ConflitoRecurso["intersecoes"]): string {
  return listaPorExtenso(janelas.map((j) => `${DIA_SEMANA_ROTULOS[j.diaSemana]}, ${j.inicio}–${j.fim}`));
}

export function agruparConflitos(conflitos: readonly ConflitoRecurso[]): { salas: ConflitoRecurso[]; professores: ConflitoRecurso[] } {
  const ordem = (a: ConflitoRecurso, b: ConflitoRecurso) => a.recurso.localeCompare(b.recurso, "pt-BR");
  return {
    salas: conflitos.filter((c) => c.tipo === "sala").sort(ordem),
    professores: conflitos.filter((c) => c.tipo === "professor").sort(ordem),
  };
}

export interface FiltroSemana {
  periodo: string;
  sala: string;
  professor: string;
}

export function opcoesDaSemana(ofertas: readonly OfertaVisao[]) {
  const ativas = ofertas.filter((o) => o.ativa && o.horarios.length > 0);
  const unicos = (xs: Array<string | null>) =>
    [...new Set(xs.filter((x): x is string => Boolean(x && x.trim())))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  return {
    periodos: agruparOfertas(ativas).map((g) => ({ valor: g.chave === "optativas" ? "optativas" : g.chave.slice("periodo-".length), rotulo: g.titulo })),
    salas: unicos(ativas.map((o) => o.sala)),
    professores: unicos(ativas.map((o) => o.professor)),
  };
}

export function ofertasDaSemana<T extends OfertaVisao>(ofertas: readonly T[], f: FiltroSemana): T[] {
  return ofertas.filter((o) => {
    if (!o.ativa || o.horarios.length === 0) return false;
    if (f.periodo) {
      const optativa = o.disciplina.optativa || o.disciplina.periodoRecomendado <= 0;
      if (f.periodo === "optativas" ? !optativa : optativa || String(o.disciplina.periodoRecomendado) !== f.periodo) return false;
    }
    if (f.sala && o.sala !== f.sala) return false;
    if (f.professor && o.professor !== f.professor) return false;
    return true;
  });
}

export const CONSEQUENCIAS_DESATIVAR_OFERTA = [
  "a turma sai da consulta dos alunos e não pode mais ser escolhida",
  "quem já a planejou vê o aviso de turma desativada",
  "deixa de contar para publicar e para os conflitos, e não é copiada ao duplicar a oferta",
];

export function consequenciasDesativarOferta(naFila: number): string[] {
  if (naFila <= 0) return CONSEQUENCIAS_DESATIVAR_OFERTA;
  const quem =
    naFila === 1
      ? "o aluno da fila de espera continua nela"
      : `os ${naFila.toLocaleString("pt-BR")} alunos da fila de espera continuam nela`;
  return [...CONSEQUENCIAS_DESATIVAR_OFERTA, `${quem}, e ninguém novo entra`];
}
