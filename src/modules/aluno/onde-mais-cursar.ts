import type { ChoqueOferta } from "@/components/ds/cartoes";
import { listaPorExtenso } from "@/lib/contagem";
import { mesmoCampus } from "@/modules/importacao-sie/equivalencias";
import { saldoDeVagas } from "@/modules/ofertas/visao";
import { lugaresDaMatriz } from "@/modules/planejamentos/entrada";

import type { DisciplinaNaEquivalencia, EquivalenciaDoAluno } from "./equivalencias";
import type { ProgressoDisciplina } from "./matriz-derivacao";
import { alternativasDeTurma, type AlternativaTurma } from "./ofertas";
import {
  codigoCoberto,
  conflitoComSemana,
  disciplinaCoberta,
  montarSemana,
  type ConflitoSemana,
  type HorarioTurma,
  type TurmaDaSemana,
} from "./semana";

export interface TurmaEquivalente {
  id: string;
  disciplinaId: string;
  turma: string;
  professor: string | null;
  sala: string | null;
  campus: string | null;
  modalidade: string | null;
  vagas: number | null;
  vagasOcupadas: number | null;
  soAlunosDoCurso: boolean;
  horarios: HorarioTurma[];
  periodo: { id: string; nome: string; ano: number; semestre: number; publicado: boolean; curso: string };
}

export const escopoSoDoCurso = (escopo: string | null) => /^\s*somente alunos do curso/i.test(escopo ?? "");

export const AVISO_MATRICULA = "A matrícula segue as regras e as vagas do curso da turma.";

export const SEM_HORARIO = "horário não identificado";
export const ORIENTACAO_SEM_HORARIO = "Consulte o site do curso ou procure a coordenação do curso.";

export function avisoDaMatricula(turmas: readonly Pick<TurmaEquivalente, "turma" | "soAlunosDoCurso" | "periodo">[]): string {
  const restritas = turmas.filter((t) => t.soAlunosDoCurso);
  if (!restritas.length) return AVISO_MATRICULA;
  const curso = restritas[0]!.periodo.curso;
  if (restritas.length === turmas.length) {
    return turmas.length === 1 ? `Na matrícula, esta turma aceita só alunos de ${curso}.` : `Na matrícula, estas turmas aceitam só alunos de ${curso}.`;
  }
  const quais =
    restritas.length === 1
      ? `A turma ${restritas[0]!.turma} aceita`
      : `As turmas ${listaPorExtenso(restritas.map((t) => t.turma))} aceitam`;
  return `${AVISO_MATRICULA} ${quais} só alunos de ${curso}.`;
}

export interface DadosOndeMaisCursar {
  origens: string[];
  equivalencias: EquivalenciaDoAluno[];
  turmas: TurmaEquivalente[];
  comTurma: string[];
  doCurriculo: Readonly<Record<string, number>>;
}

export const semOndeMaisCursar = (): DadosOndeMaisCursar => ({ origens: [], equivalencias: [], turmas: [], comTurma: [], doCurriculo: {} });

const semRepetir = <T extends { id: string }>(a: readonly T[], b: readonly T[]) => [
  ...new Map([...a, ...b].map((x) => [x.id, x])).values(),
];

export function juntarOndeMaisCursar(a: DadosOndeMaisCursar, b: DadosOndeMaisCursar): DadosOndeMaisCursar {
  return {
    origens: [...new Set([...a.origens, ...b.origens])],
    equivalencias: semRepetir(a.equivalencias, b.equivalencias),
    turmas: semRepetir(a.turmas, b.turmas),
    comTurma: [...new Set([...a.comTurma, ...b.comTurma])],
    doCurriculo: { ...a.doCurriculo, ...b.doCurriculo },
  };
}

export function turmasQueServem(
  turmas: readonly TurmaEquivalente[],
  periodoId: string,
  campus: string | null,
): { turmas: TurmaEquivalente[]; comTurma: string[] } {
  return {
    turmas: turmas.filter((t) => t.periodo.id !== periodoId && mesmoCampus(campus, t.campus)),
    comTurma: [...new Set(turmas.map((t) => t.disciplinaId))],
  };
}

