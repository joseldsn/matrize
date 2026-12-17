import type { DiaSemana } from "@prisma/client";

import { listaPorExtenso, plural } from "@/lib/contagem";
import { inicioDoDiaLocal } from "@/lib/datas";
import { DIA_SEMANA_CURTO } from "@/lib/rotulos";

export const SALA_MAX = 60;

export interface AulaDaTurma {
  diaSemana: DiaSemana;
  horaInicio: string;
  horaFim: string;
  sala: string | null;
}

export interface DadosDaTurma {
  professor: string | null;
  sala: string | null;
  vagas: number | null;
  vagasOcupadas: number | null;
  escopoMatricula: string | null;
  horarios: AulaDaTurma[];
}

export type CampoDaTurma = "horarios" | "professor" | "sala" | "vagas" | "vagasOcupadas" | "escopoMatricula";

export const ROTULO_CAMPO_DA_TURMA: Record<CampoDaTurma, string> = {
  horarios: "Horários",
  professor: "Docente",
  sala: "Sala",
  vagas: "Vagas",
  vagasOcupadas: "Matriculados",
  escopoMatricula: "Escopo",
};

export interface MudancaDaTurma {
  campo: CampoDaTurma;
  antes: string;
  depois: string;
}

/**
 * Junta as salas da semana numa só ("1B 208 e LAB 3"), porque a oferta guarda uma sala. Se o texto
 * ficar longo demais, vale a primeira.
 */
export function salaDaOferta(horarios: readonly { sala: string | null }[]): string | null {
  const salas = [...new Set(horarios.map((h) => h.sala?.trim()).filter((s): s is string => !!s))];
  if (salas.length === 0) return null;
  const juntas = salas.join(" e ");
  return (juntas.length <= SALA_MAX ? juntas : salas[0]!).slice(0, SALA_MAX);
}

const ORDEM_DIA: Record<DiaSemana, number> = { SEGUNDA: 0, TERCA: 1, QUARTA: 2, QUINTA: 3, SEXTA: 4, SABADO: 5 };

const ordenar = (hs: readonly AulaDaTurma[]) =>
  [...hs].sort(
    (a, b) =>
      ORDEM_DIA[a.diaSemana] - ORDEM_DIA[b.diaSemana] || a.horaInicio.localeCompare(b.horaInicio) || a.horaFim.localeCompare(b.horaFim),
  );

const chaveDasAulas = (hs: readonly AulaDaTurma[]) =>
  ordenar(hs)
    .map((h) => `${h.diaSemana}|${h.horaInicio}|${h.horaFim}|${h.sala?.trim() ?? ""}`)
    .join(";");

export function textoDasAulas(hs: readonly AulaDaTurma[]): string {
  if (hs.length === 0) return "sem horário";
  return ordenar(hs)
    .map((h) => `${DIA_SEMANA_CURTO[h.diaSemana]} ${h.horaInicio}–${h.horaFim}${h.sala?.trim() ? ` (${h.sala.trim()})` : ""}`)
    .join(", ");
}

const SEM_VALOR: Record<Exclude<CampoDaTurma, "horarios">, string> = {
  professor: "sem docente",
  sala: "sem sala",
  vagas: "sem dado",
  vagasOcupadas: "sem dado",
  escopoMatricula: "sem dado",
};

const chaveDaAula = (h: AulaDaTurma) => `${h.diaSemana}|${h.horaInicio}|${h.horaFim}`;

function aulasDoRelatorio(hoje: readonly AulaDaTurma[], relatorio: readonly AulaDaTurma[]): AulaDaTurma[] {
  const salaDeHoje = new Map(hoje.filter((h) => h.sala?.trim()).map((h) => [chaveDaAula(h), h.sala]));
  return relatorio.map((h) => (h.sala?.trim() ? h : { ...h, sala: salaDeHoje.get(chaveDaAula(h)) ?? null }));
}

export function diferencasDaTurma(hoje: DadosDaTurma, relatorio: DadosDaTurma): MudancaDaTurma[] {
  const mudancas: MudancaDaTurma[] = [];
  const aulas = aulasDoRelatorio(hoje.horarios, relatorio.horarios);
  const mudaHorario = aulas.length > 0 && chaveDasAulas(aulas) !== chaveDasAulas(hoje.horarios);
  if (mudaHorario) mudancas.push({ campo: "horarios", antes: textoDasAulas(hoje.horarios), depois: textoDasAulas(aulas) });

  const texto = (campo: "professor" | "sala" | "escopoMatricula") => {
    const novo = relatorio[campo]?.trim();
    const atual = hoje[campo]?.trim() || null;
    if (novo && novo !== atual) mudancas.push({ campo, antes: atual ?? SEM_VALOR[campo], depois: novo });
  };
  const numero = (campo: "vagas" | "vagasOcupadas") => {
    const novo = relatorio[campo];
    const atual = hoje[campo];
    if (novo !== null && novo !== atual)
      mudancas.push({ campo, antes: atual === null ? SEM_VALOR[campo] : String(atual), depois: String(novo) });
  };
  texto("professor");
  if (!mudaHorario || !hoje.horarios.some((h) => h.sala?.trim())) texto("sala");
  numero("vagas");
  numero("vagasOcupadas");
  texto("escopoMatricula");
  return mudancas;
}

