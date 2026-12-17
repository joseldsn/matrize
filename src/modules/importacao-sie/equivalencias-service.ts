import { randomUUID } from "node:crypto";

import {
  EscopoEquivalencia,
  LadoEquivalencia,
  StatusEquivalencia,
  StatusMatriz,
  StatusValidacaoDado,
  TipoEquivalencia,
  type Prisma,
} from "@prisma/client";

import { auditar } from "@/lib/auditoria";
import { exigirCoordenacaoDoCurso } from "@/lib/auth/permissoes";
import { db } from "@/lib/db";
import { RecursoNaoEncontrado, RegraDeNegocio } from "@/lib/erros";

import type { MatrizDoCurriculo } from "./curriculo";
import {
  blocosDoCurriculo,
  chaveDaDecisao,
  classificarBlocos,
  conjuntoDe,
  informativasDoResumo,
  resumoDaClassificacao,
  textoDoPlanoDeEquivalencias,
  type BlocoDoSie,
  type BlocoInformativo,
  type MatrizCandidata,
  type ResumoDoPlano,
} from "./equivalencias";

export const DATASET_EQUIVALENCIAS_SIE = "pdf-sie-equivalencias";

interface NovaEquivalencia {
  origem: string;
  origemId: string;
  bloco: string;
  conjunto: string;
  matrizId: string;
  matrizNome: string;
  disciplinaIds: string[];
  chave: string;
}

export interface PlanoDeEquivalencias {
  novas: NovaEquivalencia[];
  informativas: BlocoInformativo[];
  linhasAtuais: string[];
  mudam: boolean;
  resumo: ResumoDoPlano;
  idDaOrigem: ReadonlyMap<string, string>;
}

export interface ResultadoEquivalencias {
  novas: number;
  informativas: number;
}

const assinaturaDaLinha = (l: { origem: string; conjunto: string; motivo: string; campus: string | null }) =>
  `${l.origem}|${l.conjunto}|${l.motivo}|${l.campus ?? ""}`;

async function matrizesCandidatas(universidadeId: string): Promise<MatrizCandidata[]> {
  const matrizes = await db.matrizCurricular.findMany({
    where: { ativa: true, status: { in: [StatusMatriz.PUBLICADA, StatusMatriz.ARQUIVADA] }, curso: { universidadeId, ativo: true } },
    select: {
      id: true,
      nome: true,
      anoInicio: true,
      status: true,
      cursoId: true,
      curso: { select: { campus: true } },
      disciplinas: { where: { ativa: true }, select: { id: true, codigo: true } },
    },
  });
  return matrizes.map((m) => ({
    id: m.id,
    nome: m.nome,
    cursoId: m.cursoId,
    campus: m.curso.campus,
    anoInicio: m.anoInicio,
    publicada: m.status === StatusMatriz.PUBLICADA,
    disciplinas: new Map(m.disciplinas.map((d) => [d.codigo.toUpperCase(), d.id])),
  }));
}

async function decisoesDaMatriz(matrizId: string): Promise<Set<string>> {
  const equivalencias = await db.equivalencia.findMany({
    where: {
      escopo: EscopoEquivalencia.INTERNA,
      itens: { some: { lado: LadoEquivalencia.ORIGEM, disciplina: { matrizCurricularId: matrizId } } },
    },
    select: {
      itens: { select: { lado: true, disciplina: { select: { codigo: true, matrizCurricularId: true } } } },
    },
  });
  const decisoes = new Set<string>();
  for (const e of equivalencias) {
    const conjunto = conjuntoDe(
      e.itens.filter((i) => i.lado === LadoEquivalencia.EQUIVALENTE && i.disciplina).map((i) => i.disciplina!.codigo),
    );
    for (const i of e.itens) {
      if (i.lado === LadoEquivalencia.ORIGEM && i.disciplina?.matrizCurricularId === matrizId) {
        decisoes.add(chaveDaDecisao(i.disciplina.codigo, conjunto));
      }
    }
  }
  return decisoes;
}

