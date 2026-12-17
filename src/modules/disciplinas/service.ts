import { Prisma, StatusMatriz, type Disciplina } from "@prisma/client";

import { auditar } from "@/lib/auditoria";
import { exigirCoordenacaoDoCurso } from "@/lib/auth/permissoes";
import { db } from "@/lib/db";
import { RecursoDuplicado, RecursoNaoEncontrado, RegraDeNegocio } from "@/lib/erros";
import { detectarCiclo, type Aresta } from "@/lib/grafo";
import { avaliarExclusaoDisciplina, type AvaliacaoExclusao, type LigacoesDisciplina } from "@/modules/matrizes/exclusao";

import { erroDaDivisao } from "./carga";
import {
  alteracoesProibidas,
  diferencaPreRequisitos,
  podeEditarCampo,
  RECUSA_DISCIPLINA,
  regrasDaDisciplina,
  temDiferenca,
  type PreRequisitoDaFolha,
} from "./regras";
import type { DisciplinaInput } from "./schemas";

async function obterMatrizComPermissao(matrizId: string, usuarioId: string) {
  const matriz = await db.matrizCurricular.findUnique({
    where: { id: matrizId },
    select: { id: true, cursoId: true, status: true, qtdePeriodos: true, nome: true },
  });
  if (!matriz) throw new RecursoNaoEncontrado("Matriz");
  await exigirCoordenacaoDoCurso(usuarioId, matriz.cursoId);
  return matriz;
}

export async function obterDisciplinaParaCoordenador(
  disciplinaId: string,
  usuarioId: string,
): Promise<Disciplina & { matriz: { id: string; status: StatusMatriz; cursoId: string } }> {
  const disciplina = await db.disciplina.findUnique({
    where: { id: disciplinaId },
    include: {
      matriz: { select: { id: true, status: true, cursoId: true } },
    },
  });
  if (!disciplina) throw new RecursoNaoEncontrado("Disciplina");
  await exigirCoordenacaoDoCurso(usuarioId, disciplina.matriz.cursoId);
  return disciplina;
}

function normalizar(d: DisciplinaInput): DisciplinaInput {
  return {
    ...d,
    codigo: d.codigo.trim().toUpperCase(),
    nome: d.nome.trim(),
  };
}

const camposAuditados = (
  d: Pick<Disciplina, "codigo" | "nome" | "periodoRecomendado" | "cargaHoraria" | "chTeorica" | "chPratica" | "tipo" | "cor">,
) => ({
  codigo: d.codigo,
  nome: d.nome,
  periodoRecomendado: d.periodoRecomendado,
  cargaHoraria: d.cargaHoraria,
  chTeorica: d.chTeorica,
  chPratica: d.chPratica,
  tipo: d.tipo,
  cor: d.cor,
});

export interface SalvarDisciplina {
  dados: DisciplinaInput;
  preRequisitos?: PreRequisitoDaFolha[];
}

