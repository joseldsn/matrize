/**
 * Importa o dataset sem duplicar nada: cada registro é achado pela chave natural (sigla da
 * universidade, nome do curso, ano da matriz, código da disciplina, chaveImportacao da equivalência).
 * Cada grade roda numa transação, e a simulação percorre o mesmo código e reverte no fim. Matriz
 * publicada fora do dataset nunca é tocada, pré-requisito retirado do dataset não é apagado do banco,
 * e a equivalência que a coordenação mexeu fica como ela deixou.
 */

import os from "node:os";
import {
  Prisma,
  PrismaClient,
  StatusEquivalencia,
  StatusMatriz,
  type StatusValidacaoDado,
  type TipoDisciplina,
  type TipoPreRequisito,
} from "@prisma/client";
import { disciplinaSchema } from "../../src/modules/disciplinas/schemas";
import { detectarCiclo, type Aresta } from "../../src/lib/grafo";
import {
  chaveEquivalencia,
  codigoDaChave,
  fichaTemConteudo,
  type FichaDataset,
  type GradeItemDataset,
} from "./schema";
import { NOME_DATASET, type DatasetFacom, type GradeComSlug } from "./carregar";
import { ACOES_DA_COORDENACAO, destinoDaEquivalencia } from "./equivalencias";
import { chavesAnteriores, planejarCompletacao, type PosicaoNoQuadro } from "./completar";

const PERIODO_MAX = 20;
const TIMEOUT_TRANSACAO = { timeout: 60_000, maxWait: 10_000 };
const TIMEOUT_TRANSACAO_EQUIVALENCIAS = { timeout: 300_000, maxWait: 10_000 };

export interface OpcoesImportacao {
  aplicar: boolean;
  publicar: boolean;
  atualizarConteudo: boolean;
  completarPublicada: boolean;
  grades: string[];
}

export interface RelatorioGrade {
  grade: string;
  matriz: "criada" | "reutilizada" | "pulada" | "conteudo-atualizado";
  motivoPulo?: string;
  publicada: boolean;
  disciplinas: { criadas: number; atualizadas: number; inalteradas: number; puladas: number };
  detalhes: { criados: number; atualizados: number; inalterados: number };
  preRequisitos: { criados: number; existentes: number; pulados: number };
  pendentesConferencia: number;
  carga?: {
    total: number | null;
    optativas: number | null;
    complementares: number | null;
    maximoSemestre: number | null;
    mudou: boolean;
  };
  proveniencia?: string[];
  completacao?: { renomeadas: string[]; criadas: string[]; reposicionadas: number };
  avisos: string[];
}

export interface RelatorioEquivalencias {
  criadas: number;
  atualizadas: number;
  inalteradas: number;
  puladas: number;
  novas: string[];
  chavesTrocadas: string[];
  preservadas: string[];
  avisos: string[];
}

export interface RelatorioImportacao {
  dataset: string;
  versao: string;
  dryRun: boolean;
  loteId: string | null;
  grades: RelatorioGrade[];
  equivalencias: RelatorioEquivalencias;
}

class DryRunRollback<T> extends Error {
  constructor(public resultado: T) {
    super("dry-run rollback");
    this.name = "DryRunRollback";
  }
}

type Tx = Prisma.TransactionClient;

async function garantirUniversidadeECursos(
  db: PrismaClient | Tx,
  ds: DatasetFacom,
): Promise<Map<string, string>> {
  const universidade = await db.universidade.upsert({
    where: { sigla: "UFU" },
    create: {
      nome: "Universidade Federal de Uberlândia",
      sigla: "UFU",
      cidade: "Uberlândia",
      estado: "MG",
    },
    update: {},
  });

  const cursoIdPorSlug = new Map<string, string>();
  for (const curso of ds.cursos) {
    const existente = await db.curso.findFirst({
      where: { universidadeId: universidade.id, nome: curso.nome },
      select: { id: true },
    });
    if (existente) {
      await db.curso.update({
        where: { id: existente.id },
        data: {
          codigo: curso.codigo ?? undefined,
          grau: curso.grau ?? undefined,
          turno: curso.turno ?? undefined,
          campus: curso.campus ?? undefined,
        },
      });
      cursoIdPorSlug.set(curso.slug, existente.id);
      continue;
    }
    const novo = await db.curso.create({
      data: {
        universidadeId: universidade.id,
        nome: curso.nome,
        codigo: curso.codigo,
        grau: curso.grau,
        turno: curso.turno,
        campus: curso.campus,
      },
      select: { id: true },
    });
    cursoIdPorSlug.set(curso.slug, novo.id);
  }
  return cursoIdPorSlug;
}

interface ItemResolvido {
  item: GradeItemDataset;
  ficha: FichaDataset;
  codigo: string;
  periodoEfetivo: number;
}

