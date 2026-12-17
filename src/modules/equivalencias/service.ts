import {
  EscopoEquivalencia,
  LadoEquivalencia,
  Prisma,
  StatusEquivalencia,
  StatusMatriz,
  TipoEquivalencia,
} from "@prisma/client";
import type {
  Curso,
  Universidade,
} from "@prisma/client";

import { db } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { rotuloDaExterna } from "@/modules/catalogo-externo/codigo-externa";
import {
  RecursoDuplicado,
  RecursoNaoEncontrado,
  RegraDeNegocio,
} from "@/lib/erros";
import {
  exigirCoordenacaoDoCurso,
  listarCursosCoordenadosPor,
} from "@/lib/auth/permissoes";
import type {
  EquivalenciaEdicaoInput,
  EquivalenciaExternaEdicaoInput,
  EquivalenciaExternaInput,
  EquivalenciaInput,
} from "./schemas";
import { mudouASubstancia, recusaDeExclusao } from "./visao";

const SELECT_DISCIPLINA_EQUIVALENCIA = {
  id: true,
  codigo: true,
  nome: true,
  cargaHoraria: true,
  periodoRecomendado: true,
  tipo: true,
  cor: true,
  matriz: {
    select: {
      id: true,
      nome: true,
      anoInicio: true,
      curso: {
        select: {
          id: true,
          nome: true,
          codigo: true,
          universidade: { select: { sigla: true } },
        },
      },
    },
  },
} satisfies Prisma.DisciplinaSelect;

const SELECT_DISCIPLINA_EXTERNA_EQUIVALENCIA = {
  id: true,
  codigo: true,
  nome: true,
  cargaHoraria: true,
  periodoRecomendado: true,
  anoReferencia: true,
  ativa: true,
  cursoExterno: {
    select: {
      id: true,
      nome: true,
      grau: true,
      instituicao: { select: { id: true, nome: true, sigla: true } },
    },
  },
} satisfies Prisma.DisciplinaExternaSelect;

const INCLUDE_COMPLETO = {
  curso: { select: { id: true, nome: true } },
  itens: {
    include: {
      disciplina: { select: SELECT_DISCIPLINA_EQUIVALENCIA },
      disciplinaExterna: { select: SELECT_DISCIPLINA_EXTERNA_EQUIVALENCIA },
    },
    orderBy: [{ lado: "asc" }],
  },
} satisfies Prisma.EquivalenciaInclude;

const INCLUDE_DETALHE = {
  curso: { select: { id: true, nome: true } },
  itens: {
    include: {
      disciplina: {
        select: {
          ...SELECT_DISCIPLINA_EQUIVALENCIA,
          detalhe: { select: { ementa: true } },
        },
      },
      disciplinaExterna: {
        select: { ...SELECT_DISCIPLINA_EXTERNA_EQUIVALENCIA, ementa: true },
      },
    },
    orderBy: [{ lado: "asc" }],
  },
} satisfies Prisma.EquivalenciaInclude;

export type EquivalenciaComItens = Prisma.EquivalenciaGetPayload<{
  include: typeof INCLUDE_COMPLETO;
}>;

export type EquivalenciaDetalheCompleto = Prisma.EquivalenciaGetPayload<{
  include: typeof INCLUDE_DETALHE;
}>;

export type ItemDeEquivalencia = EquivalenciaComItens["itens"][number];

export type DisciplinaDeEquivalencia = NonNullable<
  ItemDeEquivalencia["disciplina"]
>;

export function disciplinasInternasDoLado<
  T extends {
    lado: LadoEquivalencia;
    disciplina: unknown;
  },
>(
  itens: T[],
  lado: LadoEquivalencia,
): NonNullable<T["disciplina"]>[] {
  return itens
    .filter((i) => i.lado === lado)
    .flatMap((i) =>
      i.disciplina ? [i.disciplina as NonNullable<T["disciplina"]>] : [],
    );
}

export function disciplinasExternasDoLado<
  T extends {
    lado: LadoEquivalencia;
    disciplinaExterna: unknown;
  },
>(
  itens: T[],
  lado: LadoEquivalencia,
): NonNullable<T["disciplinaExterna"]>[] {
  return itens
    .filter((i) => i.lado === lado)
    .flatMap((i) =>
      i.disciplinaExterna
        ? [i.disciplinaExterna as NonNullable<T["disciplinaExterna"]>]
        : [],
    );
}

export type EquivalenciaConsultaLinha = {
  id: string;
  tipo: TipoEquivalencia;
  cargaHoraria: number | null;
  observacoes: string | null;
  origem: DisciplinaDeEquivalencia[];
  equivalentes: DisciplinaDeEquivalencia[];
};

export type CursoComUniversidade = Curso & { universidade: Universidade };

const semDuplicados = (ids: string[]): string[] => [...new Set(ids)];

function mesmoConjunto(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}

function chaveTipadaDoItem(item: {
  disciplinaId: string | null;
  disciplinaExternaId: string | null;
}): string {
  return item.disciplinaId
    ? `i:${item.disciplinaId}`
    : `e:${item.disciplinaExternaId ?? "?"}`;
}

