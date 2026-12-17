import type { ChoqueOferta } from "@/components/ds/cartoes";
import { listaPorExtenso, plural } from "@/lib/contagem";
import type { CorDs } from "@/lib/cor-disciplina";

import type { OpcaoEquivalente } from "./onde-mais-cursar";
import {
  agruparConflitos,
  conflitoComSemana,
  diasDosConflitos,
  disciplinaCoberta,
  horariosPorExtenso,
  minutos,
  montarSemana,
  type BlocoOuGrupo,
  type ConflitoSemana,
  type HorarioTurma,
  type TurmaDaSemana,
} from "./semana";

export interface OfertaDaPrevia {
  id: string;
  turma: string;
  sala: string | null;
  professor: string | null;
  modalidade: string | null;
  vagas: number | null;
  vagasOcupadas: number | null;
  horarios: HorarioTurma[];
  disciplina: { id: string; codigo: string; nome: string; cor: CorDs; cargaHoraria: number | null };
  valeComo?: TurmaDaSemana["valeComo"];
}

const lugarDaOferta = (o: OfertaDaPrevia) => o.valeComo?.id ?? o.disciplina.id;

export type Previa =
  | { tipo: "adicionar"; entra: TurmaDaSemana }
  | { tipo: "trocar"; sai: TurmaDaSemana; entra: TurmaDaSemana }
  | { tipo: "remover"; sai: TurmaDaSemana };

export function candidataDaOferta(o: OfertaDaPrevia): TurmaDaSemana {
  return {
    vinculoId: `previa-${o.id}`,
    ofertaId: o.id,
    disciplinaId: o.disciplina.id,
    codigo: o.disciplina.codigo,
    nome: o.disciplina.nome,
    turma: o.turma,
    sala: o.sala,
    professor: o.professor,
    modalidade: o.modalidade,
    cor: o.disciplina.cor,
    horarios: o.horarios,
    cargaHoraria: o.disciplina.cargaHoraria,
    vagas: o.vagas,
    vagasOcupadas: o.vagasOcupadas,
    disponivel: true,
    motivoIndisponivel: null,
    bloqueada: false,
    requisitosPendentes: [],
    equivalente: null,
    valeComo: o.valeComo ?? null,
  };
}

export function candidataEquivalente(op: OpcaoEquivalente, de: TurmaDaSemana): TurmaDaSemana {
  return {
    vinculoId: `previa-${op.turma.id}`,
    ofertaId: op.turma.id,
    disciplinaId: op.disciplina.id,
    codigo: op.disciplina.codigo,
    nome: op.disciplina.nome,
    turma: op.turma.turma,
    sala: op.turma.sala,
    professor: op.turma.professor,
    modalidade: op.turma.modalidade,
    cor: op.disciplina.cor,
    horarios: op.turma.horarios,
    cargaHoraria: op.disciplina.horas,
    vagas: op.turma.vagas,
    vagasOcupadas: op.turma.vagasOcupadas,
    disponivel: true,
    motivoIndisponivel: null,
    bloqueada: false,
    requisitosPendentes: [],
    equivalente: {
      equivalenciaId: op.equivalenciaId,
      origem: de.equivalente?.origem ?? de.valeComo ?? { id: de.disciplinaId, codigo: de.codigo, nome: de.nome },
      curso: op.turma.periodo.curso,
    },
    valeComo: null,
  };
}

function aplicarPrevia(semana: readonly TurmaDaSemana[], p: Previa): TurmaDaSemana[] {
  const sem = p.tipo === "adicionar" ? [...semana] : semana.filter((t) => t.ofertaId !== p.sai.ofertaId);
  return p.tipo === "remover" ? sem : [...sem, p.entra];
}

function conflitosResolvidos(antes: readonly ConflitoSemana[], depois: readonly ConflitoSemana[]): ConflitoSemana[] {
  return antes.filter((c) => {
    const disciplinas = new Set(c.turmas.map(disciplinaCoberta));
    return !depois.some((d) => d.turmas.filter((t) => disciplinas.has(disciplinaCoberta(t))).length >= 2);
  });
}

