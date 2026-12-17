import type { MotivoEquivalenciaDoSie } from "@prisma/client";

import { listaPorExtenso, plural } from "@/lib/contagem";

import type { EquivalenciaDoCurriculo } from "./curriculo";

export interface ItemDoBloco {
  codigo: string;
  nome: string;
}

export interface BlocoDoSie {
  origem: string;
  bloco: string;
  itens: ItemDoBloco[];
}

export interface MatrizCandidata {
  id: string;
  nome: string;
  cursoId: string;
  campus: string | null;
  anoInicio: number;
  publicada: boolean;
  disciplinas: ReadonlyMap<string, string>;
}

export interface OrigemDosBlocos {
  matrizId: string | null;
  campus: string | null;
  /**
   * Matriz em rascunho não ganha equivalência, porque o excluirMatriz recusaria a exclusão depois e a
   * consulta do aluno não filtra o status da matriz.
   */
  publicada: boolean;
  codigos: ReadonlySet<string>;
}

export interface BlocoNovo {
  origem: string;
  bloco: string;
  conjunto: string;
  matrizes: { id: string; nome: string; disciplinaIds: string[] }[];
}

export interface BlocoInformativo {
  origem: string;
  bloco: string;
  conjunto: string;
  motivo: MotivoEquivalenciaDoSie;
  campus: string | null;
  itens: ItemDoBloco[];
}

export interface Classificacao {
  novas: BlocoNovo[];
  informativas: BlocoInformativo[];
  decididas: number;
  semOrigem: number;
}

const emMaiusculas = (codigo: string) => codigo.trim().toUpperCase();

/** Identidade do bloco sem o número dele, para que o relatório possa renumerar sem duplicar nada. */
export function conjuntoDe(codigos: readonly string[]): string {
  return [...new Set(codigos.map(emMaiusculas))].sort().join("+").slice(0, 255);
}

export const chaveDaDecisao = (origem: string, conjunto: string) => `${emMaiusculas(origem)}|${conjunto}`;

export function blocosDoCurriculo(equivalencias: readonly EquivalenciaDoCurriculo[]): BlocoDoSie[] {
  return equivalencias.map((e) => ({
    origem: e.origem,
    bloco: e.bloco,
    itens: e.equivalentes.map((codigo) => ({ codigo, nome: e.nomes[codigo] ?? codigo })),
  }));
}

function normalizarCampus(campus: string): string {
  return campus
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/^campus\s+/i, "")
    .toLowerCase()
    .trim();
}

/** Campus desconhecido não separa os cursos, porque o curso pode ter sido criado sem ele. */
export function mesmoCampus(a: string | null, b: string | null): boolean {
  return !a || !b || normalizarCampus(a) === normalizarCampus(b);
}

function umaPorCurso(matrizes: readonly MatrizCandidata[]): MatrizCandidata[] {
  const ordenadas = [...matrizes].sort(
    (a, b) => Number(b.publicada) - Number(a.publicada) || b.anoInicio - a.anoInicio || a.nome.localeCompare(b.nome, "pt-BR"),
  );
  const vistos = new Set<string>();
  return ordenadas.filter((m) => {
    if (vistos.has(m.cursoId)) return false;
    vistos.add(m.cursoId);
    return true;
  });
}