type ItemOrdenavel = {
  lado: LadoEquivalencia;
  disciplina: { codigo: string } | null;
  disciplinaExterna: { codigo: string | null; nome: string } | null;
};

function ordenarItensDaEquivalencia<T extends { itens: ItemOrdenavel[] }>(
  eq: T,
): T {
  const chave = (i: ItemOrdenavel) =>
    i.disciplina?.codigo ?? i.disciplinaExterna?.codigo ?? i.disciplinaExterna?.nome ?? "";
  eq.itens.sort((a, b) => {
    if (a.lado !== b.lado) return a.lado === LadoEquivalencia.ORIGEM ? -1 : 1;
    return chave(a).localeCompare(chave(b));
  });
  return eq;
}

function codigoDoItem(item: {
  disciplina: { codigo: string } | null;
  disciplinaExterna: { codigo: string | null; nome: string } | null;
}): string {
  return (
    item.disciplina?.codigo ??
    (item.disciplinaExterna ? rotuloDaExterna(item.disciplinaExterna) : "?")
  );
}

function resumoAuditoria(eq: EquivalenciaComItens) {
  return {
    escopo: eq.escopo,
    tipo: eq.tipo,
    cargaHoraria: eq.cargaHoraria,
    status: eq.status,
    ativa: eq.ativa,
    origem: eq.itens.filter((i) => i.lado === "ORIGEM").map(codigoDoItem),
    equivalente: eq.itens
      .filter((i) => i.lado === "EQUIVALENTE")
      .map(codigoDoItem),
  };
}

type ItensValidados = {
  cursoOrigemId: string;
  matrizOrigemId: string;
  matrizEquivalenteId: string;
  cargaHorariaSugerida: number;
};

async function validarItens(
  dados: EquivalenciaInput | EquivalenciaEdicaoInput,
): Promise<ItensValidados> {
  const origemIds = semDuplicados(dados.origemDisciplinaIds);
  const equivalenteIds = semDuplicados(dados.equivalenteDisciplinaIds);

  if (origemIds.length === 0 || equivalenteIds.length === 0) {
    throw new RegraDeNegocio(
      "Cada lado da equivalência precisa de ao menos uma disciplina.",
    );
  }
  if (origemIds.some((id) => equivalenteIds.includes(id))) {
    throw new RegraDeNegocio(
      "Uma mesma disciplina não pode estar nos dois lados da equivalência.",
      "equivalenteDisciplinaIds",
    );
  }

  const todosIds = [...origemIds, ...equivalenteIds];
  const disciplinas = await db.disciplina.findMany({
    where: { id: { in: todosIds } },
    select: {
      id: true,
      matrizCurricularId: true,
      cargaHoraria: true,
      matriz: { select: { cursoId: true } },
    },
  });
  const porId = new Map(disciplinas.map((d) => [d.id, d]));
  for (const id of todosIds) {
    if (!porId.has(id)) throw new RecursoNaoEncontrado("Disciplina");
  }

  const matrizesOrigem = new Set(
    origemIds.map((id) => porId.get(id)!.matrizCurricularId),
  );
  const matrizesEquivalente = new Set(
    equivalenteIds.map((id) => porId.get(id)!.matrizCurricularId),
  );
  if (matrizesOrigem.size > 1) {
    throw new RegraDeNegocio(
      "As disciplinas de origem devem ser de uma única matriz.",
      "origemDisciplinaIds",
    );
  }
  if (matrizesEquivalente.size > 1) {
    throw new RegraDeNegocio(
      "As disciplinas equivalentes devem ser de uma única matriz.",
      "equivalenteDisciplinaIds",
    );
  }
  const matrizOrigemId = [...matrizesOrigem][0];
  const matrizEquivalenteId = [...matrizesEquivalente][0];
  if (matrizOrigemId === matrizEquivalenteId) {
    throw new RegraDeNegocio(
      "A origem e a equivalente devem ser de matrizes diferentes.",
      "equivalenteDisciplinaIds",
    );
  }

  return {
    cursoOrigemId: porId.get(origemIds[0])!.matriz.cursoId,
    matrizOrigemId,
    matrizEquivalenteId,
    cargaHorariaSugerida: origemIds.reduce(
      (soma, id) => soma + porId.get(id)!.cargaHoraria,
      0,
    ),
  };
}

