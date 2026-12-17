import {
  Prisma,
  StatusMatriz,
  StatusValidacaoDado,
  type Curso,
  type MatrizCurricular,
  type Universidade,
  type Disciplina,
} from "@prisma/client";

import { db } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import {
  RecursoDuplicado,
  RecursoNaoEncontrado,
  RegraDeNegocio,
} from "@/lib/erros";
import { exigirCoordenacaoDoCurso } from "@/lib/auth/permissoes";
import { detectarCiclo } from "@/lib/grafo";
import { RECUSA_DISCIPLINA, regrasDaDisciplina } from "@/modules/disciplinas/regras";
import { reaplicarEquivalenciasDoSie } from "@/modules/importacao-sie/equivalencias-service";

import { avaliarExclusaoMatriz, type AvaliacaoExclusao, type LigacoesMatriz } from "./exclusao";
import { resumirPublicacao, type ResumoPublicacao } from "./publicacao";
import type { MatrizDuplicacaoInput, MatrizEdicaoInput, MatrizInput } from "./schemas";

const jaExisteAno = (ano: number) =>
  new RecursoDuplicado(`Já existe uma matriz deste curso com início em ${ano}.`, "anoInicio");

export type MatrizComCurso = MatrizCurricular & {
  curso: Curso & { universidade: Universidade };
};

export type MatrizComDisciplinas = MatrizComCurso & {
  disciplinas: Disciplina[];
};

function normalizarMeta<T extends { nome: string; anoInicio: number }>(d: T): T {
  return { ...d, nome: d.nome.trim() };
}

function cargaDaMatriz(m: { chExigida: number | null; chOptativas: number | null; chComplementares: number | null }) {
  return { chExigida: m.chExigida, chOptativas: m.chOptativas, chComplementares: m.chComplementares };
}

export async function obterMatrizParaCoordenador(
  id: string,
  usuarioId: string,
): Promise<MatrizComDisciplinas> {
  const matriz = await db.matrizCurricular.findUnique({
    where: { id },
    include: {
      curso: { include: { universidade: true } },
      disciplinas: {
        orderBy: [{ ativa: "desc" }, { periodoRecomendado: "asc" }, { codigo: "asc" }],
      },
    },
  });
  if (!matriz) throw new RecursoNaoEncontrado("Matriz");
  await exigirCoordenacaoDoCurso(usuarioId, matriz.cursoId);
  return matriz;
}

