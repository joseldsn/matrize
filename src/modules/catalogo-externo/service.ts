import { Prisma, StatusEquivalencia } from "@prisma/client";
import type {
  CursoExterno,
  DisciplinaExterna,
  InstituicaoExterna,
} from "@prisma/client";

import { db } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { plural } from "@/lib/contagem";
import {
  RecursoDuplicado,
  RecursoNaoEncontrado,
  RegraDeNegocio,
} from "@/lib/erros";
import { decidirTravaDaExterna } from "./regras";
import type {
  CursoExternoEdicaoInput,
  CursoExternoInput,
  DisciplinaExternaEdicaoInput,
  DisciplinaExternaInput,
  InstituicaoExternaInput,
} from "./schemas";

const SELECT_DISCIPLINA_LISTAGEM = {
  id: true,
  cursoExternoId: true,
  codigo: true,
  nome: true,
  cargaHoraria: true,
  periodoRecomendado: true,
  anoReferencia: true,
  ativa: true,
  _count: { select: { equivalenciaItens: true } },
} satisfies Prisma.DisciplinaExternaSelect;

export type DisciplinaExternaCompleta = DisciplinaExterna & {
  cursoExterno: CursoExterno & { instituicao: InstituicaoExterna };
};

export async function contarAnalisesDaInstituicao(id: string): Promise<number> {
  return db.equivalencia.count({
    where: {
      itens: {
        some: { disciplinaExterna: { cursoExterno: { instituicaoExternaId: id } } },
      },
    },
  });
}

async function garantirNomeInstituicaoLivre(
  nome: string,
  excluirId: string | null,
): Promise<void> {
  const duplicada = await db.instituicaoExterna.findFirst({
    where: {
      nome: { equals: nome, mode: "insensitive" },
      ...(excluirId ? { id: { not: excluirId } } : {}),
    },
    select: { nome: true },
  });
  if (duplicada) {
    throw new RecursoDuplicado(`Já existe a instituição "${duplicada.nome}" no catálogo. Use o registro existente.`, "nome");
  }
}

export async function criarInstituicao(
  usuarioId: string,
  dados: InstituicaoExternaInput,
): Promise<InstituicaoExterna> {
  await garantirNomeInstituicaoLivre(dados.nome, null);

  const criada = await db.instituicaoExterna.create({ data: dados });
  await auditar({
    usuarioId,
    acao: "instituicao_externa.criar",
    entidade: "InstituicaoExterna",
    entidadeId: criada.id,
    depois: { nome: criada.nome, sigla: criada.sigla, cidade: criada.cidade, estado: criada.estado },
  });
  return criada;
}

export async function atualizarInstituicao(
  id: string,
  usuarioId: string,
  dados: InstituicaoExternaInput,
): Promise<InstituicaoExterna> {
  const atual = await db.instituicaoExterna.findUnique({ where: { id } });
  if (!atual) throw new RecursoNaoEncontrado("Instituição externa");
  await garantirNomeInstituicaoLivre(dados.nome, id);

  const atualizada = await db.instituicaoExterna.update({ where: { id }, data: dados });
  await auditar({
    usuarioId,
    acao: "instituicao_externa.atualizar",
    entidade: "InstituicaoExterna",
    entidadeId: id,
    antes: { nome: atual.nome, sigla: atual.sigla, cidade: atual.cidade, estado: atual.estado, observacoes: atual.observacoes },
    depois: { nome: atualizada.nome, sigla: atualizada.sigla, cidade: atualizada.cidade, estado: atualizada.estado, observacoes: atualizada.observacoes },
  });
  return atualizada;
}

export async function definirAtividadeInstituicao(
  id: string,
  usuarioId: string,
  ativa: boolean,
): Promise<InstituicaoExterna> {
  const atual = await db.instituicaoExterna.findUnique({ where: { id } });
  if (!atual) throw new RecursoNaoEncontrado("Instituição externa");
  if (atual.ativa === ativa) {
    throw new RegraDeNegocio(
      ativa ? "A instituição já está ativa." : "A instituição já está inativa.",
    );
  }

  const atualizada = await db.instituicaoExterna.update({
    where: { id },
    data: { ativa },
  });
  await auditar({
    usuarioId,
    acao: ativa ? "instituicao_externa.reativar" : "instituicao_externa.inativar",
    entidade: "InstituicaoExterna",
    entidadeId: id,
    antes: { ativa: atual.ativa },
    depois: { ativa },
  });
  return atualizada;
}