async function validarItensExternos(
  dados: EquivalenciaExternaInput | EquivalenciaExternaEdicaoInput,
): Promise<{ cursoOrigemId: string; cargaHorariaSugerida: number }> {
  const origemIds = semDuplicados(dados.origemDisciplinaIds);
  const externaIds = semDuplicados(dados.disciplinaExternaIds);

  if (origemIds.length === 0 || externaIds.length === 0) {
    throw new RegraDeNegocio(
      "Cada lado da equivalência precisa de ao menos uma disciplina.",
    );
  }

  const internas = await db.disciplina.findMany({
    where: { id: { in: origemIds } },
    select: {
      id: true,
      matrizCurricularId: true,
      cargaHoraria: true,
      matriz: { select: { cursoId: true } },
    },
  });
  const internaPorId = new Map(internas.map((d) => [d.id, d]));
  for (const id of origemIds) {
    if (!internaPorId.has(id)) throw new RecursoNaoEncontrado("Disciplina");
  }
  const matrizesOrigem = new Set(
    origemIds.map((id) => internaPorId.get(id)!.matrizCurricularId),
  );
  if (matrizesOrigem.size > 1) {
    throw new RegraDeNegocio(
      "As disciplinas de origem devem ser de uma única matriz.",
      "origemDisciplinaIds",
    );
  }

  const externas = await db.disciplinaExterna.findMany({
    where: { id: { in: externaIds } },
    select: {
      id: true,
      ativa: true,
      cursoExternoId: true,
      cursoExterno: {
        select: { ativo: true, instituicao: { select: { ativa: true } } },
      },
    },
  });
  const externaPorId = new Map(externas.map((d) => [d.id, d]));
  for (const id of externaIds) {
    const d = externaPorId.get(id);
    if (!d) throw new RecursoNaoEncontrado("Disciplina externa");
    if (!d.ativa || !d.cursoExterno.ativo || !d.cursoExterno.instituicao.ativa) {
      throw new RegraDeNegocio(
        "Há disciplina externa inativa, ou de curso ou instituição inativos, na seleção. Remova-a ou reative o cadastro no catálogo.",
        "disciplinaExternaIds",
      );
    }
  }
  const cursosExternos = new Set(
    externaIds.map((id) => externaPorId.get(id)!.cursoExternoId),
  );
  if (cursosExternos.size > 1) {
    throw new RegraDeNegocio(
      "As disciplinas externas devem ser de um único curso na instituição.",
      "disciplinaExternaIds",
    );
  }

  return {
    cursoOrigemId: internaPorId.get(origemIds[0])!.matriz.cursoId,
    cargaHorariaSugerida: origemIds.reduce(
      (soma, id) => soma + internaPorId.get(id)!.cargaHoraria,
      0,
    ),
  };
}

async function garantirNaoDuplicada(
  origemDisciplinaIds: string[],
  equivalenteChaves: string[],
  excluirId: string | null,
): Promise<void> {
  const origemSet = new Set(origemDisciplinaIds.map((id) => `i:${id}`));
  const equivalenteSet = new Set(equivalenteChaves);

  const candidatas = await db.equivalencia.findMany({
    where: {
      ativa: true,
      ...(excluirId ? { id: { not: excluirId } } : {}),
      itens: {
        some: { lado: "ORIGEM", disciplinaId: origemDisciplinaIds[0] },
      },
    },
    select: {
      itens: {
        select: { disciplinaId: true, disciplinaExternaId: true, lado: true },
      },
    },
  });

  for (const c of candidatas) {
    const cOrigem = new Set(
      c.itens.filter((i) => i.lado === "ORIGEM").map(chaveTipadaDoItem),
    );
    const cEquivalente = new Set(
      c.itens.filter((i) => i.lado === "EQUIVALENTE").map(chaveTipadaDoItem),
    );
    if (
      mesmoConjunto(cOrigem, origemSet) &&
      mesmoConjunto(cEquivalente, equivalenteSet)
    ) {
      throw new RecursoDuplicado(
        "Já existe uma equivalência ativa com exatamente estas disciplinas.",
      );
    }
  }
}

function dadosItens(dados: EquivalenciaInput | EquivalenciaEdicaoInput, equivalenciaId: string) {
  return [
    ...semDuplicados(dados.origemDisciplinaIds).map((disciplinaId) => ({
      equivalenciaId,
      disciplinaId,
      lado: LadoEquivalencia.ORIGEM,
    })),
    ...semDuplicados(dados.equivalenteDisciplinaIds).map((disciplinaId) => ({
      equivalenciaId,
      disciplinaId,
      lado: LadoEquivalencia.EQUIVALENTE,
    })),
  ];
}

function dadosItensExternos(
  dados: EquivalenciaExternaInput | EquivalenciaExternaEdicaoInput,
  equivalenciaId: string,
) {
  return [
    ...semDuplicados(dados.origemDisciplinaIds).map((disciplinaId) => ({
      equivalenciaId,
      disciplinaId,
      lado: LadoEquivalencia.ORIGEM,
    })),
    ...semDuplicados(dados.disciplinaExternaIds).map((disciplinaExternaId) => ({
      equivalenciaId,
      disciplinaExternaId,
      lado: LadoEquivalencia.EQUIVALENTE,
    })),
  ];
}

