import type { Role, StatusPeriodo } from "@prisma/client";

import { AcessoNegado, RecursoDuplicado, RegraDeNegocio, type ErroDominio } from "@/lib/erros";
import { escopoSoDoCurso } from "@/modules/aluno/onde-mais-cursar";
import { saldoDeVagas, vagasParaOAluno } from "@/modules/ofertas/visao";

import { textoDaRecusa } from "./visao";

export const MOTIVOS_RECUSA_FILA = [
  "NAO_E_ALUNO",
  "CONTA_INATIVA",
  "JA_NA_FILA",
  "OFERTA_ARQUIVADA",
  "OFERTA_NAO_PUBLICADA",
  "TURMA_INATIVA",
  "SEM_CURSO_NO_PERFIL",
  "OUTRA_UNIVERSIDADE",
  "SO_ALUNOS_DO_CURSO",
  "VAGAS_SEM_DATA",
  "VAGAS_NAO_INFORMADAS",
  "TURMA_COM_VAGAS",
] as const;

export type MotivoRecusaFila = (typeof MOTIVOS_RECUSA_FILA)[number];

export interface AlunoDaFila {
  role: Role;
  ativo: boolean;
  cursoAtualId: string | null;
  universidadeId: string | null;
}

export interface TurmaDaFila {
  ativa: boolean;
  vagas: number | null;
  vagasOcupadas: number | null;
  escopoMatricula: string | null;
  periodoLetivo: { status: StatusPeriodo; vagasAtualizadasEm: Date | null; cursoId: string; curso: { universidadeId: string } };
}

export type EntradaNaFilaPermitida = { pode: true } | { pode: false; motivo: MotivoRecusaFila };

const recusa = (motivo: MotivoRecusaFila): EntradaNaFilaPermitida => ({ pode: false, motivo });

function saldoParaOAluno(turma: Pick<TurmaDaFila, "vagas" | "vagasOcupadas" | "periodoLetivo">) {
  const { vagas, vagasOcupadas } = vagasParaOAluno(turma, turma.periodoLetivo);
  return saldoDeVagas(vagas, vagasOcupadas);
}

export function cheiaParaOAluno(turma: Pick<TurmaDaFila, "vagas" | "vagasOcupadas" | "periodoLetivo">): boolean {
  return saldoParaOAluno(turma)?.cheia === true;
}

export function podeEntrarNaFila(aluno: AlunoDaFila, turma: TurmaDaFila, jaNaFila: boolean): EntradaNaFilaPermitida {
  if (aluno.role !== "ALUNO") return recusa("NAO_E_ALUNO");
  if (!aluno.ativo) return recusa("CONTA_INATIVA");
  if (jaNaFila) return recusa("JA_NA_FILA");
  const oferta = turma.periodoLetivo;
  if (oferta.status === "ARQUIVADO") return recusa("OFERTA_ARQUIVADA");
  if (oferta.status !== "PUBLICADO") return recusa("OFERTA_NAO_PUBLICADA");
  if (!turma.ativa) return recusa("TURMA_INATIVA");
  if (!aluno.universidadeId) return recusa("SEM_CURSO_NO_PERFIL");
  if (aluno.universidadeId !== oferta.curso.universidadeId) return recusa("OUTRA_UNIVERSIDADE");
  if (escopoSoDoCurso(turma.escopoMatricula)) {
    if (aluno.cursoAtualId !== oferta.cursoId) return recusa("SO_ALUNOS_DO_CURSO");
  }
  const saldo = saldoParaOAluno(turma);
  if (!saldo) return recusa(oferta.vagasAtualizadasEm ? "VAGAS_NAO_INFORMADAS" : "VAGAS_SEM_DATA");
  if (!saldo.cheia) return recusa("TURMA_COM_VAGAS");
  return { pode: true };
}

export function erroDaRecusa(motivo: MotivoRecusaFila, curso?: string): ErroDominio {
  if (motivo === "JA_NA_FILA") return new RecursoDuplicado(textoDaRecusa(motivo));
  if (motivo === "NAO_E_ALUNO" || motivo === "CONTA_INATIVA") return new AcessoNegado();
  return new RegraDeNegocio(textoDaRecusa(motivo, curso));
}

export interface EntradaOrdenavel {
  id: string;
  criadoEm: Date;
}

export interface PosicaoNaFila {
  posicao: number;
  total: number;
}

export function compararChegada(a: EntradaOrdenavel, b: EntradaOrdenavel): number {
  const tempo = a.criadoEm.getTime() - b.criadoEm.getTime();
  if (tempo !== 0) return tempo;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function numerarFila<T extends EntradaOrdenavel>(entradas: readonly T[]): Array<T & { posicao: number }> {
  return [...entradas].sort(compararChegada).map((e, i) => ({ ...e, posicao: i + 1 }));
}

export function posicaoNaFila(entradas: readonly EntradaOrdenavel[], entradaId: string): PosicaoNaFila | null {
  const minha = entradas.find((e) => e.id === entradaId);
  if (!minha) return null;
  const antes = entradas.filter((e) => compararChegada(e, minha) < 0).length;
  return { posicao: antes + 1, total: entradas.length };
}

export interface EntradaDaTurma extends EntradaOrdenavel {
  ofertaId: string;
  oferta?: TurmaOrdenavel;
}

export interface FilaAgrupada<T extends EntradaDaTurma> {
  ofertaId: string;
  oferta: T["oferta"];
  entradas: Array<T & { posicao: number }>;
}

export function agruparPorTurma<T extends EntradaDaTurma>(entradas: readonly T[]): Array<FilaAgrupada<T>> {
  const porTurma = new Map<string, T[]>();
  for (const e of entradas) {
    const fila = porTurma.get(e.ofertaId);
    if (fila) fila.push(e);
    else porTurma.set(e.ofertaId, [e]);
  }
  return [...porTurma]
    .map(([ofertaId, fila]): FilaAgrupada<T> => ({ ofertaId, oferta: fila[0]!.oferta, entradas: numerarFila(fila) }))
    .sort((a, b) => (a.oferta && b.oferta ? compararTurmas(a.oferta, b.oferta) : 0));
}

export function posicoesNasFilas(entradas: ReadonlyArray<EntradaOrdenavel & { ofertaId: string }>): Map<string, PosicaoNaFila> {
  const posicoes = new Map<string, PosicaoNaFila>();
  const chegadas = entradas.map(({ id, ofertaId, criadoEm }) => ({ id, ofertaId, criadoEm }));
  for (const fila of agruparPorTurma<EntradaDaTurma>(chegadas)) {
    for (const e of fila.entradas) posicoes.set(e.id, { posicao: e.posicao, total: fila.entradas.length });
  }
  return posicoes;
}

export interface TurmaOrdenavel {
  turma: string;
  disciplina: { codigo: string };
}

export function compararTurmas(a: TurmaOrdenavel, b: TurmaOrdenavel): number {
  return a.disciplina.codigo.localeCompare(b.disciplina.codigo, "pt-BR") || a.turma.localeCompare(b.turma, "pt-BR", { numeric: true });
}

export function compararFilasDoAluno(
  a: TurmaOrdenavel & { periodo: { ano: number; semestre: number } },
  b: TurmaOrdenavel & { periodo: { ano: number; semestre: number } },
): number {
  return b.periodo.ano - a.periodo.ano || b.periodo.semestre - a.periodo.semestre || compararTurmas(a, b);
}