export async function planejarEquivalencias({
  universidadeId,
  matriz,
  codigosNovos = [],
  campus,
  blocos,
}: {
  universidadeId: string;
  matriz: { id: string; publicada: boolean } | null;
  codigosNovos?: readonly string[];
  campus: string | null;
  blocos: readonly BlocoDoSie[];
}): Promise<PlanoDeEquivalencias> {
  const [matrizes, disciplinas, decisoes, linhas] = await Promise.all([
    matrizesCandidatas(universidadeId),
    matriz
      ? db.disciplina.findMany({ where: { matrizCurricularId: matriz.id, ativa: true }, select: { id: true, codigo: true } })
      : Promise.resolve([]),
    matriz ? decisoesDaMatriz(matriz.id) : Promise.resolve(new Set<string>()),
    matriz
      ? db.equivalenciaDoSie.findMany({
          where: { origem: { matrizCurricularId: matriz.id } },
          select: { id: true, conjunto: true, motivo: true, campus: true, origem: { select: { codigo: true } } },
        })
      : Promise.resolve([]),
  ]);
  const idDaOrigem = new Map(disciplinas.map((d) => [d.codigo.toUpperCase(), d.id]));
  const classificacao = classificarBlocos({
    blocos,
    origem: {
      matrizId: matriz?.id ?? null,
      campus,
      publicada: matriz?.publicada ?? false,
      codigos: new Set(matriz ? idDaOrigem.keys() : codigosNovos.map((c) => c.toUpperCase())),
    },
    matrizes,
    decisoes,
  });

  const novas = classificacao.novas.flatMap((b) =>
    b.matrizes.map((m) => {
      const origemId = idDaOrigem.get(b.origem)!;
      return {
        origem: b.origem,
        origemId,
        bloco: b.bloco,
        conjunto: b.conjunto,
        matrizId: m.id,
        matrizNome: m.nome,
        disciplinaIds: m.disciplinaIds,
        chave: `sie:eq:${origemId}/${b.conjunto}/${m.id}`.slice(0, 255),
      };
    }),
  );
  const ocupadas = novas.length
    ? new Set(
        (
          await db.equivalencia.findMany({
            where: { chaveImportacao: { in: novas.map((n) => n.chave) } },
            select: { chaveImportacao: true },
          })
        ).map((e) => e.chaveImportacao),
      )
    : new Set<string | null>();
  const livres = novas.filter((n) => !ocupadas.has(n.chave));
  const hoje = new Set(linhas.map((l) => assinaturaDaLinha({ ...l, origem: l.origem.codigo.toUpperCase() })));
  const depois = new Set(classificacao.informativas.map(assinaturaDaLinha));
  const linhasIguais = hoje.size === depois.size && [...hoje].every((l) => depois.has(l));
  const resumo = resumoDaClassificacao(classificacao);
  return {
    novas: livres,
    informativas: classificacao.informativas,
    linhasAtuais: linhas.map((l) => l.id),
    mudam: livres.length > 0 || !linhasIguais,
    resumo: {
      ...resumo,
      novas: livres.length,
      matrizes: [...new Set(livres.map((n) => n.matrizNome))].sort((a, b) => a.localeCompare(b, "pt-BR")),
      decididas: resumo.decididas + (novas.length - livres.length),
    },
    idDaOrigem,
  };
}

