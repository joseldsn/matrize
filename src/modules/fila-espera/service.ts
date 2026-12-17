// As regras são conferidas aqui com o banco, sem confiar no que a tela mostrou. A chave única
// (turma, aluno) segura dois pedidos ao mesmo tempo, e o segundo recebe RecursoDuplicado. Se as vagas
// ou a oferta mudam depois da entrada, ela continua valendo, porque valia quando foi feita; a exceção
// é a conta desativada no meio do pedido. Sair sem estar na fila não faz nada, como num clique duplo
// ou em duas abas. A auditoria guarda a turma e a hora de chegada, nunca nome nem email.
import { Prisma } from "@prisma/client";

import { auditar } from "@/lib/auditoria";
import { db } from "@/lib/db";
import { AcessoNegado, RecursoNaoEncontrado } from "@/lib/erros";

import { erroDaRecusa, podeEntrarNaFila, posicaoNaFila, type PosicaoNaFila } from "./regras";
import { paraAlunoDaFila, SELECAO_ALUNO_DA_FILA, SELECAO_TURMA_DA_FILA } from "./selecoes";

const SELECAO_SAIDA = {
  id: true,
  ofertaId: true,
  criadoEm: true,
  oferta: { select: { turma: true, disciplina: { select: { codigo: true } }, periodoLetivo: { select: { cursoId: true } } } },
} satisfies Prisma.FilaEsperaSelect;

type TurmaDaAuditoria = { turma: string; disciplina: { codigo: string } };

const valoresDaTurma = (ofertaId: string, t: TurmaDaAuditoria) => ({
  ofertaId,
  codigo: t.disciplina.codigo,
  turma: t.turma,
});

const valoresDaSaida = (ofertaId: string, t: TurmaDaAuditoria, entrouEm: Date) => ({ ...valoresDaTurma(ofertaId, t), entrouEm });

export async function entrar(alunoId: string, ofertaId: string): Promise<{ entradaId: string; lugar: PosicaoNaFila | null }> {
  const [turma, aluno, existente] = await Promise.all([
    db.ofertaDisciplina.findUnique({ where: { id: ofertaId }, select: SELECAO_TURMA_DA_FILA }),
    db.usuario.findUnique({ where: { id: alunoId }, select: SELECAO_ALUNO_DA_FILA }),
    db.filaEspera.findUnique({ where: { ofertaId_alunoId: { ofertaId, alunoId } }, select: { id: true } }),
  ]);
  if (!turma) throw new RecursoNaoEncontrado("Turma");
  if (!aluno) throw new AcessoNegado();
  const regra = podeEntrarNaFila(paraAlunoDaFila(aluno), turma, existente !== null);
  if (!regra.pode) throw erroDaRecusa(regra.motivo, turma.periodoLetivo.curso.nome);

  let entrada: { id: string; criadoEm: Date };
  try {
    entrada = await db.filaEspera.create({ data: { ofertaId, alunoId }, select: { id: true, criadoEm: true } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw erroDaRecusa("JA_NA_FILA");
    throw e;
  }
  const entradaId = entrada.id;
  const registro = { usuarioId: alunoId, entidade: "FilaEspera", entidadeId: entradaId, cursoId: turma.periodoLetivo.cursoId };
  await auditar({ ...registro, acao: "fila.entrar", depois: valoresDaTurma(ofertaId, turma) });
  const conta = await db.usuario.findUnique({ where: { id: alunoId }, select: { ativo: true } });
  if (!conta?.ativo) {
    const { count } = await db.filaEspera.deleteMany({ where: { id: entradaId } });
    if (count === 1) {
      await auditar({ ...registro, acao: "fila.sair_conta_desativada", antes: valoresDaSaida(ofertaId, turma, entrada.criadoEm) });
    }
    throw erroDaRecusa("CONTA_INATIVA");
  }
  let lugar: PosicaoNaFila | null = null;
  try {
    const fila = await db.filaEspera.findMany({ where: { ofertaId }, select: { id: true, criadoEm: true } });
    lugar = posicaoNaFila(fila, entradaId);
  } catch (e) {
    // A entrada já foi gravada e auditada, então continua valendo mesmo sem a posição lida agora.
    console.error("[fila] entrada gravada, posição não lida", e);
  }
  return { entradaId, lugar };
}

export async function sair(alunoId: string, ofertaId: string): Promise<{ saiu: boolean }> {
  const entrada = await db.filaEspera.findUnique({
    where: { ofertaId_alunoId: { ofertaId, alunoId } },
    select: SELECAO_SAIDA,
  });
  if (!entrada) return { saiu: false };
  // O deleteMany não falha se outro pedido apagou antes, e só quem apagou de fato grava a auditoria.
  const { count } = await db.filaEspera.deleteMany({ where: { id: entrada.id } });
  if (count === 0) return { saiu: false };
  await auditar({
    usuarioId: alunoId,
    acao: "fila.sair",
    entidade: "FilaEspera",
    entidadeId: entrada.id,
    cursoId: entrada.oferta.periodoLetivo.cursoId,
    antes: valoresDaSaida(entrada.ofertaId, entrada.oferta, entrada.criadoEm),
  });
  return { saiu: true };
}

export async function removerFilasDoAluno(alunoId: string): Promise<{ removidas: number }> {
  const entradas = await db.filaEspera.findMany({ where: { alunoId }, select: SELECAO_SAIDA });
  const apagadas = await Promise.all(
    entradas.map(async (e) => {
      const { count } = await db.filaEspera.deleteMany({ where: { id: e.id } });
      if (count !== 1) return false;
      await auditar({
        usuarioId: alunoId,
        acao: "fila.sair_conta_desativada",
        entidade: "FilaEspera",
        entidadeId: e.id,
        cursoId: e.oferta.periodoLetivo.cursoId,
        antes: valoresDaSaida(e.ofertaId, e.oferta, e.criadoEm),
      });
      return true;
    }),
  );
  return { removidas: apagadas.filter(Boolean).length };
}