export async function excluirInstituicao(
  id: string,
  usuarioId: string,
): Promise<{ nome: string }> {
  const atual = await db.instituicaoExterna.findUnique({
    where: { id },
    include: {
      cursos: { select: { id: true, _count: { select: { disciplinas: true } } } },
    },
  });
  if (!atual) throw new RecursoNaoEncontrado("Instituição externa");

  const analises = await contarAnalisesDaInstituicao(id);
  if (analises > 0) {
    throw new RegraDeNegocio(
      `Não é possível excluir esta instituição: ${plural(analises, "análise de equivalência cita", "análises de equivalência citam")} disciplinas dela. ` +
        "Inative a instituição para preservar o histórico.",
    );
  }

  const cursoIds = atual.cursos.map((c) => c.id);
  try {
    await db.$transaction([
      db.disciplinaExterna.deleteMany({
        where: { cursoExternoId: { in: cursoIds } },
      }),
      db.cursoExterno.deleteMany({ where: { instituicaoExternaId: id } }),
      db.instituicaoExterna.delete({ where: { id } }),
    ]);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003") {
      throw new RegraDeNegocio(
        "Não é possível excluir esta instituição: há análises de equivalência vinculadas ao catálogo dela. " +
          "Inative a instituição em vez de excluí-la.",
      );
    }
    throw e;
  }

  await auditar({
    usuarioId,
    acao: "instituicao_externa.excluir",
    entidade: "InstituicaoExterna",
    entidadeId: id,
    antes: {
      nome: atual.nome,
      sigla: atual.sigla,
      cursosRemovidos: cursoIds.length,
      disciplinasRemovidas: atual.cursos.reduce(
        (s, c) => s + c._count.disciplinas,
        0,
      ),
    },
  });
  return { nome: atual.nome };
}

async function garantirNomeCursoLivre(
  instituicaoExternaId: string,
  nome: string,
  excluirId: string | null,
): Promise<void> {
  const duplicado = await db.cursoExterno.findFirst({
    where: {
      instituicaoExternaId,
      nome: { equals: nome, mode: "insensitive" },
      ...(excluirId ? { id: { not: excluirId } } : {}),
    },
    select: { nome: true },
  });
  if (duplicado) {
    throw new RecursoDuplicado(`O curso "${duplicado.nome}" já existe nesta instituição.`, "nome");
  }
}

export async function criarCursoExterno(
  usuarioId: string,
  dados: CursoExternoInput,
): Promise<CursoExterno> {
  const instituicao = await db.instituicaoExterna.findUnique({
    where: { id: dados.instituicaoExternaId },
    select: { id: true, nome: true, ativa: true },
  });
  if (!instituicao) throw new RecursoNaoEncontrado("Instituição externa");
  if (!instituicao.ativa) {
    throw new RegraDeNegocio("Instituição inativa: reative-a antes de adicionar cursos.");
  }
  await garantirNomeCursoLivre(dados.instituicaoExternaId, dados.nome, null);

  const criado = await db.cursoExterno.create({ data: dados });
  await auditar({
    usuarioId,
    acao: "curso_externo.criar",
    entidade: "CursoExterno",
    entidadeId: criado.id,
    depois: { instituicao: instituicao.nome, nome: criado.nome, grau: criado.grau },
  });
  return criado;
}

export async function atualizarCursoExterno(
  id: string,
  usuarioId: string,
  dados: CursoExternoEdicaoInput,
): Promise<CursoExterno> {
  const atual = await db.cursoExterno.findUnique({ where: { id } });
  if (!atual) throw new RecursoNaoEncontrado("Curso externo");
  await garantirNomeCursoLivre(atual.instituicaoExternaId, dados.nome, id);

  const atualizado = await db.cursoExterno.update({ where: { id }, data: dados });
  await auditar({
    usuarioId,
    acao: "curso_externo.atualizar",
    entidade: "CursoExterno",
    entidadeId: id,
    antes: { nome: atual.nome, grau: atual.grau },
    depois: { nome: atualizado.nome, grau: atualizado.grau },
  });
  return atualizado;
}

export async function definirAtividadeCursoExterno(
  id: string,
  usuarioId: string,
  ativo: boolean,
): Promise<CursoExterno> {
  const atual = await db.cursoExterno.findUnique({ where: { id } });
  if (!atual) throw new RecursoNaoEncontrado("Curso externo");
  if (atual.ativo === ativo) {
    throw new RegraDeNegocio(
      ativo ? "O curso já está ativo." : "O curso já está inativo.",
    );
  }

  const atualizado = await db.cursoExterno.update({ where: { id }, data: { ativo } });
  await auditar({
    usuarioId,
    acao: ativo ? "curso_externo.reativar" : "curso_externo.inativar",
    entidade: "CursoExterno",
    entidadeId: id,
    antes: { ativo: atual.ativo },
    depois: { ativo },
  });
  return atualizado;
}