export interface TurmaAfetada {
  chave: string;
  codigo: string;
  nome: string;
  turma: string;
  resolveria: boolean;
}

export interface EfeitoDaPrevia {
  choques: ChoqueOferta[] | null;
  resolvidos: ConflitoSemana[];
  deixamDeCaber: TurmaAfetada[];
  passamACaber: TurmaAfetada[];
}

const daOferta = (o: OfertaDaPrevia) => ({ disciplinaId: lugarDaOferta(o), horarios: o.horarios });

export function efeitoDaPrevia({
  semana,
  previa,
  universo,
}: {
  semana: readonly TurmaDaSemana[];
  previa: Previa;
  universo: readonly OfertaDaPrevia[];
}): EfeitoDaPrevia {
  const depois = aplicarPrevia(semana, previa);
  const antes = montarSemana(semana).conflitos;
  const resolvidos = conflitosResolvidos(antes, montarSemana(depois).conflitos);
  const choques =
    previa.tipo === "remover"
      ? null
      : conflitoComSemana(
          previa.entra,
          depois.filter((t) => t.ofertaId !== previa.entra.ofertaId),
        );

  const naSemana = new Set([...semana, ...depois].map((t) => t.ofertaId));
  const cabe = (o: OfertaDaPrevia, s: readonly TurmaDaSemana[]) => conflitoComSemana(daOferta(o), s) === null;
  const emConflito = new Set(antes.flatMap((c) => c.turmas.map((t) => t.ofertaId)));
  const resolveria = (o: OfertaDaPrevia) => {
    const atual = semana.find((t) => t.disponivel && emConflito.has(t.ofertaId) && disciplinaCoberta(t) === lugarDaOferta(o));
    if (!atual) return false;
    const troca = aplicarPrevia(semana, { tipo: "trocar", sai: atual, entra: candidataDaOferta(o) });
    return conflitosResolvidos(antes, montarSemana(troca).conflitos).length > 0;
  };
  const afetada = (o: OfertaDaPrevia, comResolveria: boolean): TurmaAfetada => ({
    chave: o.id,
    codigo: o.disciplina.codigo,
    nome: o.disciplina.nome,
    turma: o.turma,
    resolveria: comResolveria && resolveria(o),
  });
  const fora = universo.filter((o) => !naSemana.has(o.id));
  const fica = new Set(depois.map(disciplinaCoberta));
  const deixam = fora.filter((o) => cabe(o, semana) && !cabe(o, depois)).map((o) => ({ o, t: afetada(o, true) }));
  return {
    choques,
    resolvidos,
    deixamDeCaber: deixam.filter(({ o, t }) => t.resolveria || !fica.has(lugarDaOferta(o))).map(({ t }) => t),
    passamACaber: fora.filter((o) => !fica.has(lugarDaOferta(o)) && !cabe(o, semana) && cabe(o, depois)).map((o) => afetada(o, false)),
  };
}

const AFETADAS_NA_FRASE = 2;

function listaDeAfetadas(ts: readonly TurmaAfetada[]): string {
  const itens = ts.slice(0, AFETADAS_NA_FRASE).map((t) => ({
    texto: `${t.codigo} ${t.nome} (Turma ${t.turma})${t.resolveria ? ", que resolveria o conflito" : ""}`,
    oracao: t.resolveria,
  }));
  const resto = ts.length - itens.length;
  if (resto) itens.push({ texto: `mais ${plural(resto, "turma", "turmas")}`, oracao: false });
  return itens
    .map((item, i) => {
      if (i === itens.length - 1) return item.texto;
      const separador = i === itens.length - 2 ? " e " : ", ";
      return item.oracao && separador === " e " ? `${item.texto}, e ` : `${item.texto}${separador}`;
    })
    .join("");
}

