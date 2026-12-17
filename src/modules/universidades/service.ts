import { Prisma, type Universidade } from "@prisma/client";

import { db } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { RecursoDuplicado, RecursoNaoEncontrado } from "@/lib/erros";
import type { UniversidadeInput } from "./schemas";

async function obterUniversidade(id: string): Promise<Universidade> {
  const u = await db.universidade.findUnique({ where: { id } });
  if (!u) throw new RecursoNaoEncontrado("Universidade");
  return u;
}

function normalizar(dados: UniversidadeInput) {
  return {
    nome: dados.nome.trim(),
    sigla: dados.sigla.trim().toUpperCase(),
    cidade: dados.cidade?.trim() || null,
    estado: dados.estado?.trim().toUpperCase() || null,
  };
}

export async function criarUniversidade(
  dados: UniversidadeInput,
  usuarioId?: string,
): Promise<Universidade> {
  const norm = normalizar(dados);
  let criada: Universidade;
  try {
    criada = await db.universidade.create({ data: norm });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new RecursoDuplicado(`Já existe uma universidade com a sigla ${norm.sigla}.`);
    }
    throw e;
  }
  if (usuarioId) {
    await auditar({
      usuarioId,
      acao: "universidade.criar",
      entidade: "Universidade",
      entidadeId: criada.id,
      depois: criada,
    });
  }
  return criada;
}

export async function atualizarUniversidade(
  id: string,
  dados: UniversidadeInput,
  usuarioId?: string,
): Promise<Universidade> {
  const antes = await obterUniversidade(id);
  const norm = normalizar(dados);
  let atualizada: Universidade;
  try {
    atualizada = await db.universidade.update({ where: { id }, data: norm });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new RecursoDuplicado(`Já existe uma universidade com a sigla ${norm.sigla}.`);
    }
    throw e;
  }
  if (usuarioId) {
    await auditar({
      usuarioId,
      acao: "universidade.atualizar",
      entidade: "Universidade",
      entidadeId: id,
      antes,
      depois: atualizada,
    });
  }
  return atualizada;
}

export async function alternarAtivacaoUniversidade(
  id: string,
  usuarioId?: string,
  ativa?: boolean,
): Promise<Universidade> {
  const atual = await obterUniversidade(id);
  if (ativa !== undefined && atual.ativa === ativa) return atual;
  const atualizada = await db.universidade.update({
    where: { id },
    data: { ativa: !atual.ativa },
  });
  if (usuarioId) {
    await auditar({
      usuarioId,
      acao: atualizada.ativa ? "universidade.ativar" : "universidade.desativar",
      entidade: "Universidade",
      entidadeId: id,
      antes: { ativa: atual.ativa },
      depois: { ativa: atualizada.ativa },
    });
  }
  return atualizada;
}
