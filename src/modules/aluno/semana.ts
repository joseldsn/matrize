import type { DiaSemana } from "@prisma/client";

import type { ChoqueOferta } from "@/components/ds/cartoes";
import type { CorDs } from "@/lib/cor-disciplina";
import { temConflito } from "@/lib/conflito";
import { listaPorExtenso, plural } from "@/lib/contagem";

export type Dia = "Seg" | "Ter" | "Qua" | "Qui" | "Sex" | "Sáb";

export const DIAS_SEMANA: Dia[] = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export const DIA_LONGO: Record<Dia, string> = {
  Seg: "Segunda",
  Ter: "Terça",
  Qua: "Quarta",
  Qui: "Quinta",
  Sex: "Sexta",
  Sáb: "Sábado",
};

export const DIA_DO_BANCO: Record<DiaSemana, Dia> = {
  SEGUNDA: "Seg",
  TERCA: "Ter",
  QUARTA: "Qua",
  QUINTA: "Qui",
  SEXTA: "Sex",
  SABADO: "Sáb",
};

const ORDEM_DIA: Record<Dia, number> = { Seg: 0, Ter: 1, Qua: 2, Qui: 3, Sex: 4, Sáb: 5 };

export interface HorarioTurma {
  diaSemana: DiaSemana;
  horaInicio: string;
  horaFim: string;
  sala?: string | null;
}

export interface EquivalenteNaSemana {
  equivalenciaId: string;
  origem: { id: string; codigo: string; nome: string };
  curso: string;
}

export interface TurmaDaSemana {
  vinculoId: string;
  ofertaId: string;
  disciplinaId: string;
  codigo: string;
  nome: string;
  turma: string;
  sala: string | null;
  professor: string | null;
  modalidade: string | null;
  cor: CorDs;
  horarios: HorarioTurma[];
  cargaHoraria: number | null;
  vagas: number | null;
  vagasOcupadas: number | null;
  disponivel: boolean;
  motivoIndisponivel: string | null;
  bloqueada: boolean;
  requisitosPendentes: string[];
  equivalente: EquivalenteNaSemana | null;
  valeComo: EquivalenteNaSemana["origem"] | null;
}

interface NoLugarDeOutra {
  equivalente?: EquivalenteNaSemana | null;
  valeComo?: EquivalenteNaSemana["origem"] | null;
}

export const disciplinaCoberta = (t: { disciplinaId: string } & NoLugarDeOutra) =>
  t.equivalente?.origem.id ?? t.valeComo?.id ?? t.disciplinaId;

export const codigoCoberto = (t: { codigo: string } & NoLugarDeOutra) => t.equivalente?.origem.codigo ?? t.valeComo?.codigo ?? t.codigo;

export interface BlocoSemana {
  chave: string;
  vinculoId: string;
  ofertaId: string;
  dia: Dia;
  inicio: string;
  fim: string;
  codigo: string;
  nome: string;
  turma: string;
  sala: string | null;
  cor: CorDs;
  bloqueada: boolean;
  equivale: string | null;
  conflito: string | null;
}

export interface JanelaConflito {
  dia: Dia;
  inicio: string;
  fim: string;
}

interface FaixaDoDia {
  dia: Dia;
  inicio: string;
  fim: string;
  blocos: BlocoSemana[];
  conflito: boolean;
}

export interface ConflitoSemana {
  chave: string;
  janelas: JanelaConflito[];
  turmas: TurmaDaSemana[];
  blocos: BlocoSemana[];
}

export interface Semana {
  turmas: TurmaDaSemana[];
  indisponiveis: TurmaDaSemana[];
  blocos: BlocoSemana[];
  conflitos: ConflitoSemana[];
  porDia: Record<Dia, { aulas: number; conflitos: number }>;
  horas: number;
  cargaHoraria: number;
}

export const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map((x) => parseInt(x, 10));
  return (h || 0) * 60 + (m || 0);
};

const ordemDoHorario = (h: HorarioTurma) => ORDEM_DIA[DIA_DO_BANCO[h.diaSemana]] * 1440 + minutos(h.horaInicio);
const ordemDaJanela = (j: JanelaConflito) => ORDEM_DIA[j.dia] * 1440 + minutos(j.inicio);

const primeiroHorario = (t: TurmaDaSemana) => t.horarios.reduce((menor, h) => Math.min(menor, ordemDoHorario(h)), Infinity);

function comQuem(choques: ReadonlyArray<{ turma: TurmaDaSemana; h: HorarioTurma }>): string {
  const porTurma = new Map<string, { turma: TurmaDaSemana; faixas: string[] }>();
  for (const { turma, h } of choques) {
    const faixa = `${h.horaInicio}–${h.horaFim}`;
    const item = porTurma.get(turma.ofertaId);
    if (!item) porTurma.set(turma.ofertaId, { turma, faixas: [faixa] });
    else if (!item.faixas.includes(faixa)) item.faixas.push(faixa);
  }
  return listaPorExtenso([...porTurma.values()].map(({ turma, faixas }) => `${turma.codigo} ${turma.nome} (${faixas.join(", ")})`));
}

