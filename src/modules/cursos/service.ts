import { Prisma, type Curso, type Universidade } from "@prisma/client";

import { db } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { RecursoDuplicado, RecursoNaoEncontrado, RegraDeNegocio } from "@/lib/erros";

import { avaliarExclusaoCurso, type AvaliacaoExclusao, type LigacoesCurso } from "./exclusao";
import type { CursoInput } from "./schemas";

export type CursoComUniversidade = Curso & { universidade: Universidade };

async function obterCurso(id: string): Promise<CursoComUniversidade> {
  const c = await db.curso.findUnique({ where: { id }, include: { universidade: true } });
  if (!c) throw new RecursoNaoEncontrado("Curso");
  return c;
}

async function garantirUniversidadeAtiva(universidadeId: string): Promise<void> {
  const u = await db.universidade.findUnique({ where: { id: universidadeId } });
  if (!u) throw new RecursoNaoEncontrado("Universidade");
  if (!u.ativa) throw new RegraDeNegocio("Não é possível cadastrar nem editar curso em universidade inativa.");
}

function normalizar(dados: CursoInput) {
  return {
    universidadeId: dados.universidadeId,
    nome: dados.nome.trim(),
    codigo: dados.codigo?.trim() || null,
    grau: dados.grau?.trim() || null,
    turno: dados.turno?.trim() || null,
    campus: dados.campus?.trim() || null,
  };
}