async function garantirCodigoDisciplinaLivre(
  cursoExternoId: string,
  codigo: string | null,
  nome: string,
  excluirId: string | null,
): Promise<void> {
  const duplicada = await db.disciplinaExterna.findFirst({
    where: {
      cursoExternoId,
      ...(excluirId ? { id: { not: excluirId } } : {}),
      OR: [
        ...(codigo ? [{ codigo: { equals: codigo, mode: "insensitive" as const } }] : []),
        { nome: { equals: nome, mode: "insensitive" } },
      ],
    },
    select: { codigo: true, nome: true },
  });
  if (duplicada) {
    const mesmoCodigo = Boolean(codigo && duplicada.codigo?.toLowerCase() === codigo.toLowerCase());
    throw new RecursoDuplicado(
      `Já existe "${duplicada.codigo ? `${duplicada.codigo} ` : ""}${duplicada.nome}" neste curso. Para o conteúdo novo da mesma disciplina, cadastre outro registro com código e ano de referência diferentes.`,
      mesmoCodigo ? "codigo" : "nome",
    );
  }
}

export async function criarDisciplinaExterna(
  usuarioId: string,
  dados: DisciplinaExternaInput,
): Promise<DisciplinaExterna> {
  const curso = await db.cursoExterno.findUnique({
    where: { id: dados.cursoExternoId },
    select: {
      id: true,
      nome: true,
      ativo: true,
      instituicao: { select: { nome: true, ativa: true } },
    },
  });
  if (!curso) throw new RecursoNaoEncontrado("Curso externo");
  if (!curso.ativo || !curso.instituicao.ativa) {
    throw new RegraDeNegocio("Curso ou instituição inativos: reative-os antes de adicionar disciplinas.");
  }
  await garantirCodigoDisciplinaLivre(
    dados.cursoExternoId,
    dados.codigo,
    dados.nome,
    null,
  );

  const criada = await db.disciplinaExterna.create({ data: dados });
  await auditar({
    usuarioId,
    acao: "disciplina_externa.criar",
    entidade: "DisciplinaExterna",
    entidadeId: criada.id,
    depois: {
      instituicao: curso.instituicao.nome,
      curso: curso.nome,
      codigo: criada.codigo,
      nome: criada.nome,
      cargaHoraria: criada.cargaHoraria,
      anoReferencia: criada.anoReferencia,
      temEmenta: criada.ementa !== null,
    },
  });
  return criada;
}

export async function obterDisciplinaExterna(
  id: string,
): Promise<DisciplinaExternaCompleta> {
  const disciplina = await db.disciplinaExterna.findUnique({
    where: { id },
    include: { cursoExterno: { include: { instituicao: true } } },
  });
  if (!disciplina) throw new RecursoNaoEncontrado("Disciplina externa");
  return disciplina;
}

export async function disciplinaExternaTemAnaliseDecidida(
  id: string,
): Promise<boolean> {
  const item = await db.equivalenciaItem.findFirst({
    where: {
      disciplinaExternaId: id,
      equivalencia: { status: { not: StatusEquivalencia.EM_ANALISE } },
    },
    select: { id: true },
  });
  return item !== null;
}