function resolverItens(grade: GradeComSlug, ds: DatasetFacom, avisos: string[]): ItemResolvido[] {
  const periodoOptativa = Math.min(PERIODO_MAX, grade.qtdePeriodos + 1);
  const resolvidos: ItemResolvido[] = [];
  for (const item of grade.itens) {
    const ficha = ds.fichas.get(item.codigoFicha);
    if (!ficha) continue;
    if (ficha.chTotal === null) {
      avisos.push(
        `${item.codigoFicha}: sem chTotal na ficha; disciplina NÃO importada (estrutura incompleta).`,
      );
      continue;
    }
    resolvidos.push({
      item,
      ficha,
      codigo: codigoDaChave(item.codigoFicha),
      periodoEfetivo: item.periodo ?? periodoOptativa,
    });
  }
  return resolvidos;
}

function arestasDaGrade(resolvidos: ItemResolvido[], avisos: string[]): Aresta[] {
  const codigos = new Set(resolvidos.map((r) => r.codigo));
  const arestas: Aresta[] = [];
  for (const r of resolvidos) {
    for (const pre of r.item.preRequisitos) {
      if (!codigos.has(pre.codigo)) {
        avisos.push(
          `${r.codigo}: pré-requisito ${pre.codigo} não importável (ficha incompleta?); aresta pulada.`,
        );
        continue;
      }
      arestas.push({ origem: pre.codigo, destino: r.codigo, tipo: pre.tipo });
    }
  }
  return arestas;
}

function cargaDaGrade(grade: GradeComSlug) {
  return {
    chExigida: grade.cargaHoraria?.total ?? null,
    chOptativas: grade.cargaHoraria?.optativas ?? null,
    chComplementares: grade.cargaHoraria?.complementares ?? null,
    chMaximaSemestre: grade.limitesSemestre?.chMaxima ?? null,
  };
}

type CargaDaMatriz = ReturnType<typeof cargaDaGrade>;
const SEM_CARGA: CargaDaMatriz = {
  chExigida: null,
  chOptativas: null,
  chComplementares: null,
  chMaximaSemestre: null,
};

interface ProvenienciaDaMatriz {
  statusValidacao: StatusValidacaoDado | null;
  fonteUrl: string | null;
  fonteDocumento: string | null;
  coletadoEm: Date | null;
}

function provenienciaMudada(antes: ProvenienciaDaMatriz, depois: ProvenienciaDaMatriz): string[] {
  const iguais = {
    statusValidacao: antes.statusValidacao === depois.statusValidacao,
    fonteUrl: antes.fonteUrl === depois.fonteUrl,
    fonteDocumento: antes.fonteDocumento === depois.fonteDocumento,
    coletadoEm: antes.coletadoEm?.getTime() === depois.coletadoEm?.getTime(),
  };
  return Object.entries(iguais)
    .filter(([, igual]) => !igual)
    .map(([campo]) => campo);
}

function relatorioDaCarga(antes: CargaDaMatriz, depois: CargaDaMatriz): NonNullable<RelatorioGrade["carga"]> {
  return {
    total: depois.chExigida,
    optativas: depois.chOptativas,
    complementares: depois.chComplementares,
    maximoSemestre: depois.chMaximaSemestre,
    mudou:
      antes.chExigida !== depois.chExigida ||
      antes.chOptativas !== depois.chOptativas ||
      antes.chComplementares !== depois.chComplementares ||
      antes.chMaximaSemestre !== depois.chMaximaSemestre,
  };
}

function requisitosDoItem(r: ItemResolvido) {
  return {
    chVencidaMinima: r.item.requisitos?.chVencida ?? null,
    periodosVencidosMinimo: r.item.requisitos?.periodosVencidos ?? null,
  };
}

function dadosOficiaisDe(r: ItemResolvido, relatorio: RelatorioGrade) {
  const valid = disciplinaSchema.safeParse({
    codigo: r.codigo,
    nome: r.ficha.nome,
    cargaHoraria: r.ficha.chTotal,
    periodoRecomendado: r.periodoEfetivo,
    tipo: r.item.tipo,
  });
  if (!valid.success) {
    relatorio.avisos.push(
      `${r.codigo}: rejeitada pelo schema do domínio (${valid.error.issues[0]?.message}): pulada.`,
    );
    relatorio.disciplinas.puladas++;
    return null;
  }
  return {
    codigo: valid.data.codigo,
    dados: {
      nome: valid.data.nome,
      periodoRecomendado: valid.data.periodoRecomendado,
      cargaHoraria: valid.data.cargaHoraria,
      tipo: valid.data.tipo as TipoDisciplina,
      chTeorica: r.ficha.chTeorica,
      chPratica: r.ficha.chPratica,
      unidadeOfertante: r.ficha.unidadeOfertante,
      ...requisitosDoItem(r),
      statusValidacao: r.ficha.statusValidacao as StatusValidacaoDado,
      fonteUrl: r.ficha.fonte.url,
      fonteDocumento: r.ficha.fonte.documento,
    },
  };
}

