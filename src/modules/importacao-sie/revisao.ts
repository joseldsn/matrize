import { comPontos, listaPorExtenso, plural } from "@/lib/contagem";
import { cargaComPratica } from "@/modules/disciplinas/carga";
import { ROTULO_ATUALIZAR_EXISTENTES } from "@/modules/ofertas-importacao/sincronizar";

import type { DisciplinaDoCurriculo, NaturezaDisciplina } from "./curriculo";
import { textoDoPlanoDeEquivalencias } from "./equivalencias";
import type { PlanoSie, PreviaMatriz, ResultadoSie, SituacaoTurmaSie, TurmaPrevia } from "./service";

export const ROTULO_NATUREZA: Record<NaturezaDisciplina, string> = {
  OBRIGATORIA: "Obrigatória",
  OPTATIVA: "Optativa",
  ACE: "Extensão",
  PROJETO: "Projeto de graduação",
  ESTAGIO: "Estágio",
};

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function motivoSemImportacao(plano: PlanoSie, atualizar: boolean): string | null {
  if (plano.nadaAFazer) return plano.nadaAFazer;
  if (atualizar || plano.criarCurso || plano.criarMatriz || plano.turmasNovas > 0 || plano.atualizaEquivalencias) return null;
  return `Todas as turmas do relatório já estão na oferta. Para gravar o que mudou, marque ${ROTULO_ATUALIZAR_EXISTENTES}.`;
}

export function resumoDoPlano(
  plano: PlanoSie,
  nomes: { curso: string; matriz: string; periodo: string },
  atualizar = false,
): string | null {
  if (motivoSemImportacao(plano, atualizar)) return null;
  const criar = [
    plano.criarCurso ? `o curso ${nomes.curso}` : null,
    plano.criarMatriz ? `a matriz ${nomes.matriz}` : null,
    plano.periodo === "criar" ? `a oferta ${nomes.periodo} com ${plural(plano.turmasNovas, "turma", "turmas")}` : null,
  ].filter((p): p is string => p !== null);
  const adiciona = plano.periodo === "complementar" && plano.turmasNovas > 0;
  const atualiza = plano.periodo === "complementar" && atualizar && plano.turmasComMudanca > 0;
  const verbos = [
    criar.length ? `cria ${listaPorExtenso(criar)}` : null,
    adiciona ? `adiciona ${plural(plano.turmasNovas, "turma", "turmas")} à oferta ${nomes.periodo}` : null,
    atualiza ? `atualiza ${plural(plano.turmasComMudanca, "turma", "turmas")}${adiciona ? "" : ` da oferta ${nomes.periodo}`}` : null,
    plano.atualizaEquivalencias ? "atualiza as equivalências da matriz" : null,
  ].filter((p): p is string => p !== null);
  return `${maiuscula(listaPorExtenso(verbos))}.`;
}

export function rotuloDoBotao(plano: PlanoSie, atualizar = false): string {
  const acoes = [
    plano.criarMatriz ? "criar matriz" : null,
    plano.periodo && plano.turmasNovas > 0 ? `importar ${plural(plano.turmasNovas, "turma", "turmas")}` : null,
    plano.periodo && atualizar && plano.turmasComMudanca > 0 ? `atualizar ${plural(plano.turmasComMudanca, "turma", "turmas")}` : null,
    plano.atualizaEquivalencias ? "atualizar equivalências" : null,
  ].filter((p): p is string => p !== null);
  return acoes.length ? maiuscula(listaPorExtenso(acoes)) : "Importar";
}

const FRASE_NATUREZA: Record<NaturezaDisciplina, [string, string]> = {
  OBRIGATORIA: ["obrigatória", "obrigatórias"],
  ACE: ["de extensão", "de extensão"],
  PROJETO: ["de projeto de graduação", "de projeto de graduação"],
  ESTAGIO: ["estágio", "estágios"],
  OPTATIVA: ["optativa", "optativas"],
};

export function resumoDaMatriz(m: Pick<PreviaMatriz, "qtdePeriodos" | "disciplinas" | "porNatureza" | "preRequisitos">): string {
  const partes = (Object.keys(FRASE_NATUREZA) as NaturezaDisciplina[])
    .filter((n) => m.porNatureza[n] > 0)
    .map((n) => plural(m.porNatureza[n], ...FRASE_NATUREZA[n]));
  const disciplinas = plural(m.disciplinas.length, "disciplina", "disciplinas");
  return listaPorExtenso([
    plural(m.qtdePeriodos, "período", "períodos"),
    partes.length > 1 ? `${disciplinas} (${listaPorExtenso(partes)})` : disciplinas,
    m.preRequisitos ? plural(m.preRequisitos, "pré-requisito", "pré-requisitos") : "nenhum pré-requisito",
  ]);
}

const horas = (n: number) => `${n.toLocaleString("pt-BR")} h`;

export function textoDaCarga(c: PreviaMatriz["carga"]): string | null {
  const partes = [
    c.total !== null ? `${horas(c.total)} no total` : null,
    c.optativas !== null ? `${horas(c.optativas)} em optativas` : null,
    c.complementares !== null ? `${horas(c.complementares)} em atividades complementares` : null,
  ].filter((p): p is string => p !== null);
  return partes.length ? listaPorExtenso(partes) : null;
}

export function textoDoLimiteSemestre(chMaxima: number | null): string | null {
  return chMaxima ? `Máximo de ${horas(chMaxima)} por semestre.` : null;
}

