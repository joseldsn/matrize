import { temConflito } from "@/lib/conflito";

import {
  DIAS_SEMANA,
  DIA_DO_BANCO,
  conflitoComSemana,
  disciplinaCoberta,
  minutos,
  montarSemana,
  type Dia,
  type HorarioTurma,
  type TurmaDaSemana,
} from "./semana";

export type Turno = "manha" | "tarde" | "noite";

export const TURNOS: Turno[] = ["manha", "tarde", "noite"];
export const ROTULO_TURNO: Record<Turno, string> = { manha: "Manhã", tarde: "Tarde", noite: "Noite" };
export const NO_TURNO: Record<Turno, string> = { manha: "de manhã", tarde: "à tarde", noite: "à noite" };
const FORA_DO_TURNO: Record<Turno, string> = { manha: "Fora da manhã", tarde: "Fora da tarde", noite: "Fora da noite" };

export const lerTurno = (v: string | null | undefined): Turno | null => (TURNOS.includes(v as Turno) ? (v as Turno) : null);

export function turnoDe(inicio: string): Turno {
  const m = minutos(inicio);
  return m < 12 * 60 ? "manha" : m < 18 * 60 ? "tarde" : "noite";
}

export const noTurno = (horarios: readonly Pick<HorarioTurma, "horaInicio">[], turno: Turno) =>
  horarios.some((h) => turnoDe(h.horaInicio) === turno);

export interface FaixaQuadro {
  inicio: string;
  fim: string;
}

const seSobrepoem = (a: FaixaQuadro, b: FaixaQuadro) => minutos(a.inicio) < minutos(b.fim) && minutos(b.inicio) < minutos(a.fim);

function faixasDoTurno(horarios: ReadonlyArray<Pick<HorarioTurma, "horaInicio" | "horaFim">>, turno: Turno): FaixaQuadro[] {
  const conta = new Map<string, FaixaQuadro & { n: number }>();
  for (const h of horarios) {
    if (turnoDe(h.horaInicio) !== turno) continue;
    const chave = `${h.horaInicio}-${h.horaFim}`;
    const f = conta.get(chave);
    if (f) f.n += 1;
    else conta.set(chave, { inicio: h.horaInicio, fim: h.horaFim, n: 1 });
  }
  const escolhidas: FaixaQuadro[] = [];
  const ordem = [...conta.values()].sort((a, b) => b.n - a.n || minutos(a.inicio) - minutos(b.inicio) || minutos(a.fim) - minutos(b.fim));
  for (const f of ordem) {
    if (!escolhidas.some((e) => seSobrepoem(e, f))) escolhidas.push({ inicio: f.inicio, fim: f.fim });
  }
  return escolhidas.sort((a, b) => minutos(a.inicio) - minutos(b.inicio));
}

export function faixaDaAula(faixas: readonly FaixaQuadro[], inicio: string): number {
  const m = minutos(inicio);
  const dentro = faixas.findIndex((f) => minutos(f.inicio) <= m && m < minutos(f.fim));
  if (dentro >= 0) return dentro;
  let antes = -1;
  faixas.forEach((f, i) => {
    if (minutos(f.inicio) <= m) antes = i;
  });
  return Math.max(antes, 0);
}

export type EstadoEtiqueta = "cabe" | "choca-aqui" | "choca-outro";

export interface EtiquetaQuadro<O> {
  chave: string;
  oferta: O;
  dia: Dia;
  inicio: string;
  fim: string;
  proprio: string | null;
  estado: EstadoEtiqueta;
}

export interface CelulaQuadro<O> {
  semana: Array<{ ofertaId: string; codigo: string; turma: string }>;
  conflito: boolean;
  etiquetas: EtiquetaQuadro<O>[];
}

export interface Quadro<O> {
  turno: Turno;
  dias: Dia[];
  faixas: FaixaQuadro[];
  celulas: CelulaQuadro<O>[][];
  fora: Record<Turno, number>;
  semHorario: number;
}

type OfertaDoQuadro = { id: string; disciplinaId: string; horarios: readonly HorarioTurma[] };

const ORDEM_DIA = new Map(DIAS_SEMANA.map((d, i) => [d, i]));
const primeiraAula = (horarios: readonly HorarioTurma[]) =>
  [...horarios].sort(
    (a, b) =>
      ORDEM_DIA.get(DIA_DO_BANCO[a.diaSemana])! - ORDEM_DIA.get(DIA_DO_BANCO[b.diaSemana])! ||
      minutos(a.horaInicio) - minutos(b.horaInicio),
  )[0];