export function turmasDoSemestre(
  dados: Pick<DadosOndeMaisCursar, "turmas">,
  disciplinaId: string,
  periodo: { ano: number; semestre: number },
): TurmaEquivalente[] {
  return dados.turmas.filter(
    (t) =>
      t.disciplinaId === disciplinaId && t.periodo.publicado && t.periodo.ano === periodo.ano && t.periodo.semestre === periodo.semestre,
  );
}

export const LIMITE_EQUIVALENTES = 5;

export interface OpcaoEquivalente {
  equivalenciaId: string;
  disciplina: DisciplinaNaEquivalencia;
  turma: TurmaEquivalente;
  cargas: string | null;
  observacoes: string | null;
  conflito: ChoqueOferta[] | null;
}

export interface EquivalenteSemTurma {
  equivalenciaId: string;
  disciplina: DisciplinaNaEquivalencia;
  cargas: string | null;
  observacoes: string | null;
}

export interface OndeMaisCursar<O> {
  choques: ChoqueOferta[] | null;
  outrasTurmas: AlternativaTurma<O>[];
  equivalentes: OpcaoEquivalente[];
  demaisEquivalentes: OpcaoEquivalente[];
  maisEquivalentes: number;
  semTurma: EquivalenteSemTurma[];
  outrasEquivalencias: number;
  doCurriculo: number;
}

export function disciplinasEmConflito(semana: readonly TurmaDaSemana[]): string[] {
  return [...new Set(montarSemana(semana).conflitos.flatMap((c) => c.turmas.map(disciplinaCoberta)))];
}

const comparar = (a: string, b: string) => a.localeCompare(b, "pt-BR");

export const cargasDaEquivalencia = (origem: number, equivalente: number) =>
  origem === equivalente ? null : `Cumpre ${equivalente.toLocaleString("pt-BR")} h para aproveitar ${origem.toLocaleString("pt-BR")} h`;

export function ondeMaisCursar<O extends { id: string; disciplinaId: string; horarios: readonly HorarioTurma[] }>({
  atual,
  semana,
  ofertas,
  dados,
  periodo,
  situacao,
}: {
  atual: TurmaDaSemana;
  semana: readonly TurmaDaSemana[];
  ofertas: readonly O[];
  dados: DadosOndeMaisCursar;
  periodo: { ano: number; semestre: number };
  situacao: Readonly<Record<string, ProgressoDisciplina>>;
}): OndeMaisCursar<O> {
  const resto = semana.filter((t) => t.ofertaId !== atual.ofertaId);
  const origemId = disciplinaCoberta(atual);
  const origemCodigo = codigoCoberto(atual);
  const daAtual = atual.equivalente ? null : atual.disciplinaId;
  const idsNaSemana = new Set(resto.map((t) => t.disciplinaId));
  const codigosNaSemana = new Set(resto.map((t) => t.codigo));
  const lugar = lugaresDaMatriz(
    dados.origens.map((id) => ({ id })),
    dados.equivalencias,
  );

  const opcoes: OpcaoEquivalente[] = [];
  const semTurma: EquivalenteSemTurma[] = [];
  const vistas = new Set<string>();
  let outrasEquivalencias = 0;
  for (const eq of dados.equivalencias) {
    if (!eq.origem.some((d) => d.id === origemId)) continue;
    if (eq.tipo !== "TOTAL" || eq.origem.length !== 1 || eq.equivalentes.length !== 1) {
      outrasEquivalencias += 1;
      continue;
    }
    const origem = eq.origem[0]!;
    const d = eq.equivalentes[0]!;
    const fora =
      vistas.has(d.id) ||
      d.id === daAtual ||
      (lugar[d.id] ?? origemId) !== origemId ||
      idsNaSemana.has(d.id) ||
      codigosNaSemana.has(d.codigo) ||
      d.codigo === origemCodigo ||
      situacao[d.codigo] === "APROVADA";
    if (fora) continue;
    vistas.add(d.id);
    const diferenca = cargasDaEquivalencia(origem.horas, d.horas);
    const turmas = turmasDoSemestre(dados, d.id, periodo);
    if (!turmas.length) {
      if (!dados.comTurma.includes(d.id)) {
        semTurma.push({ equivalenciaId: eq.id, disciplina: d, cargas: diferenca, observacoes: eq.observacoes });
      }
      continue;
    }
    for (const turma of turmas.filter((t) => t.id !== atual.ofertaId)) {
      opcoes.push({
        equivalenciaId: eq.id,
        disciplina: d,
        turma,
        cargas: diferenca,
        observacoes: eq.observacoes,
        conflito: conflitoComSemana({ disciplinaId: d.id, horarios: turma.horarios }, resto),
      });
    }
  }

  opcoes.sort(
    (a, b) =>
      Number(Boolean(a.conflito)) - Number(Boolean(b.conflito)) ||
      comparar(a.turma.periodo.curso, b.turma.periodo.curso) ||
      comparar(a.disciplina.codigo, b.disciplina.codigo) ||
      comparar(a.turma.turma, b.turma.turma),
  );
  semTurma.sort((a, b) => comparar(a.disciplina.codigo, b.disciplina.codigo));
  const equivalentes = opcoes.slice(0, LIMITE_EQUIVALENTES);

  return {
    choques: conflitoComSemana(atual, resto),
    outrasTurmas: alternativasDeTurma(atual, ofertas, semana),
    equivalentes,
    demaisEquivalentes: opcoes.slice(LIMITE_EQUIVALENTES),
    maisEquivalentes: opcoes.length - equivalentes.length,
    semTurma,
    outrasEquivalencias,
    doCurriculo: dados.doCurriculo[origemId] ?? 0,
  };
}