export interface AtualizacaoDaTurma {
  oferta: Partial<Omit<DadosDaTurma, "horarios">>;
  horarios: AulaDaTurma[] | null;
  mudancas: MudancaDaTurma[];
  voltaParaConferencia: boolean;
}

const SO_CONTAGEM: ReadonlySet<CampoDaTurma> = new Set(["vagas", "vagasOcupadas"]);

export function atualizacaoDaTurma(hoje: DadosDaTurma, relatorio: DadosDaTurma): AtualizacaoDaTurma | null {
  const mudancas = diferencasDaTurma(hoje, relatorio);
  if (mudancas.length === 0) return null;
  const oferta: AtualizacaoDaTurma["oferta"] = {};
  for (const campo of ["professor", "sala", "escopoMatricula"] as const) {
    const v = relatorio[campo]?.trim();
    if (v) oferta[campo] = v;
  }
  if (relatorio.vagas !== null) oferta.vagas = relatorio.vagas;
  if (relatorio.vagasOcupadas !== null) oferta.vagasOcupadas = relatorio.vagasOcupadas;
  const horarios = mudancas.some((m) => m.campo === "horarios") ? ordenar(aulasDoRelatorio(hoje.horarios, relatorio.horarios)) : null;
  return { oferta, horarios, mudancas, voltaParaConferencia: mudancas.some((m) => !SO_CONTAGEM.has(m.campo)) };
}

export function dataDasVagas(dataRelatorio: string | null, agora: Date): Date {
  const m = dataRelatorio?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const dia = m ? inicioDoDiaLocal(`${m[3]}-${m[2]}-${m[1]}`) : null;
  return dia && dia <= agora ? dia : agora;
}

export function linhasDasMudancas(mudancas: readonly MudancaDaTurma[]): string[] {
  return mudancas.map((m) => `${ROTULO_CAMPO_DA_TURMA[m.campo]}: ${m.antes} → ${m.depois}`);
}

export const ROTULO_ATUALIZAR_EXISTENTES = "Atualizar as turmas que já existem";

export function descricaoAtualizarExistentes(n: number): string {
  return `${plural(n, "turma muda", "turmas mudam")} no relatório. A que muda de horário, sala, docente ou escopo volta para conferência.`;
}

export function linhasDaTurmaExistente(mudancas: readonly MudancaDaTurma[], alunosNaSemana: number): string[] {
  if (mudancas.length === 0) return [];
  const alunos = alunosNaSemana > 0 ? `${plural(alunosNaSemana, "aluno tem", "alunos têm")} a turma na semana.` : null;
  return [...linhasDasMudancas(mudancas), ...(alunos ? [alunos] : [])];
}

export interface TurmaForaDoRelatorio {
  codigo: string;
  turma: string;
  alunosNaSemana: number;
}

const MAX_LISTADAS = 10;

export function textoForaDoRelatorio(fora: readonly TurmaForaDoRelatorio[]): string | null {
  if (fora.length === 0) return null;
  const nome = (t: TurmaForaDoRelatorio) => `${t.codigo} ${t.turma}`;
  const listadas = fora.slice(0, MAX_LISTADAS).map(nome);
  if (fora.length > MAX_LISTADAS) listadas.push(`mais ${fora.length - MAX_LISTADAS}`);
  const comAlunos = fora.filter((t) => t.alunosNaSemana > 0).map((t) => `${nome(t)} (${plural(t.alunosNaSemana, "aluno", "alunos")})`);
  const uma = fora.length === 1;
  return [
    `${plural(fora.length, "turma da oferta não está", "turmas da oferta não estão")} no relatório e ${uma ? "fica como está" : "ficam como estão"}: ${listaPorExtenso(listadas)}.`,
    comAlunos.length ? `Na semana de alunos: ${listaPorExtenso(comAlunos)}.` : null,
  ]
    .filter(Boolean)
    .join(" ");
}

export function ordemForaDoRelatorio(a: TurmaForaDoRelatorio, b: TurmaForaDoRelatorio): number {
  return a.codigo.localeCompare(b.codigo, "pt-BR") || a.turma.localeCompare(b.turma, "pt-BR", { numeric: true });
}
