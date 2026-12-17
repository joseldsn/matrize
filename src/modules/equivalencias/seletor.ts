import { comPontos } from "@/lib/contagem";
import { normalizarBusca } from "@/lib/busca";

export const LIMITE_POR_LADO = 20;

export type LadoEquivalencia = "origem" | "equivalente";

export interface MatrizDoSeletor {
  id: string;
  cursoId: string;
  cursoNome: string;
  nome: string;
  anoInicio: number;
}

export interface DisciplinaDoSeletor {
  id: string;
  matrizId: string;
  codigo: string;
  nome: string;
  horas: number;
  periodo: number | null;
  optativa: boolean;
}

export interface EscolhaEquivalencia {
  origem: readonly string[];
  equivalente: readonly string[];
}

export interface OpcaoDoSeletor {
  disciplina: DisciplinaDoSeletor;
  marcada: boolean;
  motivo: string | null;
}

export interface GrupoDoSeletor {
  matriz: MatrizDoSeletor;
  opcoes: OpcaoDoSeletor[];
}

export interface FiltroDoSeletor {
  busca?: string;
  cursoId?: string;
  matrizId?: string;
}

const OUTRO: Record<LadoEquivalencia, LadoEquivalencia> = { origem: "equivalente", equivalente: "origem" };

export function matrizDoLado(ids: readonly string[], porId: ReadonlyMap<string, DisciplinaDoSeletor>): string | null {
  for (const id of ids) {
    const d = porId.get(id);
    if (d) return d.matrizId;
  }
  return null;
}

export function motivoIndisponivel(
  d: DisciplinaDoSeletor,
  lado: LadoEquivalencia,
  escolha: EscolhaEquivalencia,
  porId: ReadonlyMap<string, DisciplinaDoSeletor>,
  matrizes: ReadonlyMap<string, MatrizDoSeletor>,
): string | null {
  if (escolha[lado].includes(d.id)) return null;
  if (escolha[OUTRO[lado]].includes(d.id)) return "Já está no outro lado";
  const nome = (id: string) => matrizes.get(id)?.nome ?? "outra matriz";
  const doLado = matrizDoLado(escolha[lado], porId);
  if (doLado && doLado !== d.matrizId) return `Este lado já usa ${nome(doLado)}`;
  const doOutro = matrizDoLado(escolha[OUTRO[lado]], porId);
  if (doOutro && doOutro === d.matrizId) return `${nome(doOutro)} já está no outro lado`;
  if (escolha[lado].length >= LIMITE_POR_LADO) return `Limite de ${LIMITE_POR_LADO} por lado`;
  return null;
}

export function metaDaDisciplina(d: Pick<DisciplinaDoSeletor, "periodo" | "optativa">): string {
  return comPontos([d.periodo ? `${d.periodo}º período` : null, d.optativa ? "Optativa" : "Obrigatória"]);
}

const porPeriodoECodigo = (a: DisciplinaDoSeletor, b: DisciplinaDoSeletor) =>
  (a.periodo ?? 99) - (b.periodo ?? 99) || a.codigo.localeCompare(b.codigo, "pt-BR");

export function compararMatrizes(
  a: Pick<MatrizDoSeletor, "cursoNome" | "anoInicio" | "nome">,
  b: Pick<MatrizDoSeletor, "cursoNome" | "anoInicio" | "nome">,
): number {
  return a.cursoNome.localeCompare(b.cursoNome, "pt-BR") || b.anoInicio - a.anoInicio || a.nome.localeCompare(b.nome, "pt-BR");
}

export function opcoesDoSeletor({
  lado,
  escolha,
  disciplinas,
  matrizes,
  filtro = {},
  cursosPermitidos,
}: {
  lado: LadoEquivalencia;
  escolha: EscolhaEquivalencia;
  disciplinas: readonly DisciplinaDoSeletor[];
  matrizes: readonly MatrizDoSeletor[];
  filtro?: FiltroDoSeletor;
  cursosPermitidos?: readonly string[];
}): GrupoDoSeletor[] {
  const porId = new Map(disciplinas.map((d) => [d.id, d]));
  const matrizPorId = new Map(matrizes.map((m) => [m.id, m]));
  const permitidos = cursosPermitidos ? new Set(cursosPermitidos) : null;
  const termo = normalizarBusca(filtro.busca ?? "");
  const visiveis = matrizes
    .filter((m) => !permitidos || permitidos.has(m.cursoId))
    .filter((m) => !filtro.cursoId || m.cursoId === filtro.cursoId)
    .filter((m) => !filtro.matrizId || m.id === filtro.matrizId)
    .sort(compararMatrizes);

  return visiveis
    .map((matriz) => ({
      matriz,
      opcoes: disciplinas
        .filter((d) => d.matrizId === matriz.id)
        .filter((d) => !termo || normalizarBusca(`${d.codigo} ${d.nome}`).includes(termo))
        .sort(porPeriodoECodigo)
        .map((d) => ({
          disciplina: d,
          marcada: escolha[lado].includes(d.id),
          motivo: motivoIndisponivel(d, lado, escolha, porId, matrizPorId),
        })),
    }))
    .filter((g) => g.opcoes.length > 0);
}

export function alternarNaEscolha(
  escolha: EscolhaEquivalencia,
  lado: LadoEquivalencia,
  d: DisciplinaDoSeletor,
  porId: ReadonlyMap<string, DisciplinaDoSeletor>,
  matrizes: ReadonlyMap<string, MatrizDoSeletor>,
): EscolhaEquivalencia {
  const atual = escolha[lado];
  if (atual.includes(d.id)) return { ...escolha, [lado]: atual.filter((id) => id !== d.id) };
  if (motivoIndisponivel(d, lado, escolha, porId, matrizes)) return escolha;
  return { ...escolha, [lado]: [...atual, d.id] };
}