type DadosOficiais = NonNullable<ReturnType<typeof dadosOficiaisDe>>;

async function criarDisciplinaTx(
  tx: Tx,
  matrizId: string,
  r: ItemResolvido,
  oficial: DadosOficiais,
  posicao: PosicaoNoQuadro,
  loteId: string | null,
): Promise<string> {
  const criada = await tx.disciplina.create({
    data: {
      matrizCurricularId: matrizId,
      codigo: oficial.codigo,
      ...oficial.dados,
      ...posicao,
      coletadoEm: new Date(r.ficha.fonte.coletadoEm),
      importacaoLoteId: loteId,
    },
    select: { id: true },
  });
  return criada.id;
}

async function importarGradeTx(
  tx: Tx,
  grade: GradeComSlug,
  ds: DatasetFacom,
  cursoId: string,
  loteId: string | null,
  opcoes: OpcoesImportacao,
): Promise<RelatorioGrade> {
  const relatorio: RelatorioGrade = {
    grade: grade.slug,
    matriz: "reutilizada",
    publicada: false,
    disciplinas: { criadas: 0, atualizadas: 0, inalteradas: 0, puladas: 0 },
    detalhes: { criados: 0, atualizados: 0, inalterados: 0 },
    preRequisitos: { criados: 0, existentes: 0, pulados: 0 },
    pendentesConferencia: 0,
    avisos: [],
  };

  const resolvidos = resolverItens(grade, ds, relatorio.avisos);
  relatorio.disciplinas.puladas = grade.itens.length - resolvidos.length;
  relatorio.pendentesConferencia = resolvidos.filter(
    (r) => r.ficha.statusValidacao === "PENDENTE_CONFERENCIA",
  ).length;

  const arestas = arestasDaGrade(resolvidos, relatorio.avisos);
  const ciclo = detectarCiclo(arestas);
  if (ciclo) {
    throw new Error(`Grade ${grade.slug}: ciclo de pré-requisitos no dataset: ${ciclo.join(" -> ")}`);
  }

  const proveniencia = {
    statusValidacao: grade.statusValidacao as StatusValidacaoDado,
    fonteUrl: grade.fonte.url,
    fonteDocumento: grade.fonte.documento,
    coletadoEm: new Date(grade.fonte.coletadoEm),
    importacaoLoteId: loteId,
  };
  const carga = cargaDaGrade(grade);
  const SELECT_MATRIZ = {
    id: true,
    status: true,
    importacaoLoteId: true,
    qtdePeriodos: true,
    chExigida: true,
    chOptativas: true,
    chComplementares: true,
    chMaximaSemestre: true,
    statusValidacao: true,
    fonteUrl: true,
    fonteDocumento: true,
    coletadoEm: true,
  } as const;

  let matriz = await tx.matrizCurricular.findUnique({
    where: { cursoId_anoInicio: { cursoId, anoInicio: grade.anoInicio } },
    select: SELECT_MATRIZ,
  });

  if (matriz && matriz.status !== StatusMatriz.RASCUNHO) {
    const doDataset = matriz.importacaoLoteId !== null;
    if (!doDataset) {
      relatorio.matriz = "pulada";
      relatorio.motivoPulo =
        "matriz publicada/arquivada existente NÃO pertence ao dataset: nada foi tocado.";
      return relatorio;
    }
    if (!opcoes.atualizarConteudo) {
      relatorio.matriz = "pulada";
      relatorio.motivoPulo =
        "matriz do dataset já publicada (estrutura congelada); use --atualizar-conteudo para atualizar ementas.";
      return relatorio;
    }
    if (opcoes.completarPublicada) {
      await completarPublicadaTx(tx, matriz.id, resolvidos, arestas, loteId, relatorio);
    }
    await atualizarConteudoTx(tx, matriz.id, resolvidos, loteId, relatorio);
    relatorio.carga = relatorioDaCarga(matriz, carga);
    relatorio.proveniencia = provenienciaMudada(matriz, proveniencia);
    if (relatorio.carga.mudou || relatorio.proveniencia.length > 0) {
      await tx.matrizCurricular.update({ where: { id: matriz.id }, data: { ...carga, ...proveniencia } });
    }
    relatorio.matriz = "conteudo-atualizado";
    return relatorio;
  }

  relatorio.carga = relatorioDaCarga(matriz ?? SEM_CARGA, carga);
  if (!matriz) {
    const nova = await tx.matrizCurricular.create({
      data: {
        cursoId,
        nome: grade.nomeMatriz,
        anoInicio: grade.anoInicio,
        qtdePeriodos: grade.qtdePeriodos,
        ...carga,
        ...proveniencia,
      },
      select: SELECT_MATRIZ,
    });
    matriz = nova;
    relatorio.matriz = "criada";
  } else {
    if (matriz.importacaoLoteId === null) {
      relatorio.avisos.push(
        "matriz RASCUNHO manual existente em (curso, anoInicio) foi adotada pelo dataset.",
      );
    }
    await tx.matrizCurricular.update({
      where: { id: matriz.id },
      data: { nome: grade.nomeMatriz, qtdePeriodos: grade.qtdePeriodos, ...carga, ...proveniencia },
    });
  }

  const existentes = await tx.disciplina.findMany({
    where: { matrizCurricularId: matriz.id },
    select: {
      id: true,
      codigo: true,
      nome: true,
      periodoRecomendado: true,
      periodoVisual: true,
      ordemVisual: true,
      cargaHoraria: true,
      tipo: true,
      chTeorica: true,
      chPratica: true,
      unidadeOfertante: true,
      chVencidaMinima: true,
      periodosVencidosMinimo: true,
      statusValidacao: true,
      fonteUrl: true,
      fonteDocumento: true,
    },
  });
  const porCodigo = new Map(existentes.map((d) => [d.codigo.toUpperCase(), d]));
  const ordemPorColuna = new Map<number, number>();
  for (const d of existentes) {
    ordemPorColuna.set(d.periodoVisual, Math.max(ordemPorColuna.get(d.periodoVisual) ?? -1, d.ordemVisual));
  }
  const proximaOrdem = (coluna: number) => {
    const prox = (ordemPorColuna.get(coluna) ?? -1) + 1;
    ordemPorColuna.set(coluna, prox);
    return prox;
  };

  const idPorCodigo = new Map<string, string>();

  for (const r of resolvidos) {
    const oficial = dadosOficiaisDe(r, relatorio);
    if (!oficial) continue;
    const dadosOficiais = oficial.dados;

    const existente = porCodigo.get(r.codigo);
    if (!existente) {
      const coluna = dadosOficiais.periodoRecomendado;
      const posicao = { periodoVisual: coluna, ordemVisual: proximaOrdem(coluna) };
      idPorCodigo.set(r.codigo, await criarDisciplinaTx(tx, matriz.id, r, oficial, posicao, loteId));
      relatorio.disciplinas.criadas++;
    } else {
      idPorCodigo.set(r.codigo, existente.id);
      const mudou =
        existente.nome !== dadosOficiais.nome ||
        existente.periodoRecomendado !== dadosOficiais.periodoRecomendado ||
        existente.cargaHoraria !== dadosOficiais.cargaHoraria ||
        existente.tipo !== dadosOficiais.tipo ||
        existente.chTeorica !== dadosOficiais.chTeorica ||
        existente.chPratica !== dadosOficiais.chPratica ||
        existente.unidadeOfertante !== dadosOficiais.unidadeOfertante ||
        existente.chVencidaMinima !== dadosOficiais.chVencidaMinima ||
        existente.periodosVencidosMinimo !== dadosOficiais.periodosVencidosMinimo ||
        existente.statusValidacao !== dadosOficiais.statusValidacao ||
        existente.fonteUrl !== dadosOficiais.fonteUrl ||
        existente.fonteDocumento !== dadosOficiais.fonteDocumento;
      if (mudou) {
        const trocouColuna = existente.periodoRecomendado !== dadosOficiais.periodoRecomendado;
        await tx.disciplina.update({
          where: { id: existente.id },
          data: {
            ...dadosOficiais,
            ...(trocouColuna
              ? {
                  periodoVisual: dadosOficiais.periodoRecomendado,
                  ordemVisual: proximaOrdem(dadosOficiais.periodoRecomendado),
                }
              : {}),
            coletadoEm: new Date(r.ficha.fonte.coletadoEm),
            importacaoLoteId: loteId,
          },
        });
        relatorio.disciplinas.atualizadas++;
      } else {
        relatorio.disciplinas.inalteradas++;
      }
    }

    await upsertDetalheTx(tx, idPorCodigo.get(r.codigo)!, r.ficha, relatorio);
  }

  const arestasExistentes = await tx.preRequisitoDisciplina.findMany({
    where: { matrizCurricularId: matriz.id },
    select: { origem: { select: { codigo: true } }, destino: { select: { codigo: true } } },
  });
  const chavesExistentes = new Set(
    arestasExistentes.map((a) => `${a.origem.codigo}->${a.destino.codigo}`),
  );
  const chavesDataset = new Set<string>();
  for (const aresta of arestas) {
    chavesDataset.add(`${aresta.origem}->${aresta.destino}`);
    const origemId = idPorCodigo.get(aresta.origem);
    const destinoId = idPorCodigo.get(aresta.destino);
    if (!origemId || !destinoId) {
      relatorio.preRequisitos.pulados++;
      continue;
    }
    if (chavesExistentes.has(`${aresta.origem}->${aresta.destino}`)) {
      relatorio.preRequisitos.existentes++;
      continue;
    }
    await tx.preRequisitoDisciplina.create({
      data: {
        matrizCurricularId: matriz.id,
        disciplinaOrigemId: origemId,
        disciplinaDestinoId: destinoId,
        tipo: aresta.tipo as TipoPreRequisito,
      },
    });
    relatorio.preRequisitos.criados++;
  }
  const foraDoDataset = [...chavesExistentes].filter((c) => !chavesDataset.has(c));
  if (foraDoDataset.length > 0) {
    relatorio.avisos.push(
      `${foraDoDataset.length} pré-requisito(s) no banco fora do dataset (mantidos): ${foraDoDataset
        .slice(0, 5)
        .join(", ")}${foraDoDataset.length > 5 ? "…" : ""}`,
    );
  }

  if (opcoes.publicar) {
    const total = await tx.disciplina.count({
      where: { matrizCurricularId: matriz.id, ativa: true },
    });
    if (total > 0) {
      await tx.matrizCurricular.update({
        where: { id: matriz.id },
        data: { status: StatusMatriz.PUBLICADA, publicadoEm: new Date() },
      });
      relatorio.publicada = true;
    } else {
      relatorio.avisos.push("--publicar ignorado: matriz sem disciplinas ativas.");
    }
  }

  return relatorio;
}