export async function criarCurso(
  dados: CursoInput,
  usuarioId?: string,
): Promise<CursoComUniversidade> {
  await garantirUniversidadeAtiva(dados.universidadeId);
  const norm = normalizar(dados);
  let criado: CursoComUniversidade;
  try {
    criado = await db.curso.create({ data: norm, include: { universidade: true } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new RecursoDuplicado("Já existe um curso com este nome nesta universidade.");
    }
    throw e;
  }
  if (usuarioId) {
    await auditar({
      usuarioId,
      acao: "curso.criar",
      entidade: "Curso",
      entidadeId: criado.id,
      cursoId: criado.id,
      depois: { nome: criado.nome, universidadeId: criado.universidadeId },
    });
  }
  return criado;
}

export async function atualizarCurso(
  id: string,
  dados: CursoInput,
  usuarioId?: string,
): Promise<CursoComUniversidade> {
  const antes = await obterCurso(id);
  await garantirUniversidadeAtiva(dados.universidadeId);
  const norm = normalizar(dados);
  let atualizado: CursoComUniversidade;
  try {
    atualizado = await db.curso.update({
      where: { id },
      data: norm,
      include: { universidade: true },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new RecursoDuplicado("Já existe um curso com este nome nesta universidade.");
    }
    throw e;
  }
  if (usuarioId) {
    await auditar({
      usuarioId,
      acao: "curso.atualizar",
      entidade: "Curso",
      entidadeId: id,
      cursoId: id,
      antes: { nome: antes.nome, codigo: antes.codigo, grau: antes.grau, turno: antes.turno, campus: antes.campus },
      depois: { nome: atualizado.nome, codigo: atualizado.codigo, grau: atualizado.grau, turno: atualizado.turno, campus: atualizado.campus },
    });
  }
  return atualizado;
}

export async function verificarExclusaoCurso(id: string): Promise<{ ligacoes: LigacoesCurso; avaliacao: AvaliacaoExclusao }> {
  const [historicos, planejamentos, naFila, matrizes, disciplinas, periodos, ofertas, equivalencias, coordenacoes, alunosNoPerfil] =
    await Promise.all([
      db.historicoAlunoDisciplina.count({ where: { disciplina: { matriz: { cursoId: id } } } }),
      db.planejamentoAluno.count({
        where: {
          OR: [
            { periodoLetivo: { cursoId: id } },
            { ofertas: { some: { oferta: { disciplina: { matriz: { cursoId: id } } } } } },
          ],
        },
      }),
      db.filaEspera.count({
        where: { oferta: { OR: [{ periodoLetivo: { cursoId: id } }, { disciplina: { matriz: { cursoId: id } } }] } },
      }),
      db.matrizCurricular.count({ where: { cursoId: id } }),
      db.disciplina.count({ where: { matriz: { cursoId: id } } }),
      db.periodoLetivo.count({ where: { cursoId: id } }),
      db.ofertaDisciplina.count({ where: { periodoLetivo: { cursoId: id } } }),
      db.equivalencia.count({ where: { cursoId: id } }),
      db.coordenacaoCurso.count({ where: { cursoId: id } }),
      db.usuario.count({ where: { cursoAtualId: id } }),
    ]);
  const ligacoes = {
    historicos,
    planejamentos,
    naFila,
    matrizes,
    disciplinas,
    periodos,
    ofertas,
    equivalencias,
    coordenacoes,
    alunosNoPerfil,
  };
  return { ligacoes, avaliacao: avaliarExclusaoCurso(ligacoes) };
}

export async function excluirCurso(
  id: string,
  usuarioId?: string,
): Promise<{ nome: string }> {
  const curso = await obterCurso(id);
  const { ligacoes, avaliacao } = await verificarExclusaoCurso(id);
  if (!avaliacao.permitido) throw new RegraDeNegocio(avaliacao.recusa);

  try {
    await db.$transaction(
      async (tx) => {
        const matrizesDoCurso = await tx.matrizCurricular.findMany({
          where: { cursoId: id },
          select: { id: true },
        });
        const matrizIds = matrizesDoCurso.map((m) => m.id);
        const disciplinaIds = matrizIds.length
          ? (
              await tx.disciplina.findMany({
                where: { matrizCurricularId: { in: matrizIds } },
                select: { id: true },
              })
            ).map((d) => d.id)
          : [];

        await tx.periodoLetivo.deleteMany({ where: { cursoId: id } });

        if (disciplinaIds.length) {
          await tx.ofertaDisciplina.deleteMany({
            where: { disciplinaId: { in: disciplinaIds } },
          });
          await tx.equivalenciaItem.deleteMany({
            where: { disciplinaId: { in: disciplinaIds } },
          });
        }

        await tx.equivalencia.deleteMany({ where: { cursoId: id } });

        await tx.matrizCurricular.deleteMany({ where: { cursoId: id } });

        await tx.coordenacaoCurso.deleteMany({ where: { cursoId: id } });

        await tx.curso.delete({ where: { id } });
      },
      { timeout: 20000 },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003") {
      throw new RegraDeNegocio(
        "Não foi possível excluir o curso: restou algum dado vinculado que a " +
          "cascata não alcançou. Desative o curso em vez de excluí-lo.",
      );
    }
    throw e;
  }

  if (usuarioId) {
    await auditar({
      usuarioId,
      acao: "curso.excluir",
      entidade: "Curso",
      entidadeId: id,
      cursoId: id,
      antes: {
        nome: curso.nome,
        codigo: curso.codigo,
        universidadeId: curso.universidadeId,
        matrizesRemovidas: ligacoes.matrizes,
        periodosRemovidos: ligacoes.periodos,
        equivalenciasRemovidas: ligacoes.equivalencias,
        alunosDesvinculados: ligacoes.alunosNoPerfil,
        coordenacoesRemovidas: ligacoes.coordenacoes,
      },
    });
  }

  return { nome: curso.nome };
}

export async function alternarAtivacaoCurso(
  id: string,
  usuarioId?: string,
  ativo?: boolean,
): Promise<CursoComUniversidade> {
  const atual = await obterCurso(id);
  if (ativo !== undefined && atual.ativo === ativo) return atual;
  const atualizado = await db.curso.update({
    where: { id },
    data: { ativo: !atual.ativo },
    include: { universidade: true },
  });
  if (usuarioId) {
    await auditar({
      usuarioId,
      acao: atualizado.ativo ? "curso.ativar" : "curso.desativar",
      entidade: "Curso",
      entidadeId: id,
      cursoId: id,
      antes: { ativo: atual.ativo },
      depois: { ativo: atualizado.ativo },
    });
  }
  return atualizado;
}
