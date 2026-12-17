import { Prisma, Role, type CoordenacaoCurso, type Curso, type Universidade, type Usuario } from "@prisma/client";

import { db } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { gerarHashSenha } from "@/lib/auth/senhas";
import {
  RecursoDuplicado,
  RecursoNaoEncontrado,
  RegraDeNegocio,
} from "@/lib/erros";
import type { NovaCoordenacaoInput } from "./schemas";

export type CoordenacaoCompleta = CoordenacaoCurso & {
  usuario: Usuario;
  curso: Curso & { universidade: Universidade };
};

export async function criarCoordenacao(
  dados: NovaCoordenacaoInput,
  requisitanteId?: string,
): Promise<CoordenacaoCompleta> {
  const curso = await db.curso.findUnique({ where: { id: dados.cursoId } });
  if (!curso) throw new RecursoNaoEncontrado("Curso");
  if (!curso.ativo) {
    throw new RegraDeNegocio("Não é possível vincular coordenação a curso inativo.");
  }

  let usuarioId: string;

  if (dados.modo === "novoUsuario") {
    const emailNorm = dados.email.trim().toLowerCase();
    const nomeNorm = dados.nome.trim();
    const existente = await db.usuario.findUnique({ where: { email: emailNorm } });
    if (existente) {
      throw new RecursoDuplicado(
        `Já existe uma conta com o email ${emailNorm}. Escolha "Conta existente".`,
      );
    }
    const senhaHash = await gerarHashSenha(dados.senha);
    const novo = await db.usuario.create({
      data: {
        email: emailNorm,
        senhaHash,
        nome: nomeNorm,
        role: Role.COORDENACAO,
        ativo: true,
        emailVerificadoEm: new Date(),
        senhaProvisoria: true,
      },
    });
    usuarioId = novo.id;
  } else {
    const usuario = await db.usuario.findUnique({ where: { id: dados.usuarioId } });
    if (!usuario) throw new RecursoNaoEncontrado("Usuário");
    if (usuario.role !== Role.COORDENACAO) {
      throw new RegraDeNegocio(
        "O usuário selecionado não tem perfil de coordenação. " +
          "Crie uma nova conta de coordenação ou ajuste o perfil em outra tela.",
      );
    }
    if (!usuario.ativo) {
      throw new RegraDeNegocio("Usuário inativo não pode ser vinculado a uma coordenação.");
    }
    usuarioId = usuario.id;
  }

  let criada: CoordenacaoCompleta;
  try {
    criada = await db.coordenacaoCurso.create({
      data: {
        usuarioId,
        cursoId: dados.cursoId,
      },
      include: {
        usuario: true,
        curso: { include: { universidade: true } },
      },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new RecursoDuplicado(
        "Este usuário já está vinculado a este curso. " +
          "Reative o vínculo existente em vez de criar um novo.",
      );
    }
    throw e;
  }
  if (requisitanteId) {
    await auditar({
      usuarioId: requisitanteId,
      acao: "coordenacao.criar",
      entidade: "CoordenacaoCurso",
      entidadeId: criada.id,
      cursoId: criada.cursoId,
      depois: {
        usuarioEmail: criada.usuario.email,
        cursoNome: criada.curso.nome,
      },
    });
  }
  return criada;
}

export async function excluirCoordenacao(
  id: string,
  requisitanteId?: string,
): Promise<{ usuarioNome: string; cursoNome: string }> {
  const atual = await db.coordenacaoCurso.findUnique({
    where: { id },
    include: { usuario: true, curso: true },
  });
  if (!atual) throw new RecursoNaoEncontrado("Coordenação");

  await db.coordenacaoCurso.delete({ where: { id } });

  if (requisitanteId) {
    await auditar({
      usuarioId: requisitanteId,
      acao: "coordenacao.excluir",
      entidade: "CoordenacaoCurso",
      entidadeId: id,
      cursoId: atual.cursoId,
      antes: {
        usuarioEmail: atual.usuario.email,
        cursoNome: atual.curso.nome,
        ativa: atual.ativa,
      },
    });
  }

  return { usuarioNome: atual.usuario.nome, cursoNome: atual.curso.nome };
}

export async function alternarAtivacaoCoordenacao(
  id: string,
  requisitanteId?: string,
  ativa?: boolean,
): Promise<CoordenacaoCompleta> {
  const atual = await db.coordenacaoCurso.findUnique({
    where: { id },
    include: { usuario: true, curso: { include: { universidade: true } } },
  });
  if (!atual) throw new RecursoNaoEncontrado("Coordenação");
  if (ativa !== undefined && atual.ativa === ativa) return atual;
  const atualizada = await db.coordenacaoCurso.update({
    where: { id },
    data: { ativa: !atual.ativa },
    include: {
      usuario: true,
      curso: { include: { universidade: true } },
    },
  });
  if (requisitanteId) {
    await auditar({
      usuarioId: requisitanteId,
      acao: atualizada.ativa ? "coordenacao.ativar" : "coordenacao.desativar",
      entidade: "CoordenacaoCurso",
      entidadeId: id,
      cursoId: atualizada.cursoId,
      antes: { ativa: atual.ativa },
      depois: { ativa: atualizada.ativa },
    });
  }
  return atualizada;
}