async function upsertDetalheTx(
  tx: Tx,
  disciplinaId: string,
  ficha: FichaDataset,
  relatorio: RelatorioGrade,
): Promise<void> {
  if (!fichaTemConteudo(ficha)) return;
  const dados = {
    ementa: ficha.ementa,
    objetivos: ficha.objetivos,
    programa: ficha.programa,
    bibliografiaBasica: ficha.bibliografiaBasica,
    bibliografiaComplementar: ficha.bibliografiaComplementar,
    nucleoFormacao: ficha.nucleoFormacao,
    preRequisitosTexto: ficha.preRequisitosTexto,
    coRequisitosTexto: ficha.coRequisitosTexto,
    statusValidacao: (ficha.statusValidacaoConteudo ?? ficha.statusValidacao) as StatusValidacaoDado,
  };
  const existente = await tx.disciplinaDetalhe.findUnique({
    where: { disciplinaId },
    select: {
      ementa: true,
      objetivos: true,
      programa: true,
      bibliografiaBasica: true,
      bibliografiaComplementar: true,
      nucleoFormacao: true,
      preRequisitosTexto: true,
      coRequisitosTexto: true,
      statusValidacao: true,
    },
  });
  if (!existente) {
    await tx.disciplinaDetalhe.create({ data: { disciplinaId, ...dados } });
    relatorio.detalhes.criados++;
    return;
  }
  const mudou = (Object.keys(dados) as (keyof typeof dados)[]).some(
    (k) => existente[k] !== dados[k],
  );
  if (mudou) {
    await tx.disciplinaDetalhe.update({ where: { disciplinaId }, data: dados });
    relatorio.detalhes.atualizados++;
  } else {
    relatorio.detalhes.inalterados++;
  }
}