function trechoDoChoque(f: FaixaDoDia): JanelaConflito {
  const inicio = f.blocos.reduce((m, b) => (minutos(b.inicio) > minutos(m) ? b.inicio : m), f.inicio);
  const fim = f.blocos.reduce((m, b) => (minutos(b.fim) < minutos(m) ? b.fim : m), f.fim);
  return minutos(inicio) < minutos(fim) ? { dia: f.dia, inicio, fim } : { dia: f.dia, inicio: f.inicio, fim: f.fim };
}

/**
 * Separa as aulas do dia em faixas de horário. Cada aula entra na faixa aberta quando começa antes do
 * fim dela, e aulas que só se encostam ficam separadas, como em temConflito.
 */
export function faixasDoDia(blocos: readonly BlocoSemana[], dia: Dia): FaixaDoDia[] {
  const doDia = blocos
    .filter((b) => b.dia === dia)
    .sort((a, b) => minutos(a.inicio) - minutos(b.inicio) || minutos(a.fim) - minutos(b.fim));
  const faixas: FaixaDoDia[] = [];
  for (const b of doDia) {
    const aberta = faixas[faixas.length - 1];
    if (aberta && minutos(b.inicio) < minutos(aberta.fim)) {
      aberta.blocos.push(b);
      if (minutos(b.fim) > minutos(aberta.fim)) aberta.fim = b.fim;
    } else {
      faixas.push({ dia, inicio: b.inicio, fim: b.fim, blocos: [b], conflito: false });
    }
  }
  for (const f of faixas) f.conflito = new Set(f.blocos.map((b) => b.ofertaId)).size > 1;
  return faixas;
}

export function montarSemana(turmasDoPlano: readonly TurmaDaSemana[]): Semana {
  const turmas = turmasDoPlano.filter((t) => t.disponivel).sort((a, b) => primeiroHorario(a) - primeiroHorario(b));
  const indisponiveis = turmasDoPlano.filter((t) => !t.disponivel);

  const horarios = turmas.flatMap((t) => t.horarios.map((h) => ({ turma: t, h })));
  const blocos: BlocoSemana[] = horarios.map(({ turma, h }, i) => {
    const choques = horarios.filter((o) => o.turma.ofertaId !== turma.ofertaId && temConflito(h, o.h));
    return {
      chave: `${turma.vinculoId}-${i}`,
      vinculoId: turma.vinculoId,
      ofertaId: turma.ofertaId,
      dia: DIA_DO_BANCO[h.diaSemana],
      inicio: h.horaInicio,
      fim: h.horaFim,
      codigo: turma.codigo,
      nome: turma.nome,
      turma: turma.turma,
      sala: h.sala?.trim() || turma.sala,
      cor: turma.cor,
      bloqueada: turma.bloqueada,
      equivale: turma.equivalente?.origem.codigo ?? null,
      conflito: choques.length ? `Conflita com ${comQuem(choques)}` : null,
    };
  });

  const porId = new Map(turmas.map((t) => [t.ofertaId, t]));
  const porGrupo = new Map<string, ConflitoSemana>();
  const porDia = Object.fromEntries(DIAS_SEMANA.map((d) => [d, { aulas: 0, conflitos: 0 }])) as Semana["porDia"];
  for (const b of blocos) porDia[b.dia].aulas += 1;
  for (const dia of DIAS_SEMANA) {
    for (const f of faixasDoDia(blocos, dia)) {
      if (!f.conflito) continue;
      porDia[dia].conflitos += 1;
      const ids = [...new Set(f.blocos.map((b) => b.ofertaId))];
      const chave = [...ids].sort().join("+");
      const mesmo = porGrupo.get(chave);
      if (mesmo) {
        mesmo.janelas.push(trechoDoChoque(f));
        mesmo.blocos.push(...f.blocos);
      } else {
        porGrupo.set(chave, { chave, janelas: [trechoDoChoque(f)], turmas: ids.map((id) => porId.get(id)!), blocos: [...f.blocos] });
      }
    }
  }
  const conflitos = [...porGrupo.values()];

  const horas = horarios.reduce((s, { h }) => s + Math.max(minutos(h.horaFim) - minutos(h.horaInicio), 0), 0) / 60;
  const porDisciplina = new Map(turmas.map((t) => [t.disciplinaId, t.cargaHoraria ?? 0]));
  const cargaHoraria = [...porDisciplina.values()].reduce((s, h) => s + h, 0);
  return { turmas, indisponiveis, blocos, conflitos, porDia, horas: Math.round(horas * 10) / 10, cargaHoraria };
}

