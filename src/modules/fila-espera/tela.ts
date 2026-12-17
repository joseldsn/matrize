import { db } from "@/lib/db";

import { cheiaParaOAluno, podeEntrarNaFila, posicoesNasFilas, type AlunoDaFila, type PosicaoNaFila, type TurmaDaFila } from "./regras";
import { paraAlunoDaFila, SELECAO_ALUNO_DA_FILA, SELECAO_TURMA_DA_FILA } from "./selecoes";
import { avisoDePrivacidade, textoDaRecusa } from "./visao";

export type FilaNaTurma =
  | { estado: "na-fila"; posicao: number; total: number }
  | { estado: "pode-entrar"; aviso: string }
  | { estado: "recusada"; motivo: string };

export function estadoDaFila(aluno: AlunoDaFila, turma: TurmaDaFila, cursoNome: string, lugar: PosicaoNaFila | null): FilaNaTurma | null {
  if (lugar) return { estado: "na-fila", posicao: lugar.posicao, total: lugar.total };
  if (!cheiaParaOAluno(turma)) return null;
  const regra = podeEntrarNaFila(aluno, turma, false);
  if (regra.pode) return { estado: "pode-entrar", aviso: avisoDePrivacidade(cursoNome) };
  return { estado: "recusada", motivo: textoDaRecusa(regra.motivo, cursoNome) };
}

export async function filasParaATela(alunoId: string, ofertaIds: readonly string[]): Promise<Record<string, FilaNaTurma>> {
  if (ofertaIds.length === 0) return {};
  const [usuario, turmas, entradas] = await Promise.all([
    db.usuario.findUnique({ where: { id: alunoId }, select: SELECAO_ALUNO_DA_FILA }),
    db.ofertaDisciplina.findMany({ where: { id: { in: [...ofertaIds] } }, select: { id: true, ...SELECAO_TURMA_DA_FILA } }),
    db.filaEspera.findMany({ where: { ofertaId: { in: [...ofertaIds] } }, select: { id: true, ofertaId: true, criadoEm: true, alunoId: true } }),
  ]);
  if (!usuario || usuario.role !== "ALUNO") return {};
  const aluno = paraAlunoDaFila(usuario);
  const posicoes = posicoesNasFilas(entradas);
  const minhas = new Map(entradas.filter((e) => e.alunoId === alunoId).map((e) => [e.ofertaId, e.id]));
  const filas: Record<string, FilaNaTurma> = {};
  for (const t of turmas) {
    const entradaId = minhas.get(t.id);
    const lugar = entradaId ? (posicoes.get(entradaId) ?? null) : null;
    const estado = estadoDaFila(aluno, t, t.periodoLetivo.curso.nome, lugar);
    if (estado) filas[t.id] = estado;
  }
  return filas;
}