async function completarPublicadaTx(
  tx: Tx,
  matrizId: string,
  resolvidos: ItemResolvido[],
  arestas: Aresta[],
  loteId: string | null,
  relatorio: RelatorioGrade,
): Promise<void> {
  const [banco, arestasNoBanco] = await Promise.all([
    tx.disciplina.findMany({
      where: { matrizCurricularId: matrizId },
      select: {
        id: true,
        codigo: true,
        nome: true,
        periodoRecomendado: true,
        periodoVisual: true,
        ordemVisual: true,
        cargaHoraria: true,
        tipo: true,
      },
    }),
    tx.preRequisitoDisciplina.findMany({
      where: { matrizCurricularId: matrizId },
      select: { origem: { select: { codigo: true } }, destino: { select: { codigo: true } } },
    }),
  ]);
  const validos = new Map<string, { r: ItemResolvido; oficial: DadosOficiais }>();
  for (const r of resolvidos) {
    const oficial = dadosOficiaisDe(r, relatorio);
    if (oficial) validos.set(r.codigo, { r, oficial });
  }
  const plano = planejarCompletacao(
    banco,
    [...validos.values()].map(({ r, oficial }) => ({
      codigo: r.codigo,
      codigosAnteriores: r.item.codigosAnteriores ?? [],
      nome: oficial.dados.nome,
      periodo: oficial.dados.periodoRecomendado,
      cargaHoraria: oficial.dados.cargaHoraria,
      tipo: oficial.dados.tipo,
    })),
    arestas.filter((a) => validos.has(a.origem) && validos.has(a.destino)),
    arestasNoBanco.map((a) => ({ origem: a.origem.codigo, destino: a.destino.codigo })),
  );

  for (const x of plano.renomear) {
    await tx.disciplina.update({ where: { id: x.id }, data: { codigo: x.para, importacaoLoteId: loteId } });
  }
  const idPorCodigo = new Map(banco.map((d) => [d.codigo.toUpperCase(), d.id]));
  for (const x of plano.renomear) idPorCodigo.set(x.para, x.id);
  for (const codigo of plano.criar) {
    const { r, oficial } = validos.get(codigo)!;
    idPorCodigo.set(codigo, await criarDisciplinaTx(tx, matrizId, r, oficial, plano.posicao.get(codigo)!, loteId));
  }
  for (const x of plano.reposicionar) {
    await tx.disciplina.update({
      where: { id: x.id },
      data: { periodoVisual: x.periodoVisual, ordemVisual: x.ordemVisual },
    });
  }
  const tipoDe = new Map(arestas.map((a) => [`${a.origem}->${a.destino}`, a.tipo]));
  for (const a of plano.criarArestas) {
    await tx.preRequisitoDisciplina.create({
      data: {
        matrizCurricularId: matrizId,
        disciplinaOrigemId: idPorCodigo.get(a.origem)!,
        disciplinaDestinoId: idPorCodigo.get(a.destino)!,
        tipo: tipoDe.get(`${a.origem}->${a.destino}`) as TipoPreRequisito,
      },
    });
  }

  relatorio.disciplinas.criadas += plano.criar.length;
  relatorio.preRequisitos.criados += plano.criarArestas.length;
  relatorio.completacao = {
    renomeadas: plano.renomear.map((x) => `${x.de} → ${x.para}`),
    criadas: plano.criar,
    reposicionadas: plano.reposicionar.length,
  };
  relatorio.avisos.push(...plano.avisos);
}