export function montarQuadro<O extends OfertaDoQuadro>({
  ofertas,
  semana,
  turno,
}: {
  ofertas: readonly O[];
  semana: readonly TurmaDaSemana[];
  turno: Turno;
}): Quadro<O> {
  const naSemana = new Set(semana.map((t) => t.ofertaId));
  const candidatas = ofertas.filter((o) => !naSemana.has(o.id));
  const disponiveis = semana.filter((t) => t.disponivel);
  const blocos = montarSemana(semana).blocos.filter((b) => turnoDe(b.inicio) === turno);

  const faixas = faixasDoTurno([...candidatas.flatMap((o) => o.horarios), ...disponiveis.flatMap((t) => t.horarios)], turno);
  const temSabado =
    blocos.some((b) => b.dia === "Sáb") ||
    candidatas.some((o) => o.horarios.some((h) => DIA_DO_BANCO[h.diaSemana] === "Sáb" && turnoDe(h.horaInicio) === turno));
  const dias = temSabado ? DIAS_SEMANA : DIAS_SEMANA.filter((d) => d !== "Sáb");
  const celulas: CelulaQuadro<O>[][] = faixas.map(() => dias.map(() => ({ semana: [], conflito: false, etiquetas: [] })));
  const celula = (dia: Dia, inicio: string) => celulas[faixaDaAula(faixas, inicio)]?.[dias.indexOf(dia)];

  for (const b of blocos) {
    const c = celula(b.dia, b.inicio);
    if (!c) continue;
    if (!c.semana.some((s) => s.ofertaId === b.ofertaId)) c.semana.push({ ofertaId: b.ofertaId, codigo: b.codigo, turma: b.turma });
    if (b.conflito) c.conflito = true;
  }

  const fora: Record<Turno, number> = { manha: 0, tarde: 0, noite: 0 };
  let semHorario = 0;
  for (const o of candidatas) {
    if (!o.horarios.length) {
      semHorario += 1;
      continue;
    }
    if (!noTurno(o.horarios, turno)) {
      fora[turnoDe(primeiraAula(o.horarios)!.horaInicio)] += 1;
      continue;
    }
    const cabe = conflitoComSemana(o, semana) === null;
    const lugar = disciplinaCoberta(o);
    const outras = disponiveis.filter((t) => disciplinaCoberta(t) !== lugar);
    for (const h of o.horarios) {
      if (turnoDe(h.horaInicio) !== turno) continue;
      const dia = DIA_DO_BANCO[h.diaSemana];
      const i = faixaDaAula(faixas, h.horaInicio);
      const c = celulas[i]?.[dias.indexOf(dia)];
      if (!c) continue;
      const f = faixas[i]!;
      const chocaAqui = outras.some((t) => t.horarios.some((x) => temConflito(x, h)));
      c.etiquetas.push({
        chave: `${o.id}-${h.diaSemana}-${h.horaInicio}`,
        oferta: o,
        dia,
        inicio: h.horaInicio,
        fim: h.horaFim,
        proprio: h.horaInicio !== f.inicio || h.horaFim !== f.fim ? `${h.horaInicio}–${h.horaFim}` : null,
        estado: cabe ? "cabe" : chocaAqui ? "choca-aqui" : "choca-outro",
      });
    }
  }
  return { turno, dias, faixas, celulas, fora, semHorario };
}

export function turnoPadrao(semana: readonly TurmaDaSemana[], ofertas: ReadonlyArray<{ horarios: readonly HorarioTurma[] }>): Turno {
  const contar = (horarios: ReadonlyArray<Pick<HorarioTurma, "horaInicio">>) => {
    const n: Record<Turno, number> = { manha: 0, tarde: 0, noite: 0 };
    for (const h of horarios) n[turnoDe(h.horaInicio)] += 1;
    return n;
  };
  const daSemana = contar(semana.filter((t) => t.disponivel).flatMap((t) => t.horarios));
  const n = TURNOS.some((t) => daSemana[t]) ? daSemana : contar(ofertas.flatMap((o) => o.horarios));
  return TURNOS.reduce((melhor, t) => (n[t] > n[melhor] ? t : melhor), "noite" as Turno);
}

export function foraDoTurno(q: Pick<Quadro<unknown>, "turno" | "fora">): string | null {
  const partes = TURNOS.filter((t) => t !== q.turno && q.fora[t]).map(
    (t) => `${q.fora[t]} ${q.fora[t] === 1 ? "turma" : "turmas"} ${NO_TURNO[t]}`,
  );
  if (!partes.length) return null;
  return `${FORA_DO_TURNO[q.turno]}: ${partes.length === 2 ? `${partes[0]} e ${partes[1]}` : partes[0]}.`;
}