export async function salvarDisciplina(
  matrizId: string,
  disciplinaId: string | null,
  usuarioId: string,
  { dados, preRequisitos }: SalvarDisciplina,
): Promise<Disciplina> {
  const matriz = await obterMatrizComPermissao(matrizId, usuarioId);
  const regras = regrasDaDisciplina(matriz.status);
  const norm = normalizar(dados);
  const rascunho = matriz.status === StatusMatriz.RASCUNHO;

  const atual = disciplinaId
    ? await db.disciplina.findFirst({
        where: { id: disciplinaId, matrizCurricularId: matrizId },
        include: { detalhe: { select: { ementa: true } } },
      })
    : null;
  if (disciplinaId && !atual) throw new RecursoNaoEncontrado("Disciplina");

  const novoPeriodo = norm.periodoRecomendado;
  const periodoAtual = atual ? (rascunho ? atual.periodoVisual : atual.periodoRecomendado) : null;
  if (atual) {
    if (!regras.editar) throw new RegraDeNegocio(RECUSA_DISCIPLINA.arquivada);
    const proibidas = alteracoesProibidas(
      matriz.status,
      { ...atual, periodo: periodoAtual!, ementa: atual.detalhe?.ementa ?? null },
      { ...norm, periodo: novoPeriodo, cor: norm.cor ?? null },
    );
    if (proibidas.length) throw new RegraDeNegocio(RECUSA_DISCIPLINA.estrutura);
  } else if (!regras.criar) {
    throw new RegraDeNegocio(RECUSA_DISCIPLINA.criar);
  }
  // Teórica e prática precisam somar a carga horária, mas a soma só é conferida quando a carga muda.
  // Assim, um dado antigo que não fecha não trava a edição do resto.
  const carga = {
    cargaHoraria: norm.cargaHoraria,
    chTeorica: norm.chTeorica === undefined ? (atual?.chTeorica ?? null) : norm.chTeorica,
    chPratica: norm.chPratica === undefined ? (atual?.chPratica ?? null) : norm.chPratica,
  };
  const mudaCarga =
    !atual ||
    atual.cargaHoraria !== carga.cargaHoraria ||
    atual.chTeorica !== carga.chTeorica ||
    atual.chPratica !== carga.chPratica;
  const erroCarga = mudaCarga ? erroDaDivisao(carga) : null;
  if (erroCarga) throw new RegraDeNegocio(erroCarga.mensagem, erroCarga.campo);
  if (novoPeriodo > matriz.qtdePeriodos && novoPeriodo !== periodoAtual) {
    throw new RegraDeNegocio(
      `A matriz tem ${matriz.qtdePeriodos} períodos. Para usar o ${novoPeriodo}º, insira um período na matriz antes.`,
      "periodoRecomendado",
    );
  }

  const [codigos, arestas] = await Promise.all([
    db.disciplina.findMany({ where: { matrizCurricularId: matrizId }, select: { id: true, codigo: true } }),
    db.preRequisitoDisciplina.findMany({
      where: { matrizCurricularId: matrizId },
      select: { id: true, disciplinaOrigemId: true, disciplinaDestinoId: true, tipo: true },
    }),
  ]);
  const codigoDe = new Map(codigos.map((d) => [d.id, d.codigo]));
  const daFolha = atual ? arestas.filter((a) => a.disciplinaDestinoId === atual.id) : [];
  const diferenca = preRequisitos
    ? diferencaPreRequisitos(
        daFolha.map((a) => ({ origemId: a.disciplinaOrigemId, tipo: a.tipo })),
        preRequisitos,
      )
    : null;
  const mudaPreRequisitos = diferenca !== null && temDiferenca(diferenca);
  if (mudaPreRequisitos) {
    if (!podeEditarCampo(matriz.status, "preRequisitos")) throw new RegraDeNegocio(RECUSA_DISCIPLINA.preRequisitos);
    const origens = [...new Set(preRequisitos!.map((p) => p.origemId))];
    if (atual && origens.includes(atual.id)) {
      throw new RegraDeNegocio("Uma disciplina não pode ser pré-requisito dela mesma.", "preRequisitos");
    }
    if (origens.some((id) => !codigoDe.has(id))) {
      throw new RecursoNaoEncontrado("Pré-requisito (as disciplinas precisam ser desta matriz)");
    }
    if (atual) {
      const final: Aresta[] = [
        ...arestas
          .filter((a) => a.disciplinaDestinoId !== atual.id)
          .map((a) => ({ origem: a.disciplinaOrigemId, destino: a.disciplinaDestinoId, tipo: a.tipo })),
        ...preRequisitos!.map((p) => ({ origem: p.origemId, destino: atual.id, tipo: p.tipo })),
      ];
      const ciclo = detectarCiclo(final);
      if (ciclo) {
        const nomes = [...new Set(ciclo)].map((id) => codigoDe.get(id) ?? id).join(", ");
        throw new RegraDeNegocio(`Esses pré-requisitos criariam uma dependência circular entre ${nomes}.`, "preRequisitos");
      }
    }
  }

  const mover = atual !== null && periodoAtual !== novoPeriodo;
  let criados: Array<{ id: string; origemId: string; tipo: string }> = [];
  let salva: Disciplina;
  try {
    const r = await db.$transaction(async (tx) => {
      let d: Disciplina;
      if (!atual) {
        const ultima = await tx.disciplina.aggregate({
          where: { matrizCurricularId: matrizId, periodoVisual: novoPeriodo },
          _max: { ordemVisual: true },
        });
        d = await tx.disciplina.create({
          data: {
            matrizCurricularId: matrizId,
            codigo: norm.codigo,
            nome: norm.nome,
            periodoRecomendado: novoPeriodo,
            periodoVisual: novoPeriodo,
            ordemVisual: (ultima._max.ordemVisual ?? -1) + 1,
            cargaHoraria: norm.cargaHoraria,
            chTeorica: carga.chTeorica,
            chPratica: carga.chPratica,
            tipo: norm.tipo,
            cor: norm.cor ?? null,
            // A ementa fica em DisciplinaDetalhe (1:1) para não pesar as leituras do quadro.
            ...(norm.ementa ? { detalhe: { create: { ementa: norm.ementa } } } : {}),
          },
        });
      } else {
        let posicao: { periodoVisual: number; ordemVisual: number } | null = null;
        if (mover) {
          await tx.disciplina.updateMany({
            where: {
              matrizCurricularId: matrizId,
              periodoVisual: atual.periodoVisual,
              ordemVisual: { gt: atual.ordemVisual },
            },
            data: { ordemVisual: { decrement: 1 } },
          });
          const ultima = await tx.disciplina.aggregate({
            where: { matrizCurricularId: matrizId, periodoVisual: novoPeriodo, id: { not: atual.id } },
            _max: { ordemVisual: true },
          });
          posicao = { periodoVisual: novoPeriodo, ordemVisual: (ultima._max.ordemVisual ?? -1) + 1 };
        }
        d = await tx.disciplina.update({
          where: { id: atual.id },
          data: {
            codigo: norm.codigo,
            nome: norm.nome,
            periodoRecomendado: novoPeriodo,
            cargaHoraria: norm.cargaHoraria,
            chTeorica: carga.chTeorica,
            chPratica: carga.chPratica,
            tipo: norm.tipo,
            cor: norm.cor ?? null,
            ...(posicao ?? {}),
          },
        });
        if (norm.ementa !== undefined && (atual.detalhe?.ementa ?? null) !== norm.ementa) {
          if (atual.detalhe) {
            await tx.disciplinaDetalhe.update({ where: { disciplinaId: atual.id }, data: { ementa: norm.ementa } });
          } else if (norm.ementa !== null) {
            await tx.disciplinaDetalhe.create({ data: { disciplinaId: atual.id, ementa: norm.ementa } });
          }
        }
      }
      const novos: Array<{ id: string; origemId: string; tipo: string }> = [];
      if (mudaPreRequisitos && diferenca) {
        if (diferenca.remover.length) {
          await tx.preRequisitoDisciplina.deleteMany({
            where: { disciplinaDestinoId: d.id, disciplinaOrigemId: { in: diferenca.remover.map((x) => x.origemId) } },
          });
        }
        for (const a of diferenca.alterar) {
          await tx.preRequisitoDisciplina.updateMany({
            where: { disciplinaDestinoId: d.id, disciplinaOrigemId: a.origemId },
            data: { tipo: a.para },
          });
        }
        for (const c of diferenca.criar) {
          const p = await tx.preRequisitoDisciplina.create({
            data: { matrizCurricularId: matrizId, disciplinaOrigemId: c.origemId, disciplinaDestinoId: d.id, tipo: c.tipo },
            select: { id: true },
          });
          novos.push({ id: p.id, origemId: c.origemId, tipo: c.tipo });
        }
      }
      return { d, novos };
    });
    salva = r.d;
    criados = r.novos;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new RecursoDuplicado(`Já existe uma disciplina com o código ${norm.codigo} nesta matriz.`, "codigo");
    }
    throw e;
  }

  if (!atual) {
    await auditar({
      usuarioId,
      acao: "disciplina.criar",
      entidade: "Disciplina",
      entidadeId: salva.id,
      cursoId: matriz.cursoId,
      depois: camposAuditados(salva),
    });
  } else {
    const ementaAntes = atual.detalhe?.ementa ?? null;
    const mudouEmenta = norm.ementa !== undefined && ementaAntes !== norm.ementa;
    const antes = { ...camposAuditados(atual), ...(mudouEmenta ? { ementa: ementaAntes } : {}) };
    const depois = { ...camposAuditados(salva), ...(mudouEmenta ? { ementa: norm.ementa } : {}) };
    if (JSON.stringify(antes) !== JSON.stringify(depois)) {
      await auditar({
        usuarioId,
        acao: "disciplina.atualizar",
        entidade: "Disciplina",
        entidadeId: salva.id,
        cursoId: matriz.cursoId,
        antes,
        depois,
      });
    }
  }
  if (mudaPreRequisitos && diferenca) {
    const destino = salva.codigo;
    const par = (origemId: string, tipo: string) => ({ origem: codigoDe.get(origemId) ?? origemId, destino, tipo });
    for (const r of diferenca.remover) {
      const linha = daFolha.find((a) => a.disciplinaOrigemId === r.origemId);
      await auditar({
        usuarioId,
        acao: "pre_requisito.remover",
        entidade: "PreRequisitoDisciplina",
        entidadeId: linha?.id ?? salva.id,
        cursoId: matriz.cursoId,
        antes: par(r.origemId, r.tipo),
      });
    }
    for (const a of diferenca.alterar) {
      const linha = daFolha.find((x) => x.disciplinaOrigemId === a.origemId);
      await auditar({
        usuarioId,
        acao: "pre_requisito.atualizar",
        entidade: "PreRequisitoDisciplina",
        entidadeId: linha?.id ?? salva.id,
        cursoId: matriz.cursoId,
        antes: par(a.origemId, a.de),
        depois: par(a.origemId, a.para),
      });
    }
    for (const c of criados) {
      await auditar({
        usuarioId,
        acao: "pre_requisito.criar",
        entidade: "PreRequisitoDisciplina",
        entidadeId: c.id,
        cursoId: matriz.cursoId,
        depois: par(c.origemId, c.tipo),
      });
    }
  }
  return salva;
}

