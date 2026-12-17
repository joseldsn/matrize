import type { StatusPeriodo } from "@prisma/client";

import { comPontos, listaPorExtenso, plural } from "@/lib/contagem";
import { dataCurta, diaLocal } from "@/lib/datas";

export type FiltroPeriodo = "todos" | "rascunho" | "publicado" | "arquivado";

export const FILTROS_PERIODO: FiltroPeriodo[] = ["todos", "rascunho", "publicado", "arquivado"];

export const ROTULO_FILTRO_PERIODO: Record<FiltroPeriodo, string> = {
  todos: "Todas",
  rascunho: "Rascunho",
  publicado: "Publicada",
  arquivado: "Arquivada",
};

const STATUS_DO_FILTRO: Record<Exclude<FiltroPeriodo, "todos">, StatusPeriodo> = {
  rascunho: "RASCUNHO",
  publicado: "PUBLICADO",
  arquivado: "ARQUIVADO",
};

export function lerFiltroPeriodo(valor: string | null | undefined): FiltroPeriodo {
  const v = (valor ?? "").toLowerCase();
  return FILTROS_PERIODO.includes(v as FiltroPeriodo) ? (v as FiltroPeriodo) : "todos";
}

export function statusDoFiltroPeriodo(f: FiltroPeriodo): StatusPeriodo | undefined {
  return f === "todos" ? undefined : STATUS_DO_FILTRO[f];
}

export function contarPeriodosPorStatus(periodos: ReadonlyArray<{ status: StatusPeriodo }>): Record<FiltroPeriodo, number> {
  const r: Record<FiltroPeriodo, number> = { todos: 0, rascunho: 0, publicado: 0, arquivado: 0 };
  for (const p of periodos) {
    r.todos += 1;
    if (p.status === "RASCUNHO") r.rascunho += 1;
    else if (p.status === "PUBLICADO") r.publicado += 1;
    else r.arquivado += 1;
  }
  return r;
}

export function ofertasDoPeriodo(n: number): string {
  return n === 0 ? "Nenhuma turma" : plural(n, "turma", "turmas");
}

export function totaisDoPeriodo(ofertas: number, ativas: number): string {
  if (ofertas === 0) return "Nenhuma turma";
  return comPontos([plural(ofertas, "turma", "turmas"), ativas === ofertas ? null : plural(ativas, "ativa", "ativas")]);
}

function diaMes(d: Date, hoje: Date): string {
  const completa = dataCurta(d);
  return diaLocal(d).slice(0, 4) === diaLocal(hoje).slice(0, 4) ? completa.slice(0, 5) : completa;
}

export interface DatasPeriodo {
  status: StatusPeriodo;
  criadoEm: Date;
  alteradoEm: Date;
  publicadoEm: Date | null;
  arquivadoEm: Date | null;
}

const MESMA_CRIACAO_MS = 60_000;

export function dataDoPeriodo(p: DatasPeriodo, hoje: Date): string {
  if (p.status !== "RASCUNHO") {
    const desde = p.status === "PUBLICADO" ? p.publicadoEm : p.arquivadoEm;
    if (desde) return `desde ${dataCurta(desde)}`;
  }
  return p.alteradoEm.getTime() - p.criadoEm.getTime() < MESMA_CRIACAO_MS
    ? `criada em ${diaMes(p.criadoEm, hoje)}`
    : `alterada em ${diaMes(p.alteradoEm, hoje)}`;
}

export function textoDaFaixaPeriodo(p: {
  status: StatusPeriodo;
  ofertasAtivas: number;
  arquivadoEm: Date | null;
}): string | null {
  if (p.status === "RASCUNHO") {
    const ativas = p.ofertasAtivas === 0 ? "Nenhuma turma ativa." : `${plural(p.ofertasAtivas, "turma ativa", "turmas ativas")}.`;
    return `Rascunho: os alunos ainda não veem esta oferta. ${ativas}`;
  }
  if (p.status === "ARQUIVADO") {
    const quando = p.arquivadoEm ? `Arquivada em ${dataCurta(p.arquivadoEm)}.` : "Arquivada.";
    return `${quando} Somente leitura: os alunos consultam como histórico.`;
  }
  return null;
}

export interface ResumoPublicacaoPeriodo {
  recusa: string | null;
  consequencias: string[];
}

export function recusaPorMatrizEmRascunho(matrizes: readonly string[]): string | null {
  if (matrizes.length === 0) return null;
  const quais = matrizes.length === 1 ? `a matriz ${matrizes[0]}` : `as matrizes ${listaPorExtenso([...matrizes])}`;
  return `Publique ${quais} antes: há turmas com disciplinas ${matrizes.length === 1 ? "dela" : "delas"}.`;
}

export function resumirPublicacaoPeriodo(d: {
  status: StatusPeriodo;
  ofertasAtivas: number;
  conflitos: number;
  matrizesEmRascunho?: readonly string[];
}): ResumoPublicacaoPeriodo {
  if (d.status === "PUBLICADO") return { recusa: "A oferta já está publicada.", consequencias: [] };
  if (d.status === "ARQUIVADO") return { recusa: "Oferta arquivada não volta a ser publicada.", consequencias: [] };
  if (d.ofertasAtivas === 0) {
    return { recusa: "Adicione ao menos uma turma ativa antes de publicar.", consequencias: [] };
  }
  const recusaMatriz = recusaPorMatrizEmRascunho(d.matrizesEmRascunho ?? []);
  if (recusaMatriz) return { recusa: recusaMatriz, consequencias: [] };
  return {
    recusa: null,
    consequencias: [
      "alunos passam a ver as turmas e podem planejar",
      plural(d.ofertasAtivas, "turma ativa", "turmas ativas"),
      d.conflitos > 0
        ? `${plural(d.conflitos, "conflito de sala ou professor", "conflitos de sala ou professor")} (não impedem publicar)`
        : "nenhum conflito de sala ou professor",
    ],
  };
}

export const CONSEQUENCIAS_ARQUIVAR_PERIODO = [
  "a oferta fica somente leitura, e não dá para desfazer",
  "os alunos continuam consultando a oferta como histórico, mas não incluem mais turmas no planejamento",
];

export function textoDaDuplicacao(origem: { cursoNome: string; ofertasAtivas: number }): string {
  const ofertas =
    origem.ofertasAtivas === 0
      ? "sem turmas (a origem não tem turma ativa)"
      : origem.ofertasAtivas === 1
        ? "com a turma ativa e os horários dela"
        : `com as ${origem.ofertasAtivas.toLocaleString("pt-BR")} turmas ativas e os horários delas`;
  return `Cria um rascunho em ${origem.cursoNome} ${ofertas}. Vagas, matriculados e turmas inativas não são copiados.`;
}

export function sugestaoDuplicacao(
  origem: { ano: number; semestre: number },
  ocupados: ReadonlyArray<{ ano: number; semestre: number }>,
): { nome: string; ano: number; semestre: 1 | 2 } {
  const usado = new Set(ocupados.map((o) => `${o.ano}/${o.semestre}`));
  let ano = origem.ano;
  let semestre = origem.semestre;
  for (let i = 0; i < 20; i++) {
    if (semestre === 1) semestre = 2;
    else {
      semestre = 1;
      ano += 1;
    }
    if (!usado.has(`${ano}/${semestre}`)) break;
  }
  const s = semestre === 1 ? 1 : 2;
  return { nome: `${ano}/${s}`, ano, semestre: s };
}
