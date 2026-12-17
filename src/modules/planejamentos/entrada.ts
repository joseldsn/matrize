import type { EscopoEquivalencia, LadoEquivalencia, StatusEquivalencia, StatusPeriodo, TipoEquivalencia } from "@prisma/client";

import { RecursoDuplicado, RecursoNaoEncontrado, RegraDeNegocio } from "@/lib/erros";
import type { TurmaDaSemana } from "@/modules/aluno/semana";

export function conferirSemana<P extends { status: StatusPeriodo }>(periodo: P | null): P {
  if (!periodo) throw new RecursoNaoEncontrado("Oferta");
  if (periodo.status === "RASCUNHO") throw new RegraDeNegocio("Essa oferta ainda não foi publicada pela coordenação.");
  if (periodo.status !== "PUBLICADO") throw new RegraDeNegocio("Só é possível adicionar turmas de ofertas publicadas.");
  return periodo;
}

export interface OfertaNoSemestre {
  periodoLetivoId: string;
  ano: number;
  semestre: number;
}

export function conferirTurmaNaSemana(semana: OfertaNoSemestre, turma: OfertaNoSemestre, equivalenciaId: string | null): void {
  if (turma.periodoLetivoId === semana.periodoLetivoId) return;
  if (!equivalenciaId) throw new RegraDeNegocio("A turma não pertence à oferta do planejamento.");
  if (turma.ano !== semana.ano || turma.semestre !== semana.semestre) {
    throw new RegraDeNegocio("A turma equivalente precisa ser do mesmo ano e semestre da sua semana.");
  }
}

export interface DisciplinaDoLado {
  id: string;
  codigo: string;
  nome: string;
  matrizCurricularId: string;
  matriz: { cursoId: string };
}

export interface ItemDaEquivalencia<D> {
  lado: LadoEquivalencia;
  disciplina: D | null;
}

export interface EquivalenciaLida {
  id: string;
  ativa: boolean;
  status: StatusEquivalencia;
  escopo: EscopoEquivalencia;
  tipo: TipoEquivalencia;
  itens: ReadonlyArray<ItemDaEquivalencia<DisciplinaDoLado>>;
}

export function umaParaUma<D>(itens: ReadonlyArray<ItemDaEquivalencia<D>>): { origem: D; equivalente: D } | null {
  const origem = itens.filter((i) => i.lado === "ORIGEM");
  const equivalente = itens.filter((i) => i.lado === "EQUIVALENTE");
  if (origem.length !== 1 || equivalente.length !== 1) return null;
  const o = origem[0]!.disciplina;
  const e = equivalente[0]!.disciplina;
  return o && e ? { origem: o, equivalente: e } : null;
}

export const equivalenciaVale = (eq: { ativa: boolean; status: StatusEquivalencia; tipo: TipoEquivalencia }) =>
  eq.ativa && eq.status === "APROVADA" && eq.tipo === "TOTAL";

export function conferirEquivalencia(
  eq: EquivalenciaLida | null,
  disciplinaId: string,
  cursoId: string,
): { id: string; origem: DisciplinaDoLado } {
  if (!eq) throw new RecursoNaoEncontrado("Equivalência");
  if (!eq.ativa || eq.status !== "APROVADA") throw new RegraDeNegocio("Esta equivalência não está aprovada.");
  const par = umaParaUma(eq.itens);
  if (
    eq.escopo !== "INTERNA" ||
    eq.tipo !== "TOTAL" ||
    !par ||
    par.equivalente.id !== disciplinaId ||
    par.origem.matriz.cursoId !== cursoId
  ) {
    throw new RegraDeNegocio("Esta equivalência não leva a turma para a sua semana.");
  }
  return { id: eq.id, origem: par.origem };
}

export interface ParDoCurso {
  id: string;
  vale: boolean;
  origem: DisciplinaDoLado;
  equivalente: DisciplinaDoLado;
}

export interface TurmaParaLugar {
  disciplinaId: string;
  matrizCurricularId: string;
  deFora: boolean;
}

export const procuraEquivalencia = (t: TurmaParaLugar, matrizDoAluno: string | null) =>
  t.deFora || (matrizDoAluno !== null && t.matrizCurricularId !== matrizDoAluno);

export interface CandidataAoLugar {
  id: string;
  vale: boolean;
  daMatriz: boolean;
  origem: { codigo: string };
}