export function avisoDoMaximoSemestral(cargaHoraria: number, maximo: number | null): string | null {
  if (!maximo || cargaHoraria <= maximo) return null;
  const h = (n: number) => `${n.toLocaleString("pt-BR")} h`;
  return `A carga horária das disciplinas da semana soma ${h(cargaHoraria)}, acima do máximo de ${h(maximo)} por semestre do seu currículo.`;
}

function diasPorFaixa(janelas: readonly JanelaConflito[]): Array<[string, Dia[]]> {
  const porFaixa = new Map<string, Dia[]>();
  for (const j of [...janelas].sort((a, b) => ordemDaJanela(a) - ordemDaJanela(b))) {
    const faixa = `${j.inicio}–${j.fim}`;
    const dias = porFaixa.get(faixa) ?? [];
    if (!dias.includes(j.dia)) dias.push(j.dia);
    porFaixa.set(faixa, dias);
  }
  return [...porFaixa];
}

export function descreverJanelas(janelas: readonly JanelaConflito[], forma: "longa" | "curta" | "frase" = "longa"): string {
  const partes = diasPorFaixa(janelas).map(([faixa, dias]) =>
    forma === "longa" ? `${listaPorExtenso(dias.map((d) => DIA_LONGO[d]))}, ${faixa}` : `${listaPorExtenso(dias)} ${faixa}`,
  );
  if (forma === "frase") return listaPorExtenso(partes);
  return partes.join(forma === "longa" ? "; " : " · ");
}

const janelaDoHorario = (h: HorarioTurma): JanelaConflito => ({ dia: DIA_DO_BANCO[h.diaSemana], inicio: h.horaInicio, fim: h.horaFim });

export function horariosPorExtenso(horarios: readonly HorarioTurma[]): string {
  return horarios.length ? descreverJanelas(horarios.map(janelaDoHorario), "frase") : "sem horário";
}

const diaMinusculo = (d: Dia) => DIA_LONGO[d].toLowerCase();

export function quandoDoConflito(janelas: readonly JanelaConflito[]): string {
  return diasPorFaixa(janelas)
    .map(([faixa, dias]) => `${listaPorExtenso(dias.map(diaMinusculo))}, ${faixa}`)
    .join("; ");
}

export const tituloDoConflito = (janelas: readonly JanelaConflito[]) => `Conflito de ${quandoDoConflito(janelas)}`;

export function diasDosConflitos(conflitos: ReadonlyArray<Pick<ConflitoSemana, "janelas">>): string {
  const dias = [...new Set(conflitos.flatMap((c) => c.janelas.map((j) => j.dia)))].sort((a, b) => ORDEM_DIA[a] - ORDEM_DIA[b]);
  return listaPorExtenso(dias.map(diaMinusculo));
}

export function nomesDoConflito(c: Pick<ConflitoSemana, "turmas">): string {
  const letras = new Set(c.turmas.map((t) => t.turma));
  if (letras.size === 1 && c.turmas.length > 1) {
    const todas = c.turmas.length === 2 ? "as duas" : `as ${c.turmas.length}`;
    return `${listaPorExtenso(c.turmas.map((t) => `${t.codigo} ${t.nome}`))}, ${todas} na Turma ${c.turmas[0]!.turma}`;
  }
  return listaPorExtenso(c.turmas.map((t) => `${t.codigo} ${t.nome} (Turma ${t.turma})`));
}

export interface GrupoDeConflito {
  conflito: string;
  janela: JanelaConflito;
  blocos: BlocoSemana[];
}

export type BlocoOuGrupo = BlocoSemana & { grupo: GrupoDeConflito | null };

export function agruparConflitos(blocos: readonly BlocoSemana[]): BlocoOuGrupo[] {
  const saida: BlocoOuGrupo[] = [];
  for (const dia of DIAS_SEMANA) {
    for (const f of faixasDoDia(blocos, dia)) {
      if (!f.conflito) {
        saida.push(...f.blocos.map((b) => ({ ...b, grupo: null })));
        continue;
      }
      const conflito = [...new Set(f.blocos.map((b) => b.ofertaId))].sort().join("+");
      const primeiro = f.blocos[0]!;
      saida.push({
        ...primeiro,
        chave: `conflito-${dia}-${f.inicio}-${conflito}`,
        inicio: f.inicio,
        fim: f.fim,
        conflito: "Conflito de horário",
        grupo: { conflito, janela: trechoDoChoque(f), blocos: f.blocos },
      });
    }
  }
  return saida;
}