export const textoDasEquivalencias = (m: Pick<PreviaMatriz, "equivalencias">) => textoDoPlanoDeEquivalencias(m.equivalencias);

export interface GrupoDisciplinas {
  chave: string;
  titulo: string;
  disciplinas: DisciplinaDoCurriculo[];
  totais: string;
}

export function gruposDaMatriz(disciplinas: readonly DisciplinaDoCurriculo[]): GrupoDisciplinas[] {
  const porPeriodo = new Map<number, DisciplinaDoCurriculo[]>();
  const optativas: DisciplinaDoCurriculo[] = [];
  for (const d of disciplinas) {
    if (d.periodo === null) optativas.push(d);
    else porPeriodo.set(d.periodo, [...(porPeriodo.get(d.periodo) ?? []), d]);
  }
  const grupo = (chave: string, titulo: string, ds: DisciplinaDoCurriculo[]): GrupoDisciplinas => ({
    chave,
    titulo,
    disciplinas: ds,
    totais: comPontos([plural(ds.length, "disciplina", "disciplinas"), horas(ds.reduce((n, d) => n + d.cargaHoraria, 0))]),
  });
  return [
    ...[...porPeriodo.entries()].sort(([a], [b]) => a - b).map(([p, ds]) => grupo(`p${p}`, `${p}º período`, ds)),
    ...(optativas.length ? [grupo("optativas", "Optativas", optativas)] : []),
  ];
}

export function detalheDaDisciplina(d: DisciplinaDoCurriculo): string {
  return comPontos([
    cargaComPratica(d),
    d.unidade,
    d.preRequisitos.length ? `${d.preRequisitos.length === 1 ? "Pré-requisito" : "Pré-requisitos"}: ${d.preRequisitos.join(", ")}` : null,
    d.requisitoTexto,
  ]);
}

export const ROTULO_SITUACAO_TURMA: Record<SituacaoTurmaSie, string> = {
  nova: "Nova",
  "ja-existe": "Já na oferta",
  "sem-disciplina": "Fora das matrizes",
  "sem-turma": "Sem código de turma",
};

export type FiltroTurmas = "todas" | "novas" | "ja-existe" | "mudancas" | "fora";

export const FILTROS_TURMAS: FiltroTurmas[] = ["todas", "novas", "ja-existe", "mudancas", "fora"];

export const ROTULO_FILTRO_TURMAS: Record<FiltroTurmas, string> = {
  todas: "Todas",
  novas: "Novas",
  "ja-existe": "Já na oferta",
  mudancas: "Com mudanças",
  fora: "Ficam de fora",
};

function passa(t: TurmaPrevia, f: FiltroTurmas): boolean {
  if (f === "todas") return true;
  if (f === "novas") return t.situacao === "nova";
  if (f === "ja-existe") return t.situacao === "ja-existe";
  if (f === "mudancas") return t.mudancas.length > 0;
  return t.situacao === "sem-disciplina" || t.situacao === "sem-turma";
}

export function contarTurmas(turmas: readonly TurmaPrevia[]): Record<FiltroTurmas, number> {
  return Object.fromEntries(FILTROS_TURMAS.map((f) => [f, turmas.filter((t) => passa(t, f)).length])) as Record<FiltroTurmas, number>;
}

export function filtrarTurmas(turmas: readonly TurmaPrevia[], f: FiltroTurmas): TurmaPrevia[] {
  return turmas.filter((t) => passa(t, f));
}

function equivalenciasGravadas(r: ResultadoSie): string | null {
  if (!r.equivalencias) return null;
  const { novas, informativas } = r.equivalencias;
  const partes = [
    novas ? plural(novas, "equivalência nova", "equivalências novas") : null,
    informativas ? plural(informativas, "linha informativa", "linhas informativas") : null,
  ].filter((p): p is string => p !== null);
  if (partes.length) return `Registrou ${listaPorExtenso(partes)} do currículo.`;
  return r.matriz ? null : "Atualizou as equivalências do currículo.";
}

export function textoDoResultado(r: ResultadoSie): { titulo: string; texto: string } {
  const aulas = (p: NonNullable<ResultadoSie["periodo"]>) =>
    `${plural(p.turmas, "turma", "turmas")} e ${plural(p.horarios, "horário de aula", "horários de aula")}`;
  const periodo = (p: NonNullable<ResultadoSie["periodo"]>) => {
    if (p.criado) return `Criou a oferta ${p.nome}, com ${aulas(p)}.`;
    const atualizou = p.turmasAtualizadas
      ? `Atualizou ${p.turmas ? plural(p.turmasAtualizadas, "turma que já existia", "turmas que já existiam") : `${plural(p.turmasAtualizadas, "turma", "turmas")} da oferta ${p.nome}`}.`
      : null;
    return [p.turmas ? `Adicionou ${aulas(p)} à oferta ${p.nome}.` : null, atualizou].filter(Boolean).join(" ");
  };
  const frases = [
    r.cursoCriado ? `Criou o curso ${r.cursoNome}.` : null,
    r.matriz
      ? `Criou a matriz ${r.matriz.nome}, com ${listaPorExtenso([
          plural(r.matriz.disciplinas, "disciplina", "disciplinas"),
          plural(r.matriz.preRequisitos, "pré-requisito", "pré-requisitos"),
        ])}.`
      : null,
    equivalenciasGravadas(r),
    r.periodo ? periodo(r.periodo) : null,
  ];
  return { titulo: "Importação concluída", texto: frases.filter(Boolean).join(" ") };
}