const vemAntes = (a: CandidataAoLugar, b: CandidataAoLugar) =>
  (Number(b.vale) - Number(a.vale) ||
    Number(b.daMatriz) - Number(a.daMatriz) ||
    a.origem.codigo.localeCompare(b.origem.codigo, "pt-BR") ||
    a.id.localeCompare(b.id)) < 0;

export function escolherLugar<T>(candidatas: readonly T[], criterio: (t: T) => CandidataAoLugar): T | null {
  let melhor: { t: T; c: CandidataAoLugar } | null = null;
  for (const t of candidatas) {
    const c = criterio(t);
    if (!melhor || vemAntes(c, melhor.c)) melhor = { t, c };
  }
  return melhor?.t ?? null;
}

export interface EquivalenciaParaLugar {
  id: string;
  tipo: string;
  origem: readonly { id: string; codigo: string }[];
  equivalentes: readonly { id: string }[];
}

export function lugaresDaMatriz(
  matriz: readonly { id: string }[],
  equivalencias: readonly EquivalenciaParaLugar[],
): Record<string, string> {
  const daMatriz = new Set(matriz.map((d) => d.id));
  const porEquivalente = new Map<string, Array<{ id: string; origem: { id: string; codigo: string } }>>();
  for (const e of equivalencias) {
    if (e.tipo !== "TOTAL" || e.origem.length !== 1 || e.equivalentes.length !== 1) continue;
    const origem = e.origem[0]!;
    const equivalente = e.equivalentes[0]!;
    if (!daMatriz.has(origem.id) || daMatriz.has(equivalente.id)) continue;
    porEquivalente.set(equivalente.id, [...(porEquivalente.get(equivalente.id) ?? []), { id: e.id, origem }]);
  }
  const lugares: Record<string, string> = {};
  for (const [id, candidatas] of porEquivalente) {
    const melhor = escolherLugar(candidatas, (c) => ({ ...c, vale: true, daMatriz: true }));
    if (melhor) lugares[id] = melhor.origem.id;
  }
  return lugares;
}

export function equivalenciaDaTurma(turma: TurmaParaLugar, pares: readonly ParDoCurso[], matrizDoAluno: string | null): ParDoCurso | null {
  if (!procuraEquivalencia(turma, matrizDoAluno)) return null;
  const daMatriz = (p: ParDoCurso) => p.origem.matrizCurricularId === matrizDoAluno;
  return escolherLugar(
    pares.filter((p) => p.equivalente.id === turma.disciplinaId && (turma.deFora || (p.vale && daMatriz(p)))),
    (p) => ({ id: p.id, vale: p.vale, daMatriz: daMatriz(p), origem: p.origem }),
  );
}

export function lugarNaSemana(
  eq: { equivalenciaId: string; origem: { id: string; codigo: string; nome: string } } | undefined,
  deFora: boolean,
  curso: string,
): Pick<TurmaDaSemana, "equivalente" | "valeComo"> {
  if (!eq) return { equivalente: null, valeComo: null };
  const { id, codigo, nome } = eq.origem;
  return deFora
    ? { equivalente: { equivalenciaId: eq.equivalenciaId, origem: { id, codigo, nome }, curso }, valeComo: null }
    : { equivalente: null, valeComo: { id, codigo, nome } };
}

export interface TurmaNoLugar {
  vinculoId: string;
  ofertaId: string;
  disciplinaId: string;
  nome: string;
  turma: string;
  origem: { id: string; codigo: string } | null;
}

export function conferirLugarNaSemana(
  turmas: readonly TurmaNoLugar[],
  entra: { ofertaId: string; disciplinaId: string; lugar: string },
  saiId: string | null,
): void {
  const outras = turmas.filter((t) => t.vinculoId !== saiId);
  if (outras.some((t) => t.ofertaId === entra.ofertaId)) throw new RecursoDuplicado("Esta turma já está na sua semana.");
  const ocupa = outras.find((t) => t.disciplinaId === entra.disciplinaId || (t.origem?.id ?? t.disciplinaId) === entra.lugar);
  if (!ocupa) return;
  const ja = `"${ocupa.nome}" (Turma ${ocupa.turma})`;
  throw new RegraDeNegocio(
    ocupa.origem
      ? `Você já tem ${ja} no lugar de ${ocupa.origem.codigo}. Troque para esta turma ou remova a outra antes.`
      : `Você já adicionou ${ja}. Troque para esta turma ou remova a outra antes.`,
  );
}