export async function listarEquivalenciasDoCoordenador(
  usuarioId: string,
  opcoes?: {
    busca?: string;
    cursoId?: string;
    status?: StatusEquivalencia;
    incluirInativas?: boolean;
  },
): Promise<EquivalenciaComItens[]> {
  const cursoIds = await listarCursosCoordenadosPor(usuarioId);
  if (cursoIds.length === 0) return [];

  const busca = opcoes?.busca?.trim();

  const lista = await db.equivalencia.findMany({
    where: {
      escopo: EscopoEquivalencia.INTERNA,
      cursoId: opcoes?.cursoId
        ? cursoIds.includes(opcoes.cursoId)
          ? opcoes.cursoId
          : "__sem_acesso__"
        : { in: cursoIds },
      ...(opcoes?.status ? { status: opcoes.status } : {}),
      ...(opcoes?.incluirInativas ? {} : { ativa: true }),
      ...(busca
        ? {
            OR: [
              {
                itens: {
                  some: {
                    disciplina: { codigo: { contains: busca, mode: "insensitive" } },
                  },
                },
              },
              {
                itens: {
                  some: {
                    disciplina: { nome: { contains: busca, mode: "insensitive" } },
                  },
                },
              },
              {
                itens: {
                  some: {
                    disciplina: {
                      matriz: { curso: { nome: { contains: busca, mode: "insensitive" } } },
                    },
                  },
                },
              },
              { observacoes: { contains: busca, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: INCLUDE_COMPLETO,
    orderBy: [{ ativa: "desc" }, { atualizadoEm: "desc" }],
  });
  return lista.map(ordenarItensDaEquivalencia);
}

export async function listarEquivalenciasExternasDoCoordenador(
  usuarioId: string,
  opcoes?: {
    busca?: string;
    instituicaoId?: string;
    status?: StatusEquivalencia;
    incluirInativas?: boolean;
  },
): Promise<EquivalenciaComItens[]> {
  const cursoIds = await listarCursosCoordenadosPor(usuarioId);
  if (cursoIds.length === 0) return [];

  const busca = opcoes?.busca?.trim();

  const lista = await db.equivalencia.findMany({
    where: {
      escopo: EscopoEquivalencia.EXTERNA,
      cursoId: { in: cursoIds },
      ...(opcoes?.status ? { status: opcoes.status } : {}),
      ...(opcoes?.incluirInativas ? {} : { ativa: true }),
      ...(opcoes?.instituicaoId
        ? {
            itens: {
              some: {
                disciplinaExterna: {
                  cursoExterno: { instituicaoExternaId: opcoes.instituicaoId },
                },
              },
            },
          }
        : {}),
      ...(busca
        ? {
            OR: [
              {
                itens: {
                  some: {
                    disciplina: { codigo: { contains: busca, mode: "insensitive" } },
                  },
                },
              },
              {
                itens: {
                  some: {
                    disciplina: { nome: { contains: busca, mode: "insensitive" } },
                  },
                },
              },
              {
                itens: {
                  some: {
                    disciplinaExterna: {
                      codigo: { contains: busca, mode: "insensitive" },
                    },
                  },
                },
              },
              {
                itens: {
                  some: {
                    disciplinaExterna: {
                      nome: { contains: busca, mode: "insensitive" },
                    },
                  },
                },
              },
              {
                itens: {
                  some: {
                    disciplinaExterna: {
                      cursoExterno: {
                        instituicao: {
                          OR: [
                            { nome: { contains: busca, mode: "insensitive" } },
                            { sigla: { contains: busca, mode: "insensitive" } },
                          ],
                        },
                      },
                    },
                  },
                },
              },
              { observacoes: { contains: busca, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: INCLUDE_COMPLETO,
    orderBy: [{ ativa: "desc" }, { atualizadoEm: "desc" }],
  });
  return lista.map(ordenarItensDaEquivalencia);
}

export async function listarInstituicoesDasAnalises(
  usuarioId: string,
): Promise<{ id: string; nome: string; sigla: string | null }[]> {
  const cursoIds = await listarCursosCoordenadosPor(usuarioId);
  if (cursoIds.length === 0) return [];

  return db.instituicaoExterna.findMany({
    where: {
      cursos: {
        some: {
          disciplinas: {
            some: {
              equivalenciaItens: {
                some: { equivalencia: { cursoId: { in: cursoIds } } },
              },
            },
          },
        },
      },
    },
    select: { id: true, nome: true, sigla: true },
    orderBy: { nome: "asc" },
  });
}

export async function obterEquivalenciaParaCoordenador(
  id: string,
  usuarioId: string,
): Promise<EquivalenciaComItens> {
  const eq = await db.equivalencia.findUnique({
    where: { id },
    include: INCLUDE_COMPLETO,
  });
  if (!eq) throw new RecursoNaoEncontrado("Equivalência");
  await exigirCoordenacaoDoCurso(usuarioId, eq.cursoId);
  return ordenarItensDaEquivalencia(eq);
}

export async function obterEquivalenciaDetalheParaCoordenador(
  id: string,
  usuarioId: string,
): Promise<EquivalenciaDetalheCompleto> {
  const eq = await db.equivalencia.findUnique({
    where: { id },
    include: INCLUDE_DETALHE,
  });
  if (!eq) throw new RecursoNaoEncontrado("Equivalência");
  await exigirCoordenacaoDoCurso(usuarioId, eq.cursoId);
  return ordenarItensDaEquivalencia(eq);
}

export async function criarEquivalencia(
  usuarioId: string,
  dados: EquivalenciaInput,
): Promise<EquivalenciaComItens> {
  const { cursoOrigemId, cargaHorariaSugerida } = await validarItens(dados);
  await exigirCoordenacaoDoCurso(usuarioId, cursoOrigemId);
  await garantirNaoDuplicada(
    dados.origemDisciplinaIds,
    dados.equivalenteDisciplinaIds.map((id) => `i:${id}`),
    null,
  );

  const aprovadaNaCriacao = dados.statusInicial === StatusEquivalencia.APROVADA;

  const criada = await db.$transaction(async (tx) => {
    const eq = await tx.equivalencia.create({
      data: {
        cursoId: cursoOrigemId,
        escopo: EscopoEquivalencia.INTERNA,
        tipo: TipoEquivalencia.TOTAL,
        cargaHoraria: cargaHorariaSugerida,
        observacoes: dados.observacoes ?? null,
        status: dados.statusInicial,
        analisadoEm: aprovadaNaCriacao ? new Date() : null,
      },
    });
    await tx.equivalenciaItem.createMany({ data: dadosItens(dados, eq.id) });
    return eq;
  });

  const completa = ordenarItensDaEquivalencia(
    await db.equivalencia.findUniqueOrThrow({
      where: { id: criada.id },
      include: INCLUDE_COMPLETO,
    }),
  );
  await auditar({
    usuarioId,
    acao: "equivalencia.criar",
    entidade: "Equivalencia",
    entidadeId: completa.id,
    cursoId: completa.cursoId,
    depois: resumoAuditoria(completa),
  });
  return completa;
}

/**
 * Mudar a substância de uma equivalência já decidida reabre a análise e volta a carga para a soma da
 * origem. Editar só as observações não mexe no status nem na carga.
 */
function calcularEdicao(
  atual: EquivalenciaComItens,
  itensNovos: { origemChaves: string[]; equivalenteChaves: string[] },
  cargaDaOrigem: number,
): { reabreAnalise: boolean; cargaHoraria: number | null } {
  const mudou = mudouASubstancia(
    {
      origem: new Set(atual.itens.filter((i) => i.lado === "ORIGEM").map(chaveTipadaDoItem)),
      equivalente: new Set(
        atual.itens.filter((i) => i.lado === "EQUIVALENTE").map(chaveTipadaDoItem),
      ),
      tipo: atual.tipo,
    },
    {
      origem: new Set(itensNovos.origemChaves),
      equivalente: new Set(itensNovos.equivalenteChaves),
    },
  );
  return {
    reabreAnalise: mudou && atual.status !== StatusEquivalencia.EM_ANALISE,
    cargaHoraria: mudou ? cargaDaOrigem : atual.cargaHoraria,
  };
}

export async function atualizarEquivalencia(
  id: string,
  usuarioId: string,
  dados: EquivalenciaEdicaoInput,
): Promise<EquivalenciaComItens> {
  const atual = await obterEquivalenciaParaCoordenador(id, usuarioId);
  if (atual.escopo !== EscopoEquivalencia.INTERNA) {
    throw new RegraDeNegocio(
      "Esta é uma análise externa - edite-a na área de equivalências externas.",
    );
  }
  const antes = resumoAuditoria(atual);

  const { cursoOrigemId, cargaHorariaSugerida } = await validarItens(dados);
  if (cursoOrigemId !== atual.cursoId) {
    await exigirCoordenacaoDoCurso(usuarioId, cursoOrigemId);
  }
  await garantirNaoDuplicada(
    dados.origemDisciplinaIds,
    dados.equivalenteDisciplinaIds.map((did) => `i:${did}`),
    id,
  );

  const { reabreAnalise, cargaHoraria } = calcularEdicao(
    atual,
    {
      origemChaves: semDuplicados(dados.origemDisciplinaIds).map((d) => `i:${d}`),
      equivalenteChaves: semDuplicados(dados.equivalenteDisciplinaIds).map(
        (d) => `i:${d}`,
      ),
    },
    cargaHorariaSugerida,
  );

  await db.$transaction(async (tx) => {
    await tx.equivalenciaItem.deleteMany({ where: { equivalenciaId: id } });
    await tx.equivalenciaItem.createMany({ data: dadosItens(dados, id) });
    await tx.equivalencia.update({
      where: { id },
      data: {
        cursoId: cursoOrigemId,
        tipo: TipoEquivalencia.TOTAL,
        cargaHoraria,
        observacoes: dados.observacoes ?? null,
        ...(reabreAnalise
          ? { status: StatusEquivalencia.EM_ANALISE, analisadoEm: null }
          : {}),
      },
    });
  });

  const completa = ordenarItensDaEquivalencia(
    await db.equivalencia.findUniqueOrThrow({
      where: { id },
      include: INCLUDE_COMPLETO,
    }),
  );
  await auditar({
    usuarioId,
    acao: "equivalencia.atualizar",
    entidade: "Equivalencia",
    entidadeId: id,
    cursoId: completa.cursoId,
    antes,
    depois: resumoAuditoria(completa),
  });
  return completa;
}

export async function criarEquivalenciaExterna(
  usuarioId: string,
  dados: EquivalenciaExternaInput,
): Promise<EquivalenciaComItens> {
  const { cursoOrigemId, cargaHorariaSugerida } = await validarItensExternos(dados);
  await exigirCoordenacaoDoCurso(usuarioId, cursoOrigemId);
  await garantirNaoDuplicada(
    dados.origemDisciplinaIds,
    dados.disciplinaExternaIds.map((id) => `e:${id}`),
    null,
  );

  const aprovadaNaCriacao = dados.statusInicial === StatusEquivalencia.APROVADA;

  const criada = await db.$transaction(async (tx) => {
    const eq = await tx.equivalencia.create({
      data: {
        cursoId: cursoOrigemId,
        escopo: EscopoEquivalencia.EXTERNA,
        tipo: TipoEquivalencia.TOTAL,
        cargaHoraria: cargaHorariaSugerida,
        observacoes: dados.observacoes ?? null,
        status: dados.statusInicial,
        analisadoEm: aprovadaNaCriacao ? new Date() : null,
      },
    });
    await tx.equivalenciaItem.createMany({
      data: dadosItensExternos(dados, eq.id),
    });
    return eq;
  });

  const completa = ordenarItensDaEquivalencia(
    await db.equivalencia.findUniqueOrThrow({
      where: { id: criada.id },
      include: INCLUDE_COMPLETO,
    }),
  );
  await auditar({
    usuarioId,
    acao: "equivalencia.criar",
    entidade: "Equivalencia",
    entidadeId: completa.id,
    cursoId: completa.cursoId,
    depois: resumoAuditoria(completa),
  });
  return completa;
}

export async function atualizarEquivalenciaExterna(
  id: string,
  usuarioId: string,
  dados: EquivalenciaExternaEdicaoInput,
): Promise<EquivalenciaComItens> {
  const atual = await obterEquivalenciaParaCoordenador(id, usuarioId);
  if (atual.escopo !== EscopoEquivalencia.EXTERNA) {
    throw new RegraDeNegocio(
      "Esta é uma equivalência interna - edite-a na área de equivalências.",
    );
  }
  const antes = resumoAuditoria(atual);

  const { cursoOrigemId, cargaHorariaSugerida } = await validarItensExternos(dados);
  if (cursoOrigemId !== atual.cursoId) {
    await exigirCoordenacaoDoCurso(usuarioId, cursoOrigemId);
  }
  await garantirNaoDuplicada(
    dados.origemDisciplinaIds,
    dados.disciplinaExternaIds.map((did) => `e:${did}`),
    id,
  );

  const { reabreAnalise, cargaHoraria } = calcularEdicao(
    atual,
    {
      origemChaves: semDuplicados(dados.origemDisciplinaIds).map((d) => `i:${d}`),
      equivalenteChaves: semDuplicados(dados.disciplinaExternaIds).map(
        (d) => `e:${d}`,
      ),
    },
    cargaHorariaSugerida,
  );

  await db.$transaction(async (tx) => {
    await tx.equivalenciaItem.deleteMany({ where: { equivalenciaId: id } });
    await tx.equivalenciaItem.createMany({
      data: dadosItensExternos(dados, id),
    });
    await tx.equivalencia.update({
      where: { id },
      data: {
        cursoId: cursoOrigemId,
        tipo: TipoEquivalencia.TOTAL,
        cargaHoraria,
        observacoes: dados.observacoes ?? null,
        ...(reabreAnalise
          ? { status: StatusEquivalencia.EM_ANALISE, analisadoEm: null }
          : {}),
      },
    });
  });

  const completa = ordenarItensDaEquivalencia(
    await db.equivalencia.findUniqueOrThrow({
      where: { id },
      include: INCLUDE_COMPLETO,
    }),
  );
  await auditar({
    usuarioId,
    acao: "equivalencia.atualizar",
    entidade: "Equivalencia",
    entidadeId: id,
    cursoId: completa.cursoId,
    antes,
    depois: resumoAuditoria(completa),
  });
  return completa;
}

export async function inativarEquivalencia(
  id: string,
  usuarioId: string,
): Promise<EquivalenciaComItens> {
  const atual = await obterEquivalenciaParaCoordenador(id, usuarioId);
  if (!atual.ativa) throw new RegraDeNegocio("Equivalência já está inativa.");

  const atualizada = await db.equivalencia.update({
    where: { id },
    data: { ativa: false },
    include: INCLUDE_COMPLETO,
  });
  await auditar({
    usuarioId,
    acao: "equivalencia.inativar",
    entidade: "Equivalencia",
    entidadeId: id,
    cursoId: atual.cursoId,
    antes: { ativa: true },
    depois: { ativa: false },
  });
  return atualizada;
}

export async function reativarEquivalencia(
  id: string,
  usuarioId: string,
): Promise<EquivalenciaComItens> {
  const atual = await obterEquivalenciaParaCoordenador(id, usuarioId);
  if (atual.ativa) throw new RegraDeNegocio("Equivalência já está ativa.");

  const atualizada = await db.equivalencia.update({
    where: { id },
    data: { ativa: true },
    include: INCLUDE_COMPLETO,
  });
  await auditar({
    usuarioId,
    acao: "equivalencia.reativar",
    entidade: "Equivalencia",
    entidadeId: id,
    cursoId: atual.cursoId,
    antes: { ativa: false },
    depois: { ativa: true },
  });
  return atualizada;
}

export async function excluirEquivalencia(
  id: string,
  usuarioId: string,
): Promise<{ escopo: EscopoEquivalencia }> {
  const atual = await obterEquivalenciaParaCoordenador(id, usuarioId);
  const recusa = recusaDeExclusao(atual.chaveImportacao);
  if (recusa) throw new RegraDeNegocio(recusa);
  const antes = resumoAuditoria(atual);

  await db.equivalencia.delete({ where: { id } });

  await auditar({
    usuarioId,
    acao: "equivalencia.excluir",
    entidade: "Equivalencia",
    entidadeId: id,
    cursoId: atual.cursoId,
    antes: { ...antes, parecer: atual.parecer },
  });
  return { escopo: atual.escopo };
}

async function obterAtivaParaDecisao(
  id: string,
  usuarioId: string,
): Promise<EquivalenciaComItens> {
  const atual = await obterEquivalenciaParaCoordenador(id, usuarioId);
  if (!atual.ativa) {
    throw new RegraDeNegocio(
      "Equivalência inativa não pode ser decidida. Reative-a antes.",
    );
  }
  return atual;
}

export async function aprovarEquivalencia(
  id: string,
  usuarioId: string,
  parecer: string | null,
): Promise<EquivalenciaComItens> {
  const atual = await obterAtivaParaDecisao(id, usuarioId);
  if (atual.status !== StatusEquivalencia.EM_ANALISE) {
    throw new RegraDeNegocio(
      "Só análises em andamento podem ser aprovadas. Reabra a análise para decidir novamente.",
    );
  }

  const atualizada = await db.equivalencia.update({
    where: { id },
    data: {
      status: StatusEquivalencia.APROVADA,
      parecer,
      analisadoEm: new Date(),
    },
    include: INCLUDE_COMPLETO,
  });
  await auditar({
    usuarioId,
    acao: "equivalencia.aprovar",
    entidade: "Equivalencia",
    entidadeId: id,
    cursoId: atual.cursoId,
    antes: { status: atual.status, parecer: atual.parecer },
    depois: { status: atualizada.status, parecer: atualizada.parecer },
  });
  return atualizada;
}

export async function rejeitarEquivalencia(
  id: string,
  usuarioId: string,
  parecer: string,
): Promise<EquivalenciaComItens> {
  if (!parecer.trim()) {
    throw new RegraDeNegocio("Obrigatório para rejeitar. Escreva o parecer.", "parecer");
  }
  const atual = await obterAtivaParaDecisao(id, usuarioId);
  if (atual.status !== StatusEquivalencia.EM_ANALISE) {
    throw new RegraDeNegocio(
      "Só análises em andamento podem ser rejeitadas. Reabra a análise para decidir novamente.",
    );
  }

  const atualizada = await db.equivalencia.update({
    where: { id },
    data: {
      status: StatusEquivalencia.REJEITADA,
      parecer: parecer.trim(),
      analisadoEm: new Date(),
    },
    include: INCLUDE_COMPLETO,
  });
  await auditar({
    usuarioId,
    acao: "equivalencia.rejeitar",
    entidade: "Equivalencia",
    entidadeId: id,
    cursoId: atual.cursoId,
    antes: { status: atual.status, parecer: atual.parecer },
    depois: { status: atualizada.status, parecer: atualizada.parecer },
  });
  return atualizada;
}

export async function reabrirEquivalencia(
  id: string,
  usuarioId: string,
): Promise<EquivalenciaComItens> {
  const atual = await obterAtivaParaDecisao(id, usuarioId);
  if (atual.status === StatusEquivalencia.EM_ANALISE) {
    throw new RegraDeNegocio("A análise já está em andamento.");
  }

  const atualizada = await db.equivalencia.update({
    where: { id },
    data: { status: StatusEquivalencia.EM_ANALISE, analisadoEm: null },
    include: INCLUDE_COMPLETO,
  });
  await auditar({
    usuarioId,
    acao: "equivalencia.reabrir",
    entidade: "Equivalencia",
    entidadeId: id,
    cursoId: atual.cursoId,
    antes: { status: atual.status },
    depois: { status: atualizada.status },
  });
  return atualizada;
}

export interface FiltrosEquivalencias {
  cursoId?: string;
  matrizCurricularId?: string;
  cursoEquivalenteId?: string;
  origemDisciplinaIds?: readonly string[];
  busca?: string;
}

export async function listarEquivalenciasDoCurriculo(
  filtros: Pick<FiltrosEquivalencias, "cursoId" | "matrizCurricularId" | "busca">,
) {
  const busca = filtros.busca?.trim();
  const contem = { contains: busca, mode: "insensitive" as const };
  return db.equivalenciaDoSie.findMany({
    where: {
      origem: {
        ativa: true,
        ...(filtros.matrizCurricularId ? { matrizCurricularId: filtros.matrizCurricularId } : {}),
        matriz: {
          ativa: true,
          status: { in: [StatusMatriz.PUBLICADA, StatusMatriz.ARQUIVADA] },
          ...(filtros.cursoId && !filtros.matrizCurricularId ? { cursoId: filtros.cursoId } : {}),
        },
      },
      ...(busca
        ? {
            OR: [
              { origem: { codigo: contem } },
              { origem: { nome: contem } },
              { itens: { some: { OR: [{ codigo: contem }, { nome: contem }] } } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      motivo: true,
      campus: true,
      origem: { select: { codigo: true, nome: true, matriz: { select: { nome: true } } } },
      itens: { select: { codigo: true, nome: true }, orderBy: { codigo: "asc" } },
    },
    orderBy: [{ origem: { codigo: "asc" } }, { conjunto: "asc" }],
  });
}

export async function listarEquivalenciasParaAluno(
  filtros: FiltrosEquivalencias = {},
): Promise<EquivalenciaConsultaLinha[]> {
  const busca = filtros.busca?.trim();

  // Usa um AND explícito porque cada filtro acrescenta o próprio `itens.some`, e, num objeto só, a
  // chave `itens` de um filtro sobrescreveria a do outro.
  const and: Prisma.EquivalenciaWhereInput[] = [];
  if (filtros.matrizCurricularId) {
    and.push({
      itens: {
        some: {
          lado: "ORIGEM",
          disciplina: { matrizCurricularId: filtros.matrizCurricularId },
        },
      },
    });
  } else if (filtros.cursoId) {
    and.push({
      itens: {
        some: { lado: "ORIGEM", disciplina: { matriz: { cursoId: filtros.cursoId } } },
      },
    });
  }
  if (filtros.cursoEquivalenteId) {
    and.push({
      itens: {
        some: {
          lado: "EQUIVALENTE",
          disciplina: { matriz: { cursoId: filtros.cursoEquivalenteId } },
        },
      },
    });
  }
  if (filtros.origemDisciplinaIds) {
    and.push({ itens: { some: { lado: "ORIGEM", disciplinaId: { in: [...filtros.origemDisciplinaIds] } } } });
  }
  if (busca) {
    and.push({
      itens: {
        some: {
          OR: [
            { disciplina: { codigo: { contains: busca, mode: "insensitive" } } },
            { disciplina: { nome: { contains: busca, mode: "insensitive" } } },
          ],
        },
      },
    });
  }

  const linhas = await db.equivalencia.findMany({
    where: {
      ativa: true,
      status: StatusEquivalencia.APROVADA,
      escopo: EscopoEquivalencia.INTERNA,
      ...(and.length ? { AND: and } : {}),
    },
    include: INCLUDE_COMPLETO,
    orderBy: [{ atualizadoEm: "desc" }],
  });

  return linhas.map(ordenarItensDaEquivalencia).map(linhaDaConsulta);
}

function linhaDaConsulta(eq: EquivalenciaComItens): EquivalenciaConsultaLinha {
  return {
    id: eq.id,
    tipo: eq.tipo,
    cargaHoraria: eq.cargaHoraria,
    observacoes: eq.observacoes,
    origem: disciplinasInternasDoLado(eq.itens, LadoEquivalencia.ORIGEM),
    equivalentes: disciplinasInternasDoLado(eq.itens, LadoEquivalencia.EQUIVALENTE),
  };
}

export async function obterEquivalenciaParaAluno(
  id: string,
): Promise<{ linha: EquivalenciaConsultaLinha; ementas: Record<string, string | null> } | null> {
  const eq = await db.equivalencia.findFirst({
    where: { id, ativa: true, status: StatusEquivalencia.APROVADA, escopo: EscopoEquivalencia.INTERNA },
    include: INCLUDE_COMPLETO,
  });
  if (!eq) return null;
  const ids = eq.itens.flatMap((i) => (i.disciplina ? [i.disciplina.id] : []));
  const detalhes = await db.disciplinaDetalhe.findMany({
    where: { disciplinaId: { in: ids } },
    select: { disciplinaId: true, ementa: true },
  });
  const ementas: Record<string, string | null> = Object.fromEntries(ids.map((d) => [d, null]));
  for (const d of detalhes) ementas[d.disciplinaId] = d.ementa?.trim() || null;
  return { linha: linhaDaConsulta(ordenarItensDaEquivalencia(eq)), ementas };
}

export async function listarCursosComEquivalencias(): Promise<CursoComUniversidade[]> {
  return db.curso.findMany({
    where: {
      ativo: true,
      equivalencias: {
        some: {
          ativa: true,
          status: StatusEquivalencia.APROVADA,
          escopo: EscopoEquivalencia.INTERNA,
        },
      },
    },
    include: { universidade: true },
    orderBy: [{ universidade: { sigla: "asc" } }, { nome: "asc" }],
  });
}

export async function listarCursosEquivalentesDisponiveis(): Promise<
  CursoComUniversidade[]
> {
  return db.curso.findMany({
    where: {
      ativo: true,
      matrizes: {
        some: {
          disciplinas: {
            some: {
              equivalenciaItens: {
                some: {
                  lado: "EQUIVALENTE",
                  equivalencia: {
                    ativa: true,
                    status: StatusEquivalencia.APROVADA,
                    escopo: EscopoEquivalencia.INTERNA,
                  },
                },
              },
            },
          },
        },
      },
    },
    include: { universidade: true },
    orderBy: [{ universidade: { sigla: "asc" } }, { nome: "asc" }],
  });
}