export async function aplicarPlanoDeEquivalencias(
  tx: Prisma.TransactionClient,
  plano: PlanoDeEquivalencias,
  contexto: {
    cursoId: string;
    coletadoEm: Date;
    importacaoLoteId: string | null;
    idDaOrigemNova?: ReadonlyMap<string, string>;
  },
): Promise<ResultadoEquivalencias> {
  const { cursoId, coletadoEm, importacaoLoteId } = contexto;
  if (plano.linhasAtuais.length) await tx.equivalenciaDoSie.deleteMany({ where: { id: { in: plano.linhasAtuais } } });

  const linhas = plano.informativas.map((l) => ({
    ...l,
    id: randomUUID(),
    origemId: contexto.idDaOrigemNova?.get(l.origem) ?? plano.idDaOrigem.get(l.origem)!,
  }));
  if (linhas.length) {
    await tx.equivalenciaDoSie.createMany({
      data: linhas.map((l) => ({
        id: l.id,
        origemId: l.origemId,
        conjunto: l.conjunto,
        motivo: l.motivo,
        campus: l.campus,
        bloco: l.bloco.slice(0, 20),
        coletadoEm,
        importacaoLoteId,
      })),
    });
    await tx.equivalenciaDoSieItem.createMany({
      data: linhas.flatMap((l) => l.itens.map((i) => ({ equivalenciaId: l.id, codigo: i.codigo, nome: i.nome }))),
    });
  }

  const novas = plano.novas.map((n) => ({ ...n, id: randomUUID() }));
  if (novas.length) {
    await tx.equivalencia.createMany({
      data: novas.map((n) => ({
        id: n.id,
        cursoId,
        tipo: TipoEquivalencia.TOTAL,
        status: StatusEquivalencia.APROVADA,
        escopo: EscopoEquivalencia.INTERNA,
        analisadoEm: coletadoEm,
        observacoes: `Equivalência do relatório Currículo dos Cursos (${n.bloco}).`,
        chaveImportacao: n.chave,
        statusValidacao: StatusValidacaoDado.PENDENTE_CONFERENCIA,
        coletadoEm,
        importacaoLoteId,
      })),
    });
    await tx.equivalenciaItem.createMany({
      data: novas.flatMap((n) => [
        { equivalenciaId: n.id, disciplinaId: n.origemId, lado: LadoEquivalencia.ORIGEM },
        ...n.disciplinaIds.map((id) => ({ equivalenciaId: n.id, disciplinaId: id, lado: LadoEquivalencia.EQUIVALENTE })),
      ]),
    });
  }
  return { novas: novas.length, informativas: linhas.length };
}

const SELECT_MATRIZ = {
  id: true,
  nome: true,
  status: true,
  anoInicio: true,
  cursoId: true,
  curso: { select: { universidadeId: true, campus: true, codigo: true } },
} as const;

type MatrizDoPlano = Prisma.MatrizCurricularGetPayload<{ select: typeof SELECT_MATRIZ }>;

const planoDaMatriz = (m: MatrizDoPlano, blocos: readonly BlocoDoSie[]) =>
  planejarEquivalencias({
    universidadeId: m.curso.universidadeId,
    matriz: { id: m.id, publicada: m.status !== StatusMatriz.RASCUNHO },
    campus: m.curso.campus,
    blocos,
  });

async function gravarPlano(
  m: MatrizDoPlano,
  plano: PlanoDeEquivalencias,
  origem: { usuarioId: string; versao: string; documento: string | null },
): Promise<ResultadoEquivalencias> {
  const coletadoEm = new Date();
  const resultado = await db.$transaction(
    async (tx) => {
      const lote = await tx.importacaoLote.create({
        data: {
          dataset: DATASET_EQUIVALENCIAS_SIE,
          versao: origem.versao,
          executor: origem.usuarioId,
          resumo: {
            status: "concluido",
            matrizId: m.id,
            documento: origem.documento,
            novas: plano.novas.length,
            informativas: plano.informativas.length,
          },
        },
        select: { id: true },
      });
      return aplicarPlanoDeEquivalencias(tx, plano, { cursoId: m.cursoId, coletadoEm, importacaoLoteId: lote.id });
    },
    { timeout: 30000, maxWait: 10000 },
  );
  await auditar({
    usuarioId: origem.usuarioId,
    acao: "equivalencia.importar_sie",
    entidade: "MatrizCurricular",
    entidadeId: m.id,
    cursoId: m.cursoId,
    depois: { nome: m.nome, novas: resultado.novas, informativas: resultado.informativas, documento: origem.documento },
  });
  return resultado;
}

