// Disciplina sem registro é PENDENTE. Esse status não é gravado, e voltar a ele apaga o registro.

import { StatusHistorico, type HistoricoAlunoDisciplina } from "@prisma/client";

import { db } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { RecursoNaoEncontrado } from "@/lib/erros";
import type { HistoricoInput } from "./schemas";

export interface ValoresRegistro {
  status: StatusHistorico;
  nota: number | null;
  frequencia: number | null;
  periodoCursado: string | null;
}

function valoresDo(r: HistoricoAlunoDisciplina): ValoresRegistro {
  return {
    status: r.status,
    nota: r.nota === null ? null : Number(r.nota),
    frequencia: r.frequencia,
    periodoCursado: r.periodoCursado,
  };
}

function paraAuditoria(disciplinaId: string, v: ValoresRegistro) {
  return {
    disciplinaId,
    status: v.status,
    nota: v.nota === null ? null : v.nota.toLocaleString("pt-BR"),
    frequencia: v.frequencia,
    periodoCursado: v.periodoCursado,
  };
}

export async function aplicarStatusHistorico(
  alunoId: string,
  disciplinaId: string,
  dados: HistoricoInput,
): Promise<HistoricoAlunoDisciplina | null> {
  const disciplina = await db.disciplina.findUnique({ where: { id: disciplinaId } });
  if (!disciplina) throw new RecursoNaoEncontrado("Disciplina");

  const existente = await db.historicoAlunoDisciplina.findUnique({
    where: { alunoId_disciplinaId: { alunoId, disciplinaId } },
  });

  if (dados.status === StatusHistorico.PENDENTE) {
    if (existente) {
      await db.historicoAlunoDisciplina.delete({ where: { id: existente.id } });
      await auditar({
        usuarioId: alunoId,
        acao: "historico.limpar",
        entidade: "HistoricoAlunoDisciplina",
        entidadeId: existente.id,
        antes: paraAuditoria(disciplinaId, valoresDo(existente)),
      });
    }
    return null;
  }

  // Em CURSANDO, nota e frequência não fazem sentido e são ignoradas.
  const sanitizado =
    dados.status === StatusHistorico.CURSANDO
      ? { ...dados, nota: null, frequencia: null }
      : dados;

  const registro = await db.historicoAlunoDisciplina.upsert({
    where: { alunoId_disciplinaId: { alunoId, disciplinaId } },
    create: {
      alunoId,
      disciplinaId,
      status: sanitizado.status,
      nota: sanitizado.nota ?? null,
      frequencia: sanitizado.frequencia ?? null,
      periodoCursado: sanitizado.periodoCursado ?? null,
    },
    update: {
      status: sanitizado.status,
      nota: sanitizado.nota ?? null,
      frequencia: sanitizado.frequencia ?? null,
      periodoCursado: sanitizado.periodoCursado ?? null,
      ...(existente && existente.status !== sanitizado.status ? { situacaoDocumento: null } : {}),
    },
  });
  await auditar({
    usuarioId: alunoId,
    acao: "historico.aplicar_status",
    entidade: "HistoricoAlunoDisciplina",
    entidadeId: registro.id,
    antes: existente ? paraAuditoria(disciplinaId, valoresDo(existente)) : undefined,
    depois: paraAuditoria(disciplinaId, valoresDo(registro)),
  });
  return registro;
}

export async function removerRegistroHistorico(
  alunoId: string,
  disciplinaId: string,
): Promise<ValoresRegistro | null> {
  const existente = await db.historicoAlunoDisciplina.findUnique({
    where: { alunoId_disciplinaId: { alunoId, disciplinaId } },
  });
  if (!existente) return null;
  await aplicarStatusHistorico(alunoId, disciplinaId, {
    status: StatusHistorico.PENDENTE,
    nota: null,
    frequencia: null,
    periodoCursado: null,
  });
  return valoresDo(existente);
}