async function atualizarConteudoTx(
  tx: Tx,
  matrizId: string,
  resolvidos: ItemResolvido[],
  loteId: string | null,
  relatorio: RelatorioGrade,
): Promise<void> {
  const disciplinas = await tx.disciplina.findMany({
    where: { matrizCurricularId: matrizId },
    select: { id: true, codigo: true },
  });
  const idPorCodigo = new Map(disciplinas.map((d) => [d.codigo.toUpperCase(), d.id]));
  for (const r of resolvidos) {
    const id = idPorCodigo.get(r.codigo);
    if (!id) {
      relatorio.avisos.push(
        `${r.codigo}: não existe na matriz publicada; estrutura congelada, disciplina NÃO adicionada (veja --completar-publicada).`,
      );
      continue;
    }
    await tx.disciplina.update({
      where: { id },
      data: {
        ...requisitosDoItem(r),
        statusValidacao: r.ficha.statusValidacao as StatusValidacaoDado,
        fonteUrl: r.ficha.fonte.url,
        fonteDocumento: r.ficha.fonte.documento,
        coletadoEm: new Date(r.ficha.fonte.coletadoEm),
        importacaoLoteId: loteId,
      },
    });
    await upsertDetalheTx(tx, id, r.ficha, relatorio);
  }
}