export function classificarBlocos({
  blocos,
  origem,
  matrizes,
  decisoes,
}: {
  blocos: readonly BlocoDoSie[];
  origem: OrigemDosBlocos;
  matrizes: readonly MatrizCandidata[];
  decisoes: ReadonlySet<string>;
}): Classificacao {
  const novas: BlocoNovo[] = [];
  const informativas: BlocoInformativo[] = [];
  let decididas = 0;
  let semOrigem = 0;
  const vistos = new Set<string>();
  const outras = matrizes.filter((m) => m.id !== origem.matrizId);

  for (const b of blocos) {
    const codigos = [...new Set(b.itens.map((i) => emMaiusculas(i.codigo)))];
    const conjunto = conjuntoDe(codigos);
    const codigoDaOrigem = emMaiusculas(b.origem);
    const chave = chaveDaDecisao(codigoDaOrigem, conjunto);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    if (!origem.codigos.has(codigoDaOrigem)) {
      semOrigem += 1;
      continue;
    }
    if (decisoes.has(chave)) {
      decididas += 1;
      continue;
    }

    const comTodas = outras.filter((m) => codigos.every((c) => m.disciplinas.has(c)));
    const doCampus = comTodas.filter((m) => mesmoCampus(m.campus, origem.campus));
    if (doCampus.length && origem.publicada) {
      novas.push({
        origem: codigoDaOrigem,
        bloco: b.bloco,
        conjunto,
        matrizes: umaPorCurso(doCampus).map((m) => ({
          id: m.id,
          nome: m.nome,
          disciplinaIds: codigos.map((c) => m.disciplinas.get(c)!),
        })),
      });
      continue;
    }
    const motivo: MotivoEquivalenciaDoSie = doCampus.length
      ? "ORIGEM_EM_RASCUNHO"
      : comTodas.length
        ? "OUTRO_CAMPUS"
        : codigos.every((c) => outras.some((m) => m.disciplinas.has(c)))
          ? "MATRIZES_DIFERENTES"
          : "SEM_MATRIZ";
    informativas.push({
      origem: codigoDaOrigem,
      bloco: b.bloco,
      conjunto,
      motivo,
      campus: motivo === "OUTRO_CAMPUS" ? (umaPorCurso(comTodas)[0]?.campus ?? null) : null,
      itens: b.itens.map((i) => ({ codigo: emMaiusculas(i.codigo), nome: i.nome })),
    });
  }
  return { novas, informativas, decididas, semOrigem };
}

export interface ResumoDoPlano {
  novas: number;
  matrizes: string[];
  emRascunho: number;
  semMatriz: number;
  outroCampus: number;
  matrizesDiferentes: number;
  decididas: number;
}

export function resumoDaClassificacao({ novas, informativas, decididas }: Classificacao): ResumoDoPlano {
  const contar = (motivo: MotivoEquivalenciaDoSie) => informativas.filter((l) => l.motivo === motivo).length;
  const matrizes = novas.flatMap((n) => n.matrizes);
  return {
    novas: matrizes.length,
    matrizes: [...new Set(matrizes.map((m) => m.nome))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    emRascunho: contar("ORIGEM_EM_RASCUNHO"),
    semMatriz: contar("SEM_MATRIZ"),
    outroCampus: contar("OUTRO_CAMPUS"),
    matrizesDiferentes: contar("MATRIZES_DIFERENTES"),
    decididas,
  };
}

export const informativasDoResumo = (r: ResumoDoPlano) => r.semMatriz + r.outroCampus + r.matrizesDiferentes;

export function textoDoPlanoDeEquivalencias(r: ResumoDoPlano): string {
  const informativas = informativasDoResumo(r);
  const motivos = [
    r.semMatriz ? `${r.semMatriz} sem matriz cadastrada` : null,
    r.outroCampus ? `${r.outroCampus} de outro campus` : null,
    r.matrizesDiferentes ? `${r.matrizesDiferentes} em matrizes diferentes` : null,
  ].filter((m): m is string => m !== null);
  const frases = [
    r.novas
      ? `${plural(r.novas, "equivalência nova", "equivalências novas")} com ${r.matrizes.length === 1 ? `a matriz ${r.matrizes[0]}` : `as matrizes ${listaPorExtenso(r.matrizes)}`}, ${r.novas === 1 ? "aprovada" : "aprovadas"} como o relatório registra.`
      : null,
    r.emRascunho ? `${plural(r.emRascunho, "equivalência entra", "equivalências entram")} quando a matriz for publicada.` : null,
    informativas ? `${plural(informativas, "fica", "ficam")} só como informação para o aluno: ${listaPorExtenso(motivos)}.` : null,
    r.decididas ? `${plural(r.decididas, "já estava decidida e não muda", "já estavam decididas e não mudam")}.` : null,
  ].filter((f): f is string => f !== null);
  return frases.length ? frases.join(" ") : "O relatório não traz equivalências para esta matriz.";
}