function fraseDoChoque(choques: readonly ChoqueOferta[]): string {
  if (choques.length === 1) {
    const c = choques[0]!;
    return `Conflita com ${c.codigo} ${c.nome} (${c.quando}).`;
  }
  const quais = listaPorExtenso(choques.map((c) => `${c.codigo} ${c.nome} (${c.quando})`));
  return `Conflita com ${choques.length} turmas da sua semana: ${quais}.`;
}

export function textoDaPrevia(
  previa: Previa,
  efeito: EfeitoDaPrevia,
  { foraDaVista = false }: { foraDaVista?: boolean } = {},
): { principal: string; efeitos: string | null } {
  const fora = foraDaVista ? ", fora das horas à vista" : "";
  let base: string;
  if (previa.tipo === "remover") {
    base = `Prévia: ${previa.sai.codigo} Turma ${previa.sai.turma} sai da semana.`;
  } else {
    const e = previa.entra;
    const lugar =
      previa.tipo === "trocar"
        ? previa.sai.codigo === e.codigo
          ? ` no lugar da Turma ${previa.sai.turma}`
          : ` no lugar de ${previa.sai.codigo} Turma ${previa.sai.turma}`
        : "";
    base = `Prévia: ${e.codigo} Turma ${e.turma}${lugar}, ${horariosPorExtenso(e.horarios)}${fora}.`;
  }
  const partes = [base];
  const n = efeito.resolvidos.length;
  if (n) partes.push(`Resolve ${n === 1 ? "o conflito" : "os conflitos"} de ${diasDosConflitos(efeito.resolvidos)}.`);
  if (efeito.choques) partes.push(fraseDoChoque(efeito.choques));
  else if (previa.tipo !== "remover" && !n) partes.push("Sem conflito.");

  const efeitos: string[] = [];
  const { deixamDeCaber: deixam, passamACaber: passam } = efeito;
  if (deixam.length) efeitos.push(`${deixam.length === 1 ? "Deixa" : "Deixam"} de caber ${listaDeAfetadas(deixam)}.`);
  if (passam.length) efeitos.push(`${passam.length === 1 ? "Passa" : "Passam"} a caber ${listaDeAfetadas(passam)}.`);
  return { principal: partes.join(" "), efeitos: efeitos.length ? efeitos.join(" ") : null };
}

export type BlocoDaPrevia = BlocoOuGrupo & { previa: "entra" | "sai" | null; nota: string | null };

const sobrepoe = (a: { dia: string; inicio: string; fim: string }, b: { dia: string; inicio: string; fim: string }) =>
  a.dia === b.dia && minutos(a.inicio) < minutos(b.fim) && minutos(b.inicio) < minutos(a.fim);

export function blocosDaPrevia(semana: readonly TurmaDaSemana[], previa: Previa): BlocoDaPrevia[] {
  const entra = previa.tipo === "remover" ? null : previa.entra.ofertaId;
  const blocos: BlocoDaPrevia[] = agruparConflitos(montarSemana(aplicarPrevia(semana, previa)).blocos).map((b) => ({
    ...b,
    previa: !b.grupo && b.ofertaId === entra ? "entra" : null,
    nota: null,
  }));
  if (previa.tipo === "adicionar") return blocos;
  const sai = previa.sai;
  for (const f of montarSemana([{ ...sai, disponivel: true }]).blocos) {
    const sobre = blocos.find((b) => sobrepoe(b, f));
    if (sobre) {
      if (sobre.previa !== "entra") sobre.nota = `${sai.codigo} sai`;
      continue;
    }
    blocos.push({ ...f, chave: `sai-${f.chave}`, conflito: null, grupo: null, previa: "sai", nota: null });
  }
  return blocos;
}

export function foraDasHoras(horarios: readonly HorarioTurma[], vista: { inicio: string; fim: string }): boolean {
  const ini = minutos(vista.inicio);
  const fim = minutos(vista.fim);
  return horarios.some((h) => minutos(h.horaInicio) < ini || minutos(h.horaFim) > fim);
}