export async function verificarExclusaoDisciplina(
  disciplinaId: string,
): Promise<{ ligacoes: LigacoesDisciplina; avaliacao: AvaliacaoExclusao }> {
  const [ofertas, periodos, historicos, equivalencias, preRequisitos] = await Promise.all([
    db.ofertaDisciplina.count({ where: { disciplinaId } }),
    db.periodoLetivo.findMany({
      where: { ofertas: { some: { disciplinaId } } },
      select: { nome: true },
      orderBy: [{ ano: "desc" }, { semestre: "desc" }],
    }),
    db.historicoAlunoDisciplina.count({ where: { disciplinaId } }),
    db.equivalenciaItem.count({ where: { disciplinaId } }),
    db.preRequisitoDisciplina.count({
      where: { OR: [{ disciplinaOrigemId: disciplinaId }, { disciplinaDestinoId: disciplinaId }] },
    }),
  ]);
  const ligacoes: LigacoesDisciplina = {
    ofertas,
    periodosComOferta: periodos.map((p) => p.nome),
    historicos,
    equivalencias,
    preRequisitos,
  };
  return { ligacoes, avaliacao: avaliarExclusaoDisciplina(ligacoes) };
}

export async function excluirDisciplina(disciplinaId: string, usuarioId: string): Promise<void> {
  const disciplina = await obterDisciplinaParaCoordenador(disciplinaId, usuarioId);
  if (!regrasDaDisciplina(disciplina.matriz.status).excluir) throw new RegraDeNegocio(RECUSA_DISCIPLINA.excluir);

  const { avaliacao } = await verificarExclusaoDisciplina(disciplinaId);
  if (!avaliacao.permitido) throw new RegraDeNegocio(avaliacao.recusa);

  await db.$transaction(async (tx) => {
    await tx.disciplina.delete({ where: { id: disciplinaId } });
    await tx.disciplina.updateMany({
      where: {
        matrizCurricularId: disciplina.matrizCurricularId,
        periodoVisual: disciplina.periodoVisual,
        ordemVisual: { gt: disciplina.ordemVisual },
      },
      data: { ordemVisual: { decrement: 1 } },
    });
  });
  await auditar({
    usuarioId,
    acao: "disciplina.excluir",
    entidade: "Disciplina",
    entidadeId: disciplinaId,
    cursoId: disciplina.matriz.cursoId,
    antes: {
      codigo: disciplina.codigo,
      nome: disciplina.nome,
      periodoRecomendado: disciplina.periodoRecomendado,
    },
  });
}

