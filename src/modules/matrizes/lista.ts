import type { StatusMatriz } from "@prisma/client";

import { comPontos, plural } from "@/lib/contagem";
import { dataCurta, diaLocal } from "@/lib/datas";

import { contagemPorTipo } from "./visao";

export type FiltroMatriz = "todas" | "rascunho" | "publicada" | "arquivada";

export const FILTROS_MATRIZ: FiltroMatriz[] = ["todas", "rascunho", "publicada", "arquivada"];

export const ROTULO_FILTRO_MATRIZ: Record<FiltroMatriz, string> = {
  todas: "Todas",
  rascunho: "Rascunho",
  publicada: "Publicada",
  arquivada: "Arquivada",
};

const STATUS_DO_FILTRO: Record<Exclude<FiltroMatriz, "todas">, StatusMatriz> = {
  rascunho: "RASCUNHO",
  publicada: "PUBLICADA",
  arquivada: "ARQUIVADA",
};

export function lerFiltroMatriz(valor: string | null | undefined): FiltroMatriz {
  const v = (valor ?? "").toLowerCase();
  return FILTROS_MATRIZ.includes(v as FiltroMatriz) ? (v as FiltroMatriz) : "todas";
}

export function statusDoFiltroMatriz(f: FiltroMatriz): StatusMatriz | undefined {
  return f === "todas" ? undefined : STATUS_DO_FILTRO[f];
}

export function contarMatrizesPorStatus(matrizes: ReadonlyArray<{ status: StatusMatriz }>): Record<FiltroMatriz, number> {
  const r: Record<FiltroMatriz, number> = { todas: 0, rascunho: 0, publicada: 0, arquivada: 0 };
  for (const m of matrizes) {
    r.todas += 1;
    if (m.status === "RASCUNHO") r.rascunho += 1;
    else if (m.status === "PUBLICADA") r.publicada += 1;
    else r.arquivada += 1;
  }
  return r;
}

export function opcoesDeCursoAdmin(
  cursos: ReadonlyArray<{ id: string; nome: string; ativo: boolean; universidadeSigla: string }>,
): Array<{ valor: string; rotulo: string }> {
  return cursos.map((c) => ({ valor: c.id, rotulo: `${c.universidadeSigla} · ${c.nome}${c.ativo ? "" : " (inativo)"}` }));
}

export function metaDaMatriz(m: { periodos: number; obrigatorias: number; optativas: number; horas: number }): string {
  return comPontos([
    plural(m.periodos, "período", "períodos"),
    contagemPorTipo(m.obrigatorias, m.optativas),
    `${m.horas.toLocaleString("pt-BR")} h`,
  ]);
}

function diaMes(d: Date, hoje: Date): string {
  const completa = dataCurta(d);
  return diaLocal(d).slice(0, 4) === diaLocal(hoje).slice(0, 4) ? completa.slice(0, 5) : completa;
}

export interface DatasMatriz {
  status: StatusMatriz;
  alteradaEm: Date;
  publicadaEm: Date | null;
  arquivadaEm: Date | null;
}

export function dataDaMatriz(m: DatasMatriz, hoje: Date): string {
  if (m.status === "RASCUNHO") return `alterada em ${diaMes(m.alteradaEm, hoje)}`;
  const desde = m.status === "PUBLICADA" ? m.publicadaEm : m.arquivadaEm;
  return desde ? `desde ${dataCurta(desde)}` : `alterada em ${diaMes(m.alteradaEm, hoje)}`;
}

export function textoDaFaixa(m: { status: StatusMatriz; publicadaEm: Date | null; arquivadaEm: Date | null }): string {
  if (m.status === "RASCUNHO") return "Rascunho: os alunos ainda não veem esta matriz.";
  if (m.status === "PUBLICADA") {
    const quando = m.publicadaEm ? `Publicada em ${dataCurta(m.publicadaEm)}.` : "Publicada.";
    return `${quando} Os alunos veem esta matriz. Nas disciplinas, só nome, período, cor, ementa e a divisão entre teórica e prática podem mudar.`;
  }
  const quando = m.arquivadaEm ? `Arquivada em ${dataCurta(m.arquivadaEm)}.` : "Arquivada.";
  return `${quando} Somente leitura.`;
}

export function sugestaoNovaVersao(
  m: { nome: string },
  anosOcupados: readonly number[],
  anoAtual: number,
): { nome: string; ano: number } {
  const ocupados = new Set(anosOcupados);
  let ano = anoAtual;
  while (ocupados.has(ano) && ano < anoAtual + 10) ano += 1;
  return { nome: `${m.nome} (cópia)`, ano };
}