export async function criarMatriz(
  usuarioId: string,
  dados: MatrizInput,
): Promise<MatrizComCurso> {
  await exigirCoordenacaoDoCurso(usuarioId, dados.cursoId);

  const curso = await db.curso.findUnique({ where: { id: dados.cursoId } });
  if (!curso) throw new RecursoNaoEncontrado("Curso");
  if (!curso.ativo) {
    throw new RegraDeNegocio("Não é possível criar matriz em curso inativo.");
  }

  const norm = normalizarMeta(dados);
  let criada: MatrizComCurso;
  try {
    criada = await db.matrizCurricular.create({
      data: {
        cursoId: norm.cursoId,
        nome: norm.nome,
        anoInicio: norm.anoInicio,
        qtdePeriodos: norm.qtdePeriodos,
        chExigida: norm.chExigida,
        chOptativas: norm.chOptativas,
        chComplementares: norm.chComplementares,
      },
      include: { curso: { include: { universidade: true } } },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw jaExisteAno(norm.anoInicio);
    }
    throw e;
  }
  await auditar({
    usuarioId,
    acao: "matriz.criar",
    entidade: "MatrizCurricular",
    entidadeId: criada.id,
    cursoId: criada.cursoId,
    depois: {
      nome: criada.nome,
      anoInicio: criada.anoInicio,
      qtdePeriodos: criada.qtdePeriodos,
      ...cargaDaMatriz(criada),
    },
  });
  return criada;
}

export async function atualizarMetaMatriz(
  id: string,
  usuarioId: string,
  dados: MatrizEdicaoInput,
): Promise<MatrizComCurso> {
  const matriz = await obterMatrizParaCoordenador(id, usuarioId);

  if (matriz.status !== StatusMatriz.RASCUNHO) {
    throw new RegraDeNegocio("Nome, ano, períodos e carga horária só mudam em matrizes em rascunho.");
  }

  const norm = normalizarMeta(dados);

  if (norm.qtdePeriodos < matriz.qtdePeriodos) {
    const acima = [
      ...new Set(
        matriz.disciplinas
          .flatMap((d) => [d.periodoVisual, d.periodoRecomendado])
          .filter((p) => p > norm.qtdePeriodos),
      ),
    ].sort((a, b) => a - b);
    if (acima.length > 0) {
      const quais =
        acima.length === 1
          ? `do ${acima[0]}º período`
          : `dos períodos ${acima.slice(0, -1).map((p) => `${p}º`).join(", ")} e ${acima[acima.length - 1]}º`;
      throw new RegraDeNegocio(`Mova as disciplinas ${quais} antes de reduzir.`, "qtdePeriodos");
    }
  }

  let atualizada: MatrizComCurso;
  try {
    atualizada = await db.matrizCurricular.update({
      where: { id },
      data: {
        nome: norm.nome,
        anoInicio: norm.anoInicio,
        qtdePeriodos: norm.qtdePeriodos,
        chExigida: norm.chExigida,
        chOptativas: norm.chOptativas,
        chComplementares: norm.chComplementares,
      },
      include: { curso: { include: { universidade: true } } },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw jaExisteAno(norm.anoInicio);
    }
    throw e;
  }
  await auditar({
    usuarioId,
    acao: "matriz.atualizar",
    entidade: "MatrizCurricular",
    entidadeId: id,
    cursoId: atualizada.cursoId,
    antes: {
      nome: matriz.nome,
      anoInicio: matriz.anoInicio,
      qtdePeriodos: matriz.qtdePeriodos,
      ...cargaDaMatriz(matriz),
    },
    depois: {
      nome: atualizada.nome,
      anoInicio: atualizada.anoInicio,
      qtdePeriodos: atualizada.qtdePeriodos,
      ...cargaDaMatriz(atualizada),
    },
  });
  return atualizada;
}

export async function aplicarVisualComoOficial(
  id: string,
  usuarioId: string,
): Promise<{ atualizadas: number }> {
  const matriz = await obterMatrizParaCoordenador(id, usuarioId);
  if (matriz.status !== StatusMatriz.RASCUNHO) {
    throw new RegraDeNegocio(
      "Só é possível promover o visual em matrizes em rascunho.",
    );
  }
  const resultado = await sincronizarVisualNaRegraOficial(id);
  if (resultado.atualizadas > 0) {
    await auditar({
      usuarioId,
      acao: "matriz.aplicar_visual",
      entidade: "MatrizCurricular",
      entidadeId: id,
      cursoId: matriz.cursoId,
      depois: { atualizadas: resultado.atualizadas },
    });
  }
  return resultado;
}

/**
 * Copia periodoVisual para periodoRecomendado onde os dois divergem. Usa SQL bruto porque o
 * updateMany do Prisma não faz SET col = outraCol.
 */
async function sincronizarVisualNaRegraOficial(
  matrizId: string,
): Promise<{ atualizadas: number }> {
  const atualizadas = await db.$executeRaw`
    UPDATE "Disciplina"
    SET "periodoRecomendado" = "periodoVisual",
        "atualizadoEm" = now()
    WHERE "matrizCurricularId" = ${matrizId}
      AND "periodoRecomendado" <> "periodoVisual"
  `;
  return { atualizadas };
}

export async function publicarMatriz(
  id: string,
  usuarioId: string,
): Promise<MatrizComCurso> {
  const matriz = await obterMatrizParaCoordenador(id, usuarioId);

  if (matriz.status === StatusMatriz.PUBLICADA) {
    throw new RegraDeNegocio("Matriz já está publicada.");
  }
  if (matriz.status === StatusMatriz.ARQUIVADA) {
    throw new RegraDeNegocio(
      "Matriz arquivada não pode ser republicada. Crie uma nova versão.",
    );
  }

  const disciplinasAtivas = matriz.disciplinas.filter((d) => d.ativa).length;
  if (disciplinasAtivas === 0) {
    throw new RegraDeNegocio(
      "Adicione ao menos uma disciplina ativa antes de publicar.",
    );
  }

  const sincronizadas = await sincronizarVisualNaRegraOficial(id);

  const publicada = await db.matrizCurricular.update({
    where: { id },
    data: { status: StatusMatriz.PUBLICADA, publicadoEm: new Date() },
    include: { curso: { include: { universidade: true } } },
  });
  await auditar({
    usuarioId,
    acao: "matriz.publicar",
    entidade: "MatrizCurricular",
    entidadeId: id,
    cursoId: publicada.cursoId,
    depois: {
      status: publicada.status,
      publicadoEm: publicada.publicadoEm,
      disciplinasSincronizadas: sincronizadas.atualizadas,
    },
  });
  // As equivalências que esperavam por esta matriz são gravadas agora. Se falharem, a publicação não é
  // desfeita, e reenviar o currículo refaz o que faltou.
  try {
    await reaplicarEquivalenciasDoSie(id, usuarioId);
  } catch (e) {
    console.error("[matriz] equivalências do currículo não reaplicadas ao publicar", e);
  }
  return publicada;
}

export async function inserirPeriodoNoMeio(
  matrizId: string,
  usuarioId: string,
  posicao: number,
): Promise<MatrizComCurso> {
  const matriz = await obterMatrizParaCoordenador(matrizId, usuarioId);
  if (!regrasDaDisciplina(matriz.status).inserirPeriodo) {
    throw new RegraDeNegocio(RECUSA_DISCIPLINA.inserirPeriodo);
  }
  if (!Number.isInteger(posicao) || posicao < 1 || posicao > matriz.qtdePeriodos + 1) {
    throw new RegraDeNegocio(
      `Posição inválida (use de 1 a ${matriz.qtdePeriodos + 1}).`,
    );
  }
  if (matriz.qtdePeriodos >= 20) {
    throw new RegraDeNegocio("A matriz já tem o máximo de 20 períodos.");
  }

  await db.$transaction(async (tx) => {
    await tx.disciplina.updateMany({
      where: { matrizCurricularId: matrizId, periodoVisual: { gte: posicao } },
      data: { periodoVisual: { increment: 1 } },
    });
    await tx.disciplina.updateMany({
      where: {
        matrizCurricularId: matrizId,
        periodoRecomendado: { gte: posicao },
      },
      data: { periodoRecomendado: { increment: 1 } },
    });
    await tx.matrizCurricular.update({
      where: { id: matrizId },
      data: { qtdePeriodos: matriz.qtdePeriodos + 1 },
    });
  });

  const atualizada = await db.matrizCurricular.findUniqueOrThrow({
    where: { id: matrizId },
    include: { curso: { include: { universidade: true } } },
  });
  await auditar({
    usuarioId,
    acao: "matriz.inserir_periodo",
    entidade: "MatrizCurricular",
    entidadeId: matrizId,
    cursoId: matriz.cursoId,
    antes: { nome: matriz.nome, qtdePeriodos: matriz.qtdePeriodos },
    depois: { nome: matriz.nome, qtdePeriodos: atualizada.qtdePeriodos, posicaoInserida: posicao },
  });
  return atualizada;
}

export async function arquivarMatriz(
  id: string,
  usuarioId: string,
): Promise<MatrizComCurso> {
  const matriz = await obterMatrizParaCoordenador(id, usuarioId);

  if (matriz.status === StatusMatriz.ARQUIVADA) {
    throw new RegraDeNegocio("Matriz já está arquivada.");
  }

  const arquivada = await db.matrizCurricular.update({
    where: { id },
    data: { status: StatusMatriz.ARQUIVADA },
    include: { curso: { include: { universidade: true } } },
  });
  await auditar({
    usuarioId,
    acao: "matriz.arquivar",
    entidade: "MatrizCurricular",
    entidadeId: id,
    cursoId: arquivada.cursoId,
    antes: { status: matriz.status },
    depois: { status: arquivada.status },
  });
  return arquivada;
}

export async function verificarExclusaoMatriz(
  id: string,
  status: StatusMatriz,
): Promise<{ ligacoes: LigacoesMatriz; avaliacao: AvaliacaoExclusao }> {
  const daMatriz = { disciplina: { matrizCurricularId: id } };
  const [ofertas, periodos, historicos, equivalencias, alunosNoPerfil, disciplinas, preRequisitos] = await Promise.all([
    db.ofertaDisciplina.count({ where: daMatriz }),
    db.periodoLetivo.findMany({
      where: { ofertas: { some: daMatriz } },
      select: { nome: true },
      orderBy: [{ ano: "desc" }, { semestre: "desc" }],
    }),
    db.historicoAlunoDisciplina.count({ where: daMatriz }),
    db.equivalenciaItem.count({ where: daMatriz }),
    db.usuario.count({ where: { matrizCurricularId: id } }),
    db.disciplina.count({ where: { matrizCurricularId: id } }),
    db.preRequisitoDisciplina.count({ where: { matrizCurricularId: id } }),
  ]);
  const ligacoes: LigacoesMatriz = {
    ofertas,
    periodosComOferta: periodos.map((p) => p.nome),
    historicos,
    equivalencias,
    alunosNoPerfil,
    disciplinas,
    preRequisitos,
  };
  return { ligacoes, avaliacao: avaliarExclusaoMatriz(ligacoes, status) };
}

export async function excluirMatriz(
  id: string,
  usuarioId: string,
): Promise<{ nome: string; cursoId: string }> {
  const matriz = await obterMatrizParaCoordenador(id, usuarioId);
  const { avaliacao } = await verificarExclusaoMatriz(id, matriz.status);
  if (!avaliacao.permitido) throw new RegraDeNegocio(avaliacao.recusa);

  try {
    await db.matrizCurricular.delete({ where: { id } });
  } catch (e) {
    // Uma trava de integridade que as checagens acima não previram vira erro de domínio, e não erro 500.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003") {
      throw new RegraDeNegocio(
        "Não é possível excluir esta matriz: existem dados ligados a ela. Arquive a matriz em vez de excluí-la.",
      );
    }
    throw e;
  }

  await auditar({
    usuarioId,
    acao: "matriz.excluir",
    entidade: "MatrizCurricular",
    entidadeId: id,
    cursoId: matriz.cursoId,
    antes: {
      nome: matriz.nome,
      status: matriz.status,
      anoInicio: matriz.anoInicio,
      qtdePeriodos: matriz.qtdePeriodos,
      disciplinas: matriz.disciplinas.length,
    },
  });

  return { nome: matriz.nome, cursoId: matriz.cursoId };
}

export async function duplicarMatriz(
  origemId: string,
  usuarioId: string,
  dados: MatrizDuplicacaoInput,
): Promise<MatrizComCurso> {
  const origem = await obterMatrizParaCoordenador(origemId, usuarioId);
  const novoNome = dados.novoNome.trim();

  const nova = await db.$transaction(
    async (tx) => {
      let criada;
      try {
        criada = await tx.matrizCurricular.create({
          data: {
            cursoId: origem.cursoId,
            nome: novoNome,
            anoInicio: dados.novoAnoInicio,
            qtdePeriodos: origem.qtdePeriodos,
            ...cargaDaMatriz(origem),
          },
          include: { curso: { include: { universidade: true } } },
        });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
          throw jaExisteAno(dados.novoAnoInicio);
        }
        throw e;
      }

      const coluna = (d: Disciplina) =>
        origem.status === StatusMatriz.RASCUNHO ? d.periodoVisual : d.periodoRecomendado;
      const ordenadas = [...origem.disciplinas].sort(
        (a, b) => coluna(a) - coluna(b) || a.ordemVisual - b.ordemVisual || a.codigo.localeCompare(b.codigo),
      );
      const proxima = new Map<number, number>();
      const detalhes = await tx.disciplinaDetalhe.findMany({
        where: { disciplinaId: { in: origem.disciplinas.map((d) => d.id) } },
      });
      const detalheDe = new Map(detalhes.map((x) => [x.disciplinaId, x]));
      const mapaIds = new Map<string, string>();
      for (const d of ordenadas) {
        const c = coluna(d);
        const ordem = proxima.get(c) ?? 0;
        proxima.set(c, ordem + 1);
        const detalhe = detalheDe.get(d.id);
        const novaDisciplina = await tx.disciplina.create({
          data: {
            matrizCurricularId: criada.id,
            codigo: d.codigo,
            nome: d.nome,
            periodoRecomendado: d.periodoRecomendado,
            periodoVisual: c,
            ordemVisual: ordem,
            cargaHoraria: d.cargaHoraria,
            tipo: d.tipo,
            cor: d.cor,
            ativa: d.ativa,
            chTeorica: d.chTeorica,
            chPratica: d.chPratica,
            unidadeOfertante: d.unidadeOfertante,
            ...(detalhe
              ? {
                  detalhe: {
                    create: {
                      ementa: detalhe.ementa,
                      objetivos: detalhe.objetivos,
                      programa: detalhe.programa,
                      bibliografiaBasica: detalhe.bibliografiaBasica,
                      bibliografiaComplementar: detalhe.bibliografiaComplementar,
                      nucleoFormacao: detalhe.nucleoFormacao,
                      preRequisitosTexto: detalhe.preRequisitosTexto,
                      coRequisitosTexto: detalhe.coRequisitosTexto,
                      statusValidacao: detalhe.statusValidacao,
                    },
                  },
                }
              : {}),
          },
        });
        mapaIds.set(d.id, novaDisciplina.id);
      }

      // Recria os pré-requisitos com origem e destino remapeados, porque as FKs compostas exigem os dois na
      // mesma matriz.
      const preReqs = await tx.preRequisitoDisciplina.findMany({
        where: { matrizCurricularId: origem.id },
      });
      const novosPreReqs = preReqs
        .map((p) => {
          const origemNova = mapaIds.get(p.disciplinaOrigemId);
          const destinoNova = mapaIds.get(p.disciplinaDestinoId);
          if (!origemNova || !destinoNova) return null;
          return {
            matrizCurricularId: criada.id,
            disciplinaOrigemId: origemNova,
            disciplinaDestinoId: destinoNova,
            tipo: p.tipo,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
      if (novosPreReqs.length > 0) {
        await tx.preRequisitoDisciplina.createMany({ data: novosPreReqs });
      }

      return criada;
    },
    { timeout: 20000, maxWait: 10000 },
  );

  await auditar({
    usuarioId,
    acao: "matriz.duplicar",
    entidade: "MatrizCurricular",
    entidadeId: nova.id,
    cursoId: nova.cursoId,
    antes: { origemId: origem.id, origemNome: origem.nome },
    depois: {
      nome: nova.nome,
      anoInicio: nova.anoInicio,
      qtdePeriodos: nova.qtdePeriodos,
      disciplinas: origem.disciplinas.length,
    },
  });

  return nova;
}

export async function prepararPublicacao(id: string, usuarioId: string): Promise<ResumoPublicacao & { nome: string }> {
  const matriz = await obterMatrizParaCoordenador(id, usuarioId);
  const [outras, arestas] = await Promise.all([
    db.matrizCurricular.findMany({
      where: { cursoId: matriz.cursoId, status: StatusMatriz.PUBLICADA, id: { not: id } },
      select: { nome: true, anoInicio: true },
    }),
    db.preRequisitoDisciplina.findMany({
      where: { matrizCurricularId: id },
      select: { disciplinaOrigemId: true, disciplinaDestinoId: true, tipo: true },
    }),
  ]);
  const codigoDe = new Map(matriz.disciplinas.map((d) => [d.id, d.codigo]));
  const ciclo = detectarCiclo(
    arestas.map((a) => ({ origem: a.disciplinaOrigemId, destino: a.disciplinaDestinoId, tipo: a.tipo })),
  );
  return {
    nome: matriz.nome,
    ...resumirPublicacao({
      anoInicio: matriz.anoInicio,
      disciplinas: matriz.disciplinas,
      outrasPublicadas: outras,
      ciclo: ciclo ? ciclo.map((x) => codigoDe.get(x) ?? x) : null,
    }),
  };
}

export async function marcarMatrizComoConferida(id: string, usuarioId: string): Promise<void> {
  const matriz = await obterMatrizParaCoordenador(id, usuarioId);
  if (matriz.status === StatusMatriz.ARQUIVADA) throw new RegraDeNegocio(RECUSA_DISCIPLINA.arquivada);
  if (matriz.statusValidacao !== StatusValidacaoDado.PENDENTE_CONFERENCIA) {
    throw new RegraDeNegocio("Esta matriz não está pendente de conferência.");
  }
  await db.$transaction([
    db.matrizCurricular.update({
      where: { id },
      data: { statusValidacao: StatusValidacaoDado.OFICIAL_CONFERIDO },
    }),
    db.disciplina.updateMany({
      where: { matrizCurricularId: id, statusValidacao: StatusValidacaoDado.PENDENTE_CONFERENCIA },
      data: { statusValidacao: StatusValidacaoDado.OFICIAL_CONFERIDO },
    }),
  ]);
  await auditar({
    usuarioId,
    acao: "matriz.conferir",
    entidade: "MatrizCurricular",
    entidadeId: id,
    cursoId: matriz.cursoId,
    antes: { nome: matriz.nome, statusValidacao: matriz.statusValidacao },
    depois: { nome: matriz.nome, statusValidacao: StatusValidacaoDado.OFICIAL_CONFERIDO },
  });
}