export async function moverDisciplinaVisual(
  disciplinaId: string,
  usuarioId: string,
  novoPeriodoVisual: number,
  novaOrdemVisual: number,
): Promise<Disciplina> {
  const disciplina = await obterDisciplinaParaCoordenador(disciplinaId, usuarioId);

  if (!regrasDaDisciplina(disciplina.matriz.status).mover) throw new RegraDeNegocio(RECUSA_DISCIPLINA.mover);
  if (!Number.isInteger(novoPeriodoVisual) || novoPeriodoVisual < 1 || novoPeriodoVisual > 20) {
    throw new RegraDeNegocio("Período visual fora do intervalo permitido (1..20).");
  }
  if (!Number.isInteger(novaOrdemVisual) || novaOrdemVisual < 0) {
    throw new RegraDeNegocio("Ordem visual deve ser inteiro não-negativo.");
  }

  const origemPeriodo = disciplina.periodoVisual;
  const origemOrdem = disciplina.ordemVisual;
  const matrizId = disciplina.matrizCurricularId;

  let ordemFinal = novaOrdemVisual;
  await db.$transaction(async (tx) => {
    if (origemPeriodo === novoPeriodoVisual) {
      const itens = await tx.disciplina.findMany({
        where: { matrizCurricularId: matrizId, periodoVisual: origemPeriodo },
        orderBy: [{ ordemVisual: "asc" }, { codigo: "asc" }],
        select: { id: true },
      });
      const sem = itens.filter((i) => i.id !== disciplinaId).map((i) => i.id);
      const insertAt = Math.min(novaOrdemVisual, sem.length);
      sem.splice(insertAt, 0, disciplinaId);
      ordemFinal = insertAt;

      await reordenarOrdemVisualBatch(tx, matrizId, sem);
    } else {
      await tx.disciplina.updateMany({
        where: {
          matrizCurricularId: matrizId,
          periodoVisual: origemPeriodo,
          ordemVisual: { gt: origemOrdem },
        },
        data: { ordemVisual: { decrement: 1 } },
      });

      const qtdeDestino = await tx.disciplina.count({
        where: { matrizCurricularId: matrizId, periodoVisual: novoPeriodoVisual },
      });
      const insertAt = Math.min(novaOrdemVisual, qtdeDestino);
      ordemFinal = insertAt;

      await tx.disciplina.updateMany({
        where: {
          matrizCurricularId: matrizId,
          periodoVisual: novoPeriodoVisual,
          ordemVisual: { gte: insertAt },
        },
        data: { ordemVisual: { increment: 1 } },
      });

      await tx.disciplina.update({
        where: { id: disciplinaId },
        data: { periodoVisual: novoPeriodoVisual, ordemVisual: insertAt },
      });
    }
  });

  const atualizada = await db.disciplina.findUniqueOrThrow({ where: { id: disciplinaId } });
  await auditar({
    usuarioId,
    acao: "disciplina.mover_visual",
    entidade: "Disciplina",
    entidadeId: disciplinaId,
    cursoId: disciplina.matriz.cursoId,
    antes: { codigo: disciplina.codigo, periodoVisual: origemPeriodo, ordemVisual: origemOrdem },
    depois: { codigo: disciplina.codigo, periodoVisual: novoPeriodoVisual, ordemVisual: ordemFinal },
  });
  return atualizada;
}