function formatarJanelas(janelas: readonly JanelaConflito[]): string {
  const ordenadas = [...janelas].sort((a, b) => ordemDaJanela(a) - ordemDaJanela(b));
  if (!ordenadas.length) return "Sem horário";
  const faixas = new Set(ordenadas.map((j) => `${j.inicio}–${j.fim}`));
  if (faixas.size === 1) return `${ordenadas.map((j) => j.dia).join(", ")} ${[...faixas][0]}`;
  return ordenadas.map((j) => `${j.dia} ${j.inicio}–${j.fim}`).join(" · ");
}

export function formatarHorarios(horarios: readonly HorarioTurma[]): string {
  return formatarJanelas(horarios.map((h) => ({ dia: DIA_DO_BANCO[h.diaSemana], inicio: h.horaInicio, fim: h.horaFim })));
}

export function horariosNoConflito(conflito: Pick<ConflitoSemana, "blocos">, ofertaId: string): string {
  return formatarJanelas(conflito.blocos.filter((b) => b.ofertaId === ofertaId));
}

export function conflitoComSemana(
  oferta: { disciplinaId: string; horarios: readonly HorarioTurma[] } & NoLugarDeOutra,
  semana: readonly TurmaDaSemana[],
): ChoqueOferta[] | null {
  const lugar = disciplinaCoberta(oferta);
  const choques = semana
    .filter((t) => t.disponivel && disciplinaCoberta(t) !== lugar)
    .map((t) => ({ t, quais: t.horarios.filter((h) => oferta.horarios.some((o) => temConflito(o, h))) }))
    .filter(({ quais }) => quais.length > 0)
    .sort((a, b) => Math.min(...a.quais.map(ordemDoHorario)) - Math.min(...b.quais.map(ordemDoHorario)));
  if (!choques.length) return null;
  return choques.map(({ t, quais }) => ({ chave: t.ofertaId, codigo: t.codigo, nome: t.nome, quando: formatarHorarios(quais) }));
}

export function resumoDaSemana(semana: Pick<Semana, "turmas" | "horas">): string {
  return `${plural(semana.turmas.length, "disciplina", "disciplinas")} · ${semana.horas.toLocaleString("pt-BR")} h`;
}

export interface AtalhoDaSemana {
  ofertaId: string;
  codigo: string;
  nome: string;
  turma: string;
  cor: CorDs;
  inicio: string | null;
}

export function atalhosDaSemana(turmas: readonly TurmaDaSemana[], blocos: readonly BlocoSemana[]): AtalhoDaSemana[] {
  const maisCedo = new Map<string, string>();
  for (const b of blocos) {
    const atual = maisCedo.get(b.ofertaId);
    if (atual === undefined || minutos(b.inicio) < minutos(atual)) maisCedo.set(b.ofertaId, b.inicio);
  }
  const porTurma = new Map<string, AtalhoDaSemana>();
  for (const t of turmas) {
    if (porTurma.has(t.ofertaId)) continue;
    porTurma.set(t.ofertaId, {
      ofertaId: t.ofertaId,
      codigo: t.codigo,
      nome: t.nome,
      turma: t.turma,
      cor: t.cor,
      inicio: maisCedo.get(t.ofertaId) ?? null,
    });
  }
  return [...porTurma.values()].sort(
    (a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }) || a.turma.localeCompare(b.turma, "pt-BR"),
  );
}

export function diaDeHoje(agora: Date): Dia {
  const d = agora.getDay();
  return d === 0 ? "Seg" : DIAS_SEMANA[d - 1]!;
}

const DIA_EM_INGLES: Record<string, Dia> = { Mon: "Seg", Tue: "Ter", Wed: "Qua", Thu: "Qui", Fri: "Sex", Sat: "Sáb" };

export function hojeNoFuso(agora: Date, fuso = "America/Sao_Paulo"): Dia | null {
  const nome = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: fuso }).format(agora);
  return DIA_EM_INGLES[nome] ?? null;
}

export function diaDeHojeNoFuso(agora: Date, fuso = "America/Sao_Paulo"): Dia {
  return hojeNoFuso(agora, fuso) ?? "Seg";
}

export function aulasDoDia(semana: Pick<Semana, "blocos">, dia: Dia): { dia: Dia; hoje: boolean; blocos: BlocoSemana[] } | null {
  const ordem = (d: Dia) => semana.blocos.filter((b) => b.dia === d).sort((a, b) => minutos(a.inicio) - minutos(b.inicio));
  const inicio = ORDEM_DIA[dia];
  for (let k = 0; k < DIAS_SEMANA.length; k++) {
    const d = DIAS_SEMANA[(inicio + k) % DIAS_SEMANA.length]!;
    const blocos = ordem(d);
    if (blocos.length) return { dia: d, hoje: k === 0, blocos };
  }
  return null;
}