async function matrizDoEnvio(
  usuarioId: string,
  matrizId: string,
  curriculo: MatrizDoCurriculo,
  conferirAno = true,
): Promise<MatrizDoPlano> {
  const m = await db.matrizCurricular.findUnique({ where: { id: matrizId }, select: SELECT_MATRIZ });
  if (!m) throw new RecursoNaoEncontrado("Matriz");
  await exigirCoordenacaoDoCurso(usuarioId, m.cursoId);
  const codigoPdf = curriculo.curso.codigo?.toUpperCase();
  const codigoCurso = m.curso.codigo?.toUpperCase();
  if (codigoPdf && codigoCurso && codigoPdf !== codigoCurso) {
    throw new RegraDeNegocio(`Este PDF é de outro curso (código ${codigoPdf}). Envie o currículo do curso da matriz ${m.nome}.`);
  }
  if (conferirAno && curriculo.anoInicio !== null && curriculo.anoInicio !== m.anoInicio) {
    throw new RegraDeNegocio(`Este PDF é do currículo de ${curriculo.anoInicio}, e a matriz ${m.nome} começa em ${m.anoInicio}.`);
  }
  return m;
}

export interface PreviaEquivalencias {
  texto: string;
  novas: number;
  mudam: boolean;
}

export async function previaEquivalenciasDaMatriz(
  usuarioId: string,
  matrizId: string,
  curriculo: MatrizDoCurriculo,
): Promise<PreviaEquivalencias> {
  const m = await matrizDoEnvio(usuarioId, matrizId, curriculo);
  const plano = await planoDaMatriz(m, blocosDoCurriculo(curriculo.equivalencias));
  return { texto: textoDoPlanoDeEquivalencias(plano.resumo), novas: plano.resumo.novas, mudam: plano.mudam };
}

export async function atualizarEquivalenciasDaMatriz(
  usuarioId: string,
  matrizId: string,
  curriculo: MatrizDoCurriculo,
  fonte: { documento: string; sha256: string },
  { conferirAno = true }: { conferirAno?: boolean } = {},
): Promise<ResultadoEquivalencias & PreviaEquivalencias> {
  const m = await matrizDoEnvio(usuarioId, matrizId, curriculo, conferirAno);
  const plano = await planoDaMatriz(m, blocosDoCurriculo(curriculo.equivalencias));
  const texto = textoDoPlanoDeEquivalencias(plano.resumo);
  if (!plano.mudam) return { novas: 0, informativas: informativasDoResumo(plano.resumo), texto, mudam: false };
  const resultado = await gravarPlano(m, plano, { usuarioId, versao: fonte.sha256.slice(0, 12), documento: fonte.documento });
  return { ...resultado, texto, mudam: true };
}

export async function reaplicarEquivalenciasDoSie(matrizId: string, usuarioId: string): Promise<ResultadoEquivalencias> {
  const codigos = await db.disciplina.findMany({ where: { matrizCurricularId: matrizId, ativa: true }, select: { codigo: true } });
  const citam = await db.equivalenciaDoSie.findMany({
    where: {
      origem: { matrizCurricularId: { not: matrizId } },
      itens: { some: { codigo: { in: codigos.map((d) => d.codigo.toUpperCase()) } } },
    },
    select: { origem: { select: { matrizCurricularId: true } } },
  });
  const ids = [matrizId, ...new Set(citam.map((l) => l.origem.matrizCurricularId))];
  const total: ResultadoEquivalencias = { novas: 0, informativas: 0 };
  for (const id of ids) {
    const m = await db.matrizCurricular.findUnique({ where: { id }, select: SELECT_MATRIZ });
    if (!m) continue;
    const linhas = await db.equivalenciaDoSie.findMany({
      where: { origem: { matrizCurricularId: id } },
      select: { bloco: true, origem: { select: { codigo: true } }, itens: { select: { codigo: true, nome: true } } },
    });
    if (!linhas.length) continue;
    const plano = await planoDaMatriz(
      m,
      linhas.map((l) => ({ origem: l.origem.codigo, bloco: l.bloco, itens: l.itens })),
    );
    if (!plano.mudam) continue;
    const r = await gravarPlano(m, plano, { usuarioId, versao: new Date().toISOString().slice(0, 10), documento: null });
    total.novas += r.novas;
    total.informativas += r.informativas;
  }
  return total;
}