export async function reordenarColuna(
  matrizId: string,
  usuarioId: string,
  periodoVisual: number,
  ordemDosIds: string[],
): Promise<void> {
  const matriz = await obterMatrizComPermissao(matrizId, usuarioId);
  if (!regrasDaDisciplina(matriz.status).mover) throw new RegraDeNegocio(RECUSA_DISCIPLINA.mover);

  const atuais = await db.disciplina.findMany({
    where: { matrizCurricularId: matrizId, periodoVisual },
    select: { id: true },
  });
  const conjuntoAtual = new Set(atuais.map((d) => d.id));
  const conjuntoNovo = new Set(ordemDosIds);
  if (
    conjuntoAtual.size !== conjuntoNovo.size ||
    [...conjuntoAtual].some((id) => !conjuntoNovo.has(id))
  ) {
    throw new RegraDeNegocio(
      "Lista de IDs informada não corresponde às disciplinas atuais da coluna.",
    );
  }

  await reordenarOrdemVisualBatch(db, matrizId, ordemDosIds);

  await auditar({
    usuarioId,
    acao: "matriz.reordenar_coluna",
    entidade: "MatrizCurricular",
    entidadeId: matrizId,
    cursoId: matriz.cursoId,
    depois: { nome: matriz.nome, periodoVisual, totalReordenadas: ordemDosIds.length },
  });
}

/**
 * Reordena a coluna numa única query (UPDATE ... CASE). O matrizCurricularId no WHERE impede mexer em
 * outra matriz, e o atualizadoEm é preenchido à mão porque o @updatedAt do Prisma não vale em SQL
 * bruto.
 */
async function reordenarOrdemVisualBatch(
  client: Pick<typeof db, "$executeRaw"> | Prisma.TransactionClient,
  matrizId: string,
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return;
  const casos = ids.map(
    (id, indice) => Prisma.sql`WHEN ${id} THEN ${indice}`,
  );
  await client.$executeRaw`
    UPDATE "Disciplina"
    SET "ordemVisual" = CASE "id" ${Prisma.join(casos, " ")} END,
        "atualizadoEm" = NOW()
    WHERE "id" IN (${Prisma.join(ids)})
      AND "matrizCurricularId" = ${matrizId}
  `;
}