async function importarEquivalenciasTx(
  tx: Tx,
  ds: DatasetFacom,
  cursoIdPorSlug: Map<string, string>,
  loteId: string | null,
  completarPublicada: boolean,
): Promise<RelatorioEquivalencias> {
  const relatorio: RelatorioEquivalencias = {
    criadas: 0,
    atualizadas: 0,
    inalteradas: 0,
    puladas: 0,
    novas: [],
    chavesTrocadas: [],
    preservadas: [],
    avisos: [],
  };

  const anteriores = new Map<string, readonly string[]>();
  for (const grade of ds.grades) {
    for (const item of grade.itens) {
      if (item.codigosAnteriores?.length) {
        anteriores.set(`${grade.slug}/${codigoDaChave(item.codigoFicha)}`, item.codigosAnteriores);
      }
    }
  }
  const anterioresDe = (ref: { grade: string; codigo: string }) => anteriores.get(`${ref.grade}/${ref.codigo}`) ?? [];

  const decididas = new Set(
    (
      await tx.auditoriaLog.findMany({
        where: { entidade: "Equivalencia", acao: { in: [...ACOES_DA_COORDENACAO] } },
        select: { entidadeId: true },
        distinct: ["entidadeId"],
      })
    ).map((r) => r.entidadeId),
  );

  const matrizPorSlug = new Map<string, string>();
  for (const grade of ds.grades) {
    const cursoId = cursoIdPorSlug.get(grade.curso);
    if (!cursoId) continue;
    const matriz = await tx.matrizCurricular.findUnique({
      where: { cursoId_anoInicio: { cursoId, anoInicio: grade.anoInicio } },
      select: { id: true },
    });
    if (matriz) matrizPorSlug.set(grade.slug, matriz.id);
  }
  const resolverRef = async (ref: { grade: string; codigo: string }) => {
    const matrizId = matrizPorSlug.get(ref.grade);
    if (!matrizId) return null;
    const d = await tx.disciplina.findUnique({
      where: { matrizCurricularId_codigo: { matrizCurricularId: matrizId, codigo: ref.codigo } },
      select: { id: true },
    });
    return d?.id ?? null;
  };

  for (const arquivo of ds.equivalencias) {
    const cursoId = cursoIdPorSlug.get(arquivo.cursoOrigem);
    if (!cursoId) {
      relatorio.avisos.push(`${arquivo.arquivo}: cursoOrigem sem curso no banco; pulado.`);
      continue;
    }
    for (const item of arquivo.itens) {
      const chave = chaveEquivalencia(NOME_DATASET, item);
      const itensDesejados: { disciplinaId: string; lado: "ORIGEM" | "EQUIVALENTE" }[] = [];
      let incompleta = false;
      for (const [lado, refs] of [
        ["ORIGEM", item.origem],
        ["EQUIVALENTE", item.equivalentes],
      ] as const) {
        for (const ref of refs) {
          const id = await resolverRef(ref);
          if (!id) {
            relatorio.avisos.push(
              `${chave}: ${ref.grade}/${ref.codigo} não está no banco (grade pulada ou ficha incompleta): equivalência pulada.`,
            );
            incompleta = true;
          } else {
            itensDesejados.push({ disciplinaId: id, lado });
          }
        }
      }
      if (incompleta) {
        relatorio.puladas++;
        continue;
      }

      const dados = {
        cursoId,
        tipo: item.tipo,
        cargaHoraria: item.cargaHoraria,
        observacoes: item.observacoes,
        statusValidacao: item.statusValidacao as StatusValidacaoDado,
        fonteUrl: item.fonte.url,
        coletadoEm: new Date(item.fonte.coletadoEm),
        importacaoLoteId: loteId,
      };

      const chavesDeAntes = completarPublicada
        ? chavesAnteriores(item, anterioresDe, (i) => chaveEquivalencia(NOME_DATASET, i))
        : [];
      if (
        chavesDeAntes.length > 0 &&
        !(await tx.equivalencia.findUnique({ where: { chaveImportacao: chave }, select: { id: true } }))
      ) {
        const deAntes = await tx.equivalencia.findMany({
          where: { chaveImportacao: { in: chavesDeAntes } },
          select: { id: true, chaveImportacao: true },
        });
        if (deAntes.length === 1) {
          await tx.equivalencia.update({ where: { id: deAntes[0].id }, data: { chaveImportacao: chave } });
          relatorio.chavesTrocadas.push(`${deAntes[0].chaveImportacao} → ${chave}`);
        } else if (deAntes.length > 1) {
          relatorio.avisos.push(
            `${chave}: mais de uma chave anterior no banco (${deAntes.map((e) => e.chaveImportacao).join(", ")}); nada trocado.`,
          );
        }
      }

      const existente = await tx.equivalencia.findUnique({
        where: { chaveImportacao: chave },
        select: {
          id: true,
          tipo: true,
          cargaHoraria: true,
          observacoes: true,
          statusValidacao: true,
          fonteUrl: true,
          ativa: true,
          itens: { select: { disciplinaId: true, lado: true } },
        },
      });

      if (!existente) {
        await tx.equivalencia.create({
          data: {
            ...dados,
            chaveImportacao: chave,
            // Nasce aprovada porque o padrão EM_ANALISE a esconderia do aluno. Reimportar não desfaz a decisão
            // que a coordenação tomar depois.
            status: StatusEquivalencia.APROVADA,
            itens: { createMany: { data: itensDesejados } },
          },
        });
        relatorio.criadas++;
        relatorio.novas.push(chave);
        continue;
      }

      const desejada = { ...dados, itens: itensDesejados };
      const destino = destinoDaEquivalencia(existente, desejada, decididas.has(existente.id));
      if (destino === "inalterada") {
        relatorio.inalteradas++;
        continue;
      }
      if (destino === "preservada") {
        relatorio.preservadas.push(chave);
        continue;
      }
      await tx.equivalencia.update({
        where: { id: existente.id },
        data: {
          ...dados,
          itens: { deleteMany: {}, createMany: { data: itensDesejados } },
        },
      });
      relatorio.atualizadas++;
    }
  }
  return relatorio;
}