export async function atualizarDisciplinaExterna(
  id: string,
  usuarioId: string,
  dados: DisciplinaExternaEdicaoInput,
  opcoes: { confirmouCompletarCodigo?: boolean } = {},
): Promise<DisciplinaExterna> {
  const atual = await db.disciplinaExterna.findUnique({ where: { id } });
  if (!atual) throw new RecursoNaoEncontrado("Disciplina externa");

  const temAnaliseDecidida = await disciplinaExternaTemAnaliseDecidida(id);
  const decisao = decidirTravaDaExterna(atual, dados, {
    temAnaliseDecidida,
    confirmouCompletarCodigo: opcoes.confirmouCompletarCodigo ?? false,
  });
  if (decisao === "travada") {
    throw new RegraDeNegocio(
      "Código, carga horária e ementa estão travados: esta disciplina fundamenta análise já decidida. Para o conteúdo novo, cadastre outra disciplina com novo ano de referência.",
    );
  }
  await garantirCodigoDisciplinaLivre(
    atual.cursoExternoId,
    dados.codigo,
    dados.nome,
    id,
  );
  if (decisao === "exige-confirmacao") {
    throw new RegraDeNegocio("Confirme o código: depois de salvo, ele não poderá mais ser trocado.", "codigo");
  }

  let atualizada: DisciplinaExterna;
  if (decisao === "completa-codigo") {
    const r = await db.disciplinaExterna.updateMany({
      where: { id, OR: [{ codigo: null }, { codigo: "" }] },
      data: {
        codigo: dados.codigo,
        nome: dados.nome,
        periodoRecomendado: dados.periodoRecomendado,
        anoReferencia: dados.anoReferencia,
      },
    });
    if (r.count === 0) {
      throw new RegraDeNegocio("Outra coordenação acabou de preencher o código. Recarregue a página.", "codigo");
    }
    atualizada = await db.disciplinaExterna.findUniqueOrThrow({ where: { id } });
  } else if (temAnaliseDecidida) {
    atualizada = await db.disciplinaExterna.update({
      where: { id },
      data: { nome: dados.nome, periodoRecomendado: dados.periodoRecomendado, anoReferencia: dados.anoReferencia },
    });
  } else {
    atualizada = await db.disciplinaExterna.update({ where: { id }, data: dados });
  }
  await auditar({
    usuarioId,
    acao: decisao === "completa-codigo" ? "disciplina_externa.completar_codigo" : "disciplina_externa.atualizar",
    entidade: "DisciplinaExterna",
    entidadeId: id,
    antes: {
      codigo: atual.codigo,
      nome: atual.nome,
      cargaHoraria: atual.cargaHoraria,
      periodoRecomendado: atual.periodoRecomendado,
      anoReferencia: atual.anoReferencia,
      ementa: atual.ementa,
    },
    depois: {
      codigo: atualizada.codigo,
      nome: atualizada.nome,
      cargaHoraria: atualizada.cargaHoraria,
      periodoRecomendado: atualizada.periodoRecomendado,
      anoReferencia: atualizada.anoReferencia,
      mudouEmenta: atualizada.ementa !== atual.ementa,
    },
  });
  return atualizada;
}

export async function definirAtividadeDisciplinaExterna(
  id: string,
  usuarioId: string,
  ativa: boolean,
): Promise<DisciplinaExterna> {
  const atual = await db.disciplinaExterna.findUnique({ where: { id } });
  if (!atual) throw new RecursoNaoEncontrado("Disciplina externa");
  if (atual.ativa === ativa) {
    throw new RegraDeNegocio(
      ativa ? "A disciplina já está ativa." : "A disciplina já está inativa.",
    );
  }

  const atualizada = await db.disciplinaExterna.update({
    where: { id },
    data: { ativa },
  });
  await auditar({
    usuarioId,
    acao: ativa ? "disciplina_externa.reativar" : "disciplina_externa.inativar",
    entidade: "DisciplinaExterna",
    entidadeId: id,
    antes: { ativa: atual.ativa },
    depois: { ativa },
  });
  return atualizada;
}

const SELECT_DISCIPLINA_CONSULTA = {
  ...SELECT_DISCIPLINA_LISTAGEM,
  cursoExterno: {
    select: {
      nome: true,
      grau: true,
      instituicao: { select: { id: true, nome: true, sigla: true } },
    },
  },
  equivalenciaItens: {
    select: {
      equivalencia: { select: { id: true, status: true, ativa: true, cursoId: true } },
    },
  },
} satisfies Prisma.DisciplinaExternaSelect;

export type DisciplinaExternaConsulta = Prisma.DisciplinaExternaGetPayload<{
  select: typeof SELECT_DISCIPLINA_CONSULTA;
}>;

export async function buscarDisciplinasExternasParaConsulta(
  busca: string,
): Promise<DisciplinaExternaConsulta[]> {
  const termo = busca.trim();
  if (!termo) return [];

  return db.disciplinaExterna.findMany({
    where: {
      ativa: true,
      cursoExterno: { ativo: true, instituicao: { ativa: true } },
      OR: [
        { nome: { contains: termo, mode: "insensitive" } },
        { codigo: { contains: termo, mode: "insensitive" } },
        { cursoExterno: { nome: { contains: termo, mode: "insensitive" } } },
        {
          cursoExterno: {
            instituicao: { nome: { contains: termo, mode: "insensitive" } },
          },
        },
        {
          cursoExterno: {
            instituicao: { sigla: { contains: termo, mode: "insensitive" } },
          },
        },
      ],
    },
    select: SELECT_DISCIPLINA_CONSULTA,
    take: 20,
    orderBy: [{ codigo: "asc" }, { nome: "asc" }],
  });
}