export const turmaCheia = (t: Pick<TurmaEquivalente, "vagas" | "vagasOcupadas">) => saldoDeVagas(t.vagas, t.vagasOcupadas)?.cheia === true;

export type SaidaDoConflito<O> =
  | { tipo: "turma"; de: TurmaDaSemana; alternativa: AlternativaTurma<O> }
  | { tipo: "equivalente"; de: TurmaDaSemana; opcao: OpcaoEquivalente };

export interface SaidasDoConflito<O> {
  porTurma: Array<{ turma: TurmaDaSemana; r: OndeMaisCursar<O> }>;
  total: number;
  semConflito: number;
  primeiras: SaidaDoConflito<O>[];
}

const saidaLivre = <O>(s: SaidaDoConflito<O>) => (s.tipo === "turma" ? !s.alternativa.conflito : !s.opcao.conflito);

export function saidasDoConflito<O>(
  conflito: Pick<ConflitoSemana, "turmas">,
  ondeDe: (t: TurmaDaSemana) => OndeMaisCursar<O> | null,
  quantas = 2,
): SaidasDoConflito<O> {
  const porTurma = conflito.turmas.flatMap((turma) => {
    const r = ondeDe(turma);
    return r ? [{ turma, r }] : [];
  });
  const turmas = porTurma.flatMap(({ turma, r }) =>
    r.outrasTurmas.map<SaidaDoConflito<O>>((alternativa) => ({ tipo: "turma", de: turma, alternativa })),
  );
  const equivalentes = porTurma.flatMap(({ turma, r }) =>
    [...r.equivalentes, ...r.demaisEquivalentes].map<SaidaDoConflito<O>>((opcao) => ({ tipo: "equivalente", de: turma, opcao })),
  );
  const todas = [...turmas, ...equivalentes];
  const primeiras = todas.filter((s) => saidaLivre(s) && (s.tipo === "turma" || !turmaCheia(s.opcao.turma))).slice(0, quantas);
  return { porTurma, total: todas.length, semConflito: todas.filter(saidaLivre).length, primeiras };
}

export function resumoDasSaidas({ total, semConflito }: Pick<SaidasDoConflito<unknown>, "total" | "semConflito">): string {
  if (!total) return "Não há outra turma nem turma equivalente para trocar.";
  if (total === 1) return semConflito ? "A única saída não tem conflito." : "A única saída também tem conflito.";
  if (semConflito === total) return `As ${total} saídas não têm conflito.`;
  if (!semConflito) return `Das ${total} saídas, nenhuma fica sem conflito.`;
  return `Das ${total} saídas, ${semConflito} ${semConflito === 1 ? "não tem" : "não têm"} conflito.`;
}

export const temEquivalencia = (r: Pick<OndeMaisCursar<unknown>, "equivalentes" | "semTurma" | "outrasEquivalencias" | "doCurriculo">) =>
  r.equivalentes.length > 0 || r.semTurma.length > 0 || r.outrasEquivalencias > 0 || r.doCurriculo > 0;
