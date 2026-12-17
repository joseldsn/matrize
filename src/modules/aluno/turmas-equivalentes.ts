import type { ChoqueOferta } from "@/components/ds/cartoes";
import { lugaresDaMatriz } from "@/modules/planejamentos/entrada";

import type { DisciplinaNaEquivalencia } from "./equivalencias";
import type { ProgressoDisciplina } from "./matriz-derivacao";
import { acaoDaOferta, casaBusca, type AcaoOferta } from "./ofertas";
import { cargasDaEquivalencia, turmasDoSemestre, type DadosOndeMaisCursar, type TurmaEquivalente } from "./onde-mais-cursar";
import { conflitoComSemana, disciplinaCoberta, type TurmaDaSemana } from "./semana";

export interface OrigemDaLista {
  id: string;
  codigo: string;
  nome: string;
}

export interface TurmaEquivalenteNaLista {
  equivalenciaId: string;
  origem: OrigemDaLista;
  disciplina: DisciplinaNaEquivalencia;
  turma: TurmaEquivalente;
  cargas: string | null;
  observacoes: string | null;
  progresso: ProgressoDisciplina | undefined;
  conflito: ChoqueOferta[] | null;
  acao: AcaoOferta;
}

export interface TurmasEquivalentes {
  turmas: TurmaEquivalenteNaLista[];
  outras: Record<string, number>;
}

const comparar = (a: string, b: string) => a.localeCompare(b, "pt-BR");

export function turmasEquivalentes({
  origens,
  dados,
  periodo,
  semana,
  situacao,
}: {
  origens: readonly OrigemDaLista[];
  dados: DadosOndeMaisCursar;
  periodo: { ano: number; semestre: number };
  semana: readonly TurmaDaSemana[];
  situacao: Readonly<Record<string, ProgressoDisciplina>>;
}): TurmasEquivalentes {
  const turmas: TurmaEquivalenteNaLista[] = [];
  const outras: Record<string, number> = {};
  const ordem = new Map(origens.map((o, i) => [o.id, i]));
  const lugar = lugaresDaMatriz(origens, dados.equivalencias);

  for (const origem of origens) {
    const vistas = new Set<string>();
    // Separa as turmas da semana que cobrem outra disciplina, porque uma mesma equivalente não pode cobrir duas.
    const emOutroLugar = semana.filter((t) => disciplinaCoberta(t) !== origem.id);
    for (const eq of dados.equivalencias) {
      if (!eq.origem.some((d) => d.id === origem.id)) continue;
      if (eq.tipo !== "TOTAL" || eq.origem.length !== 1 || eq.equivalentes.length !== 1) {
        outras[origem.id] = (outras[origem.id] ?? 0) + 1;
        continue;
      }
      const d = eq.equivalentes[0]!;
      const fora =
        vistas.has(d.id) ||
        (lugar[d.id] ?? origem.id) !== origem.id ||
        d.codigo === origem.codigo ||
        situacao[d.codigo] === "APROVADA" ||
        emOutroLugar.some((t) => t.disciplinaId === d.id || t.codigo === d.codigo);
      if (fora) continue;
      vistas.add(d.id);
      const cargas = cargasDaEquivalencia(eq.origem[0]!.horas, d.horas);
      for (const turma of turmasDoSemestre(dados, d.id, periodo)) {
        turmas.push({
          equivalenciaId: eq.id,
          origem,
          disciplina: d,
          turma,
          cargas,
          observacoes: eq.observacoes,
          progresso: situacao[origem.codigo],
          conflito: conflitoComSemana({ disciplinaId: origem.id, horarios: turma.horarios }, semana),
          acao: acaoDaOferta({ id: turma.id, disciplinaId: origem.id, codigo: origem.codigo }, semana, true) ?? { tipo: "adicionar" },
        });
      }
    }
  }

  turmas.sort(
    (a, b) =>
      ordem.get(a.origem.id)! - ordem.get(b.origem.id)! ||
      comparar(a.turma.periodo.curso, b.turma.periodo.curso) ||
      comparar(a.disciplina.codigo, b.disciplina.codigo) ||
      comparar(a.turma.turma, b.turma.turma),
  );
  return { turmas, outras };
}

export const equivalenteCabe = (t: Pick<TurmaEquivalenteNaLista, "acao" | "conflito">) => t.acao.tipo !== "remover" && !t.conflito;

export const casaBuscaEquivalente = (t: Pick<TurmaEquivalenteNaLista, "origem" | "disciplina" | "turma">, busca: string) =>
  casaBusca(t.origem, busca) || casaBusca({ codigo: t.disciplina.codigo, nome: t.disciplina.nome, professor: t.turma.professor }, busca);

export function candidataNoLugar(t: TurmaEquivalenteNaLista): TurmaDaSemana {
  return {
    vinculoId: `previa-${t.turma.id}`,
    ofertaId: t.turma.id,
    disciplinaId: t.disciplina.id,
    codigo: t.disciplina.codigo,
    nome: t.disciplina.nome,
    turma: t.turma.turma,
    sala: t.turma.sala,
    professor: t.turma.professor,
    modalidade: t.turma.modalidade,
    cor: t.disciplina.cor,
    horarios: t.turma.horarios,
    cargaHoraria: t.disciplina.horas,
    vagas: t.turma.vagas,
    vagasOcupadas: t.turma.vagasOcupadas,
    disponivel: true,
    motivoIndisponivel: null,
    bloqueada: false,
    requisitosPendentes: [],
    equivalente: { equivalenciaId: t.equivalenciaId, origem: t.origem, curso: t.turma.periodo.curso },
    valeComo: null,
  };
}