export async function importarDataset(
  prisma: PrismaClient,
  ds: DatasetFacom,
  opcoes: OpcoesImportacao,
): Promise<RelatorioImportacao> {
  const gradesAlvo =
    opcoes.grades.length > 0 ? ds.grades.filter((g) => opcoes.grades.includes(g.slug)) : ds.grades;
  if (opcoes.grades.length > 0 && gradesAlvo.length !== opcoes.grades.length) {
    const encontrados = new Set(gradesAlvo.map((g) => g.slug));
    const faltando = opcoes.grades.filter((s) => !encontrados.has(s));
    throw new Error(`--grade sem correspondência no dataset: ${faltando.join(", ")}`);
  }

  // Na simulação, todas as fases rodam numa só transação, revertida no fim, porque cada fase precisa
  // ver o que a anterior gravou.
  if (!opcoes.aplicar) {
    return executarComRollback(
      prisma,
      (tx) => executarFases(tx, (fn) => fn(tx), ds, gradesAlvo, opcoes, null),
      // Uma transação para o dataset inteiro, com prazo igual à soma dos prazos da execução real, porque
      // um prazo fixo não basta num banco remoto com centenas de equivalências novas.
      {
        timeout:
          gradesAlvo.length * TIMEOUT_TRANSACAO.timeout + TIMEOUT_TRANSACAO_EQUIVALENCIAS.timeout,
        maxWait: 10_000,
      },
    );
  }

  const lote = await prisma.importacaoLote.create({
    data: {
      dataset: NOME_DATASET,
      versao: ds.versao,
      executor: os.userInfo().username,
      resumo: { status: "em_andamento" },
    },
    select: { id: true },
  });

  const relatorio = await executarFases(
    prisma,
    (fn, timeouts = TIMEOUT_TRANSACAO) => prisma.$transaction(fn, timeouts),
    ds,
    gradesAlvo,
    opcoes,
    lote.id,
  );

  await prisma.importacaoLote.update({
    where: { id: lote.id },
    data: {
      resumo: JSON.parse(
        JSON.stringify({
          status: "concluido",
          opcoes: {
            publicar: opcoes.publicar,
            atualizarConteudo: opcoes.atualizarConteudo,
            completarPublicada: opcoes.completarPublicada,
            grades: opcoes.grades,
          },
          avisosDataset: ds.avisos,
          grades: relatorio.grades,
          equivalencias: relatorio.equivalencias,
        }),
      ),
    },
  });

  return relatorio;
}

type ExecutorTransacao = <T>(
  fn: (tx: Tx) => Promise<T>,
  timeouts?: { timeout: number; maxWait: number },
) => Promise<T>;

async function executarFases(
  db: PrismaClient | Tx,
  emTransacao: ExecutorTransacao,
  ds: DatasetFacom,
  gradesAlvo: GradeComSlug[],
  opcoes: OpcoesImportacao,
  loteId: string | null,
): Promise<RelatorioImportacao> {
  const cursoIdPorSlug = await garantirUniversidadeECursos(db, ds);

  const relatoriosGrade: RelatorioGrade[] = [];
  for (const grade of gradesAlvo) {
    const cursoId = cursoIdPorSlug.get(grade.curso);
    if (!cursoId) {
      relatoriosGrade.push({
        grade: grade.slug,
        matriz: "pulada",
        motivoPulo: `curso "${grade.curso}" não resolvido no banco.`,
        publicada: false,
        disciplinas: { criadas: 0, atualizadas: 0, inalteradas: 0, puladas: grade.itens.length },
        detalhes: { criados: 0, atualizados: 0, inalterados: 0 },
        preRequisitos: { criados: 0, existentes: 0, pulados: 0 },
        pendentesConferencia: 0,
        avisos: [],
      });
      continue;
    }
    relatoriosGrade.push(
      await emTransacao((tx) => importarGradeTx(tx, grade, ds, cursoId, loteId, opcoes)),
    );
  }

  const relatorioEq = await emTransacao(
    (tx) => importarEquivalenciasTx(tx, ds, cursoIdPorSlug, loteId, opcoes.completarPublicada),
    TIMEOUT_TRANSACAO_EQUIVALENCIAS,
  );

  return {
    dataset: NOME_DATASET,
    versao: ds.versao,
    dryRun: !opcoes.aplicar,
    loteId,
    grades: relatoriosGrade,
    equivalencias: relatorioEq,
  };
}

export function verificarDataset(
  ds: DatasetFacom,
): { grade: string; itensImportaveis: number; itensPulados: number; ciclo: string[] | null; avisos: string[] }[] {
  return ds.grades.map((grade) => {
    const avisos: string[] = [];
    const resolvidos = resolverItens(grade, ds, avisos);
    const arestas = arestasDaGrade(resolvidos, avisos);
    return {
      grade: grade.slug,
      itensImportaveis: resolvidos.length,
      itensPulados: grade.itens.length - resolvidos.length,
      ciclo: detectarCiclo(arestas),
      avisos,
    };
  });
}

async function executarComRollback<T>(
  prisma: PrismaClient,
  fn: (tx: Tx) => Promise<T>,
  timeouts: { timeout: number; maxWait: number } = TIMEOUT_TRANSACAO,
): Promise<T> {
  try {
    await prisma.$transaction(async (tx) => {
      throw new DryRunRollback(await fn(tx));
    }, timeouts);
  } catch (e) {
    if (e instanceof DryRunRollback) return e.resultado as T;
    throw e;
  }
  throw new Error("inalcançável");
}
