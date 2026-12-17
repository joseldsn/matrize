import { createHash } from "node:crypto";

import { Prisma, StatusImportacaoHistorico, StatusMatriz, TipoDocumentoHistorico } from "@prisma/client";

import { auditar } from "@/lib/auditoria";
import { dataCurta, diaLocal } from "@/lib/datas";
import { db } from "@/lib/db";
import { equivalentesQueCumprem } from "@/lib/equivalencia-cumprida";
import { ErroDominio, RegraDeNegocio } from "@/lib/erros";
import { extrairItensPdf } from "@/lib/pdf/extrair-itens";
import { equivalenciasDaMatriz } from "@/modules/aluno/consultas";

import { extrairTextoPdf } from "./service";
import { conferirHistoricos, dataPt, type Conferencia } from "./ufu/conferir";
import { consolidarTentativas } from "./ufu/consolidar";
import { resolverIngresso } from "./ingresso";
import { anoDoCurriculo } from "./ufu/leitura";
import { comOQuePodeValer, planejarMescla, resumirPlano, type ForaDaMatriz, type PlanoDeMescla, type ResumoDoPlano } from "./ufu/plano";
import type { HistoricoValidavel, HistoricoVisual } from "./ufu/tipos";
import { lerHistoricoValidavel } from "./ufu/validavel";
import { lerHistoricoVisual } from "./ufu/visual";

export const VERSAO_LEITOR = 2;
export const LIMITE_HISTORICO = 2 * 1024 * 1024;

export type CampoHistorico = "validavel" | "visual";

export class ArquivosRecusados extends ErroDominio {
  constructor(public readonly porCampo: Partial<Record<CampoHistorico, string>>) {
    super("ARQUIVOS_RECUSADOS", Object.values(porCampo)[0] ?? "Confira os arquivos.");
  }
}

export interface ArquivoHistorico {
  nome: string;
  bytes: Buffer;
}

interface Extraido {
  validavel: HistoricoValidavel;
  visual: HistoricoVisual | null;
}

function recusaDoArquivo(arquivo: ArquivoHistorico | null): string | null {
  if (!arquivo || arquivo.bytes.length === 0) return "Escolha o arquivo.";
  if (arquivo.bytes.length > LIMITE_HISTORICO) return "O arquivo passa de 2 MB.";
  if (arquivo.bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return "O arquivo não é um PDF.";
  return null;
}

async function lerCampo<T>(campo: CampoHistorico, ler: () => Promise<T>): Promise<T> {
  try {
    return await ler();
  } catch (e) {
    if (e instanceof RegraDeNegocio) throw e;
    console.error(`[historicos] erro inesperado ao ler o PDF (${campo})`, e);
    throw new RegraDeNegocio("Não conseguimos abrir este PDF. Baixe o histórico de novo.", campo);
  }
}

async function lerArquivos(validavel: ArquivoHistorico | null, visual: ArquivoHistorico | null): Promise<Extraido> {
  const recusas: Partial<Record<CampoHistorico, string>> = {};
  const recusaValidavel = recusaDoArquivo(validavel);
  const recusaVisual = visual ? recusaDoArquivo(visual) : null;
  if (recusaValidavel) recusas.validavel = recusaValidavel;
  if (recusaVisual) recusas.visual = recusaVisual;
  if (recusas.validavel || recusas.visual) throw new ArquivosRecusados(recusas);

  const [lidoValidavel, lidoVisual] = await Promise.allSettled([
    lerCampo("validavel", async () => lerHistoricoValidavel(await extrairItensPdf(validavel!.bytes))),
    visual ? lerCampo("visual", async () => lerHistoricoVisual(await extrairTextoPdf(visual.bytes))) : null,
  ]);
  for (const [campo, r] of [["validavel", lidoValidavel], ["visual", lidoVisual]] as const) {
    if (r.status === "rejected") {
      if (!(r.reason instanceof RegraDeNegocio)) throw r.reason;
      recusas[campo] = r.reason.message;
    }
  }
  if (lidoValidavel.status === "rejected" || lidoVisual.status === "rejected") throw new ArquivosRecusados(recusas);
  return { validavel: lidoValidavel.value, visual: lidoVisual.value };
}

const sha256 = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const dataDoDocumento = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00.000Z`) : null);

function nomeSeguro(nome: string, padrao: string): string {
  const base = nome.split(/[\\/]/).pop()?.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return (base || padrao).slice(0, 255);
}

export async function lerHistoricos(
  alunoId: string,
  validavel: ArquivoHistorico | null,
  visual: ArquivoHistorico | null,
): Promise<PreviaHistoricos> {
  const extraido = await lerArquivos(validavel, visual);
  const documentos = [
    { tipo: TipoDocumentoHistorico.VALIDAVEL, arquivo: validavel!, padrao: "historico-validavel.pdf", emitidoEm: extraido.validavel.emitidoEm },
    ...(visual && extraido.visual
      ? [{ tipo: TipoDocumentoHistorico.VISUAL, arquivo: visual, padrao: "historico-visual.pdf", emitidoEm: extraido.visual.emitidoEm }]
      : []),
  ].map((d) => ({
    tipo: d.tipo,
    nomeArquivo: nomeSeguro(d.arquivo.nome, d.padrao),
    tamanho: d.arquivo.bytes.length,
    sha256: sha256(d.arquivo.bytes),
    conteudo: d.arquivo.bytes,
    emitidoEm: dataDoDocumento(d.emitidoEm),
  }));
  try {
    const importacao = await db.$transaction(
      async (tx) => {
        await tx.importacaoHistorico.deleteMany({ where: { alunoId, status: StatusImportacaoHistorico.PREVIA } });
        return tx.importacaoHistorico.create({
          data: {
            alunoId,
            versaoLeitor: VERSAO_LEITOR,
            extraido: extraido as unknown as Prisma.InputJsonValue,
            documentos: { create: documentos },
          },
          select: SELECT_IMPORTACAO,
        });
      },
      { maxWait: 10_000, timeout: 20_000 },
    );
    return montarPrevia(alunoId, importacao);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new RegraDeNegocio("Outra leitura dos seus históricos terminou agora. Envie os arquivos de novo.");
    }
    throw e;
  }
}

export async function lerDeNovoOsGuardados(alunoId: string): Promise<PreviaHistoricos> {
  const vigente = await db.importacaoHistorico.findUnique({
    where: { alunoId_status: { alunoId, status: StatusImportacaoHistorico.APLICADA } },
    select: { documentos: { select: { tipo: true, nomeArquivo: true, conteudo: true } } },
  });
  const arquivo = (tipo: TipoDocumentoHistorico) => {
    const d = vigente?.documentos.find((x) => x.tipo === tipo);
    return d ? { nome: d.nomeArquivo, bytes: Buffer.from(d.conteudo) } : null;
  };
  if (!vigente) throw new RegraDeNegocio("Você ainda não importou os históricos.");
  return lerHistoricos(alunoId, arquivo(TipoDocumentoHistorico.VALIDAVEL), arquivo(TipoDocumentoHistorico.VISUAL));
}

const SELECT_IMPORTACAO = {
  id: true,
  extraido: true,
  criadoEm: true,
  documentos: { select: { id: true, tipo: true, nomeArquivo: true, tamanho: true, emitidoEm: true }, orderBy: { tipo: "asc" } },
} satisfies Prisma.ImportacaoHistoricoSelect;

type ImportacaoLida = Prisma.ImportacaoHistoricoGetPayload<{ select: typeof SELECT_IMPORTACAO }>;

export interface PerfilAcademico {
  curso: { id: string; nome: string } | null;
  matriz: { id: string; nome: string } | null;
  anoIngresso: number | null;
  semestreIngresso: number | null;
}

export interface DocumentoDaPrevia {
  id: string;
  tipo: "VALIDAVEL" | "VISUAL";
  nomeArquivo: string;
  tamanho: number;
  emitidoEm: string | null;
}

export interface PreviaHistoricos {
  importacaoId: string;
  impressao: string;
  documentos: DocumentoDaPrevia[];
  aluno: { matricula: string | null; nome: string | null };
  conferencia: Conferencia;
  perfil: { antes: PerfilAcademico; depois: PerfilAcademico; avisos: string[] };
  matriz: { id: string; nome: string } | null;
  academico: {
    curso: string | null;
    curriculo: string | null;
    ingresso: string | null;
    situacao: string | null;
    cra: number | null;
    cargaHoraria: { exigida: number | null; integralizada: number | null } | null;
    validoAte: string | null;
  };
  plano: PlanoDeMescla;
  resumo: ResumoDoPlano;
}

const VISIVEL = { in: [StatusMatriz.PUBLICADA, StatusMatriz.ARQUIVADA] };

async function proporPerfil(alunoId: string, validavel: HistoricoValidavel) {
  const aluno = await db.usuario.findUnique({
    where: { id: alunoId },
    select: {
      anoIngresso: true,
      semestreIngresso: true,
      cursoAtual: { select: { id: true, nome: true, codigo: true } },
      matrizCurricular: { select: { id: true, nome: true, cursoId: true, status: true } },
    },
  });
  if (!aluno) throw new RegraDeNegocio("Conta não encontrada.");
  const antes: PerfilAcademico = {
    curso: aluno.cursoAtual ? { id: aluno.cursoAtual.id, nome: aluno.cursoAtual.nome } : null,
    matriz: aluno.matrizCurricular ? { id: aluno.matrizCurricular.id, nome: aluno.matrizCurricular.nome } : null,
    anoIngresso: aluno.anoIngresso,
    semestreIngresso: aluno.semestreIngresso,
  };
  const avisos: string[] = [];

  let curso = antes.curso;
  const codigo = validavel.curso?.codigo ?? null;
  if (codigo && aluno.cursoAtual?.codigo?.toUpperCase() !== codigo.toUpperCase()) {
    const doDocumento = await db.curso.findFirst({
      where: { codigo: { equals: codigo, mode: "insensitive" }, ativo: true },
      select: { id: true, nome: true },
      orderBy: { criadoEm: "asc" },
    });
    if (doDocumento) curso = doDocumento;
    else avisos.push(`O curso ${codigo} do histórico não está no MATRIZE. Seu curso continua o mesmo.`);
  }

  let matriz = aluno.matrizCurricular && aluno.matrizCurricular.cursoId === curso?.id ? antes.matriz : null;
  const ano = anoDoCurriculo(validavel.curriculo);
  if (curso && ano) {
    const doCurriculo = await db.matrizCurricular.findFirst({
      where: { cursoId: curso.id, anoInicio: ano, ativa: true, status: VISIVEL },
      select: { id: true, nome: true },
    });
    if (doCurriculo) matriz = doCurriculo;
    else if (matriz) avisos.push(`A matriz do currículo ${validavel.curriculo} não está no MATRIZE. Fica a matriz ${matriz.nome}.`);
    else avisos.push(`A matriz do currículo ${validavel.curriculo} não está no MATRIZE.`);
  }

  const { ano: anoIngresso, semestre: semestreIngresso } = resolverIngresso(
    { ano: antes.anoIngresso, semestre: antes.semestreIngresso },
    validavel.ingresso,
  );
  return { antes, depois: { curso, matriz, anoIngresso, semestreIngresso } satisfies PerfilAcademico, avisos };
}

async function matrizDoMapa(perfil: PerfilAcademico) {
  if (!perfil.curso) return null;
  const doPerfil = perfil.matriz
    ? await db.matrizCurricular.findFirst({
        where: { id: perfil.matriz.id, cursoId: perfil.curso.id, status: VISIVEL },
        select: { id: true, nome: true },
      })
    : null;
  return (
    doPerfil ??
    db.matrizCurricular.findFirst({
      where: { cursoId: perfil.curso.id, status: StatusMatriz.PUBLICADA, ativa: true },
      select: { id: true, nome: true },
      orderBy: { anoInicio: "desc" },
    })
  );
}

async function montarPrevia(alunoId: string, importacao: ImportacaoLida): Promise<PreviaHistoricos> {
  const { validavel, visual } = importacao.extraido as unknown as Extraido;
  const conferencia = conferirHistoricos(validavel, visual ?? null, diaLocal(new Date()));
  const perfil = await proporPerfil(alunoId, validavel);
  const matriz = await matrizDoMapa(perfil.depois);
  const [disciplinas, equivalencias] = matriz
    ? await Promise.all([
        db.disciplina.findMany({ where: { matrizCurricularId: matriz.id, ativa: true }, select: { id: true, codigo: true, nome: true } }),
        equivalenciasDaMatriz(matriz.id),
      ])
    : [[], []];
  const equivalentes = equivalentesQueCumprem(equivalencias);
  const registros = matriz
    ? await db.historicoAlunoDisciplina.findMany({
        where: {
          alunoId,
          OR: [
            { disciplina: { matrizCurricularId: matriz.id, ativa: true } },
            ...(equivalentes.length ? [{ disciplinaId: { in: equivalentes.map((d) => d.id) } }] : []),
          ],
        },
        select: {
          disciplinaId: true,
          status: true,
          nota: true,
          frequencia: true,
          periodoCursado: true,
          situacaoDocumento: true,
          atualizadoEm: true,
        },
      })
    : [];
  if (!matriz) {
    perfil.avisos.push("Sem matriz publicada do seu curso, nenhuma disciplina entra no histórico agora. Os arquivos ficam guardados para ler de novo depois.");
  }
  const mescla = planejarMescla(
    consolidarTentativas(validavel.tentativas),
    disciplinas,
    registros.map((r) => ({
      disciplinaId: r.disciplinaId,
      status: r.status,
      nota: r.nota === null ? null : Number(r.nota),
      frequencia: r.frequencia,
      periodoCursado: r.periodoCursado,
      situacaoDocumento: r.situacaoDocumento,
      atualizadoEm: r.atualizadoEm.toISOString(),
    })),
    validavel.emitidoEm,
    equivalentes,
  );
  const doCurriculo =
    matriz && mescla.foraDaMatriz.length
      ? await db.equivalenciaDoSie.findMany({
          where: {
            origem: { matrizCurricularId: matriz.id, ativa: true },
            itens: { some: { codigo: { in: mescla.foraDaMatriz.map((f) => f.codigo.toUpperCase()) } } },
          },
          select: { origem: { select: { codigo: true } }, itens: { select: { codigo: true } } },
        })
      : [];
  const plano: PlanoDeMescla = {
    ...mescla,
    foraDaMatriz: comOQuePodeValer(mescla, [
      ...equivalencias.map((e) => ({ origens: e.origem.map((d) => d.codigo), exigidas: e.equivalentes.map((d) => d.codigo) })),
      ...doCurriculo.map((l) => ({ origens: [l.origem.codigo], exigidas: l.itens.map((i) => i.codigo) })),
    ]),
  };
  const impressao = createHash("sha256")
    .update(
      JSON.stringify({
        perfil: [perfil.depois.curso?.id, perfil.depois.matriz?.id, perfil.depois.anoIngresso, perfil.depois.semestreIngresso],
        matriz: matriz?.id,
        bloqueios: conferencia.bloqueios,
        itens: plano.itens.map((i) => [i.disciplinaId, i.acao, i.novo, i.atual]),
      }),
    )
    .digest("hex");

  return {
    importacaoId: importacao.id,
    impressao,
    documentos: importacao.documentos.map((d) => ({
      id: d.id,
      tipo: d.tipo,
      nomeArquivo: d.nomeArquivo,
      tamanho: d.tamanho,
      emitidoEm: d.emitidoEm ? dataPt(d.emitidoEm.toISOString().slice(0, 10)) : null,
    })),
    aluno: { matricula: validavel.matricula, nome: validavel.nome },
    conferencia,
    perfil,
    matriz,
    academico: {
      curso: validavel.curso ? `${validavel.curso.codigo} · ${validavel.curso.nome}` : null,
      curriculo: validavel.curriculo,
      ingresso: validavel.ingresso ? `${validavel.ingresso.ano}/${validavel.ingresso.semestre}` : null,
      situacao: validavel.situacaoAluno,
      cra: validavel.cra,
      cargaHoraria: validavel.cargaHoraria,
      validoAte: validavel.validoAte ? dataPt(validavel.validoAte) : null,
    },
    plano,
    resumo: resumirPlano(plano),
  };
}

export async function previaPendente(alunoId: string): Promise<PreviaHistoricos | null> {
  const importacao = await db.importacaoHistorico.findFirst({
    where: { alunoId, status: StatusImportacaoHistorico.PREVIA, versaoLeitor: VERSAO_LEITOR },
    select: SELECT_IMPORTACAO,
  });
  return importacao ? montarPrevia(alunoId, importacao) : null;
}

export async function descartarPrevia(alunoId: string): Promise<void> {
  await db.importacaoHistorico.deleteMany({ where: { alunoId, status: StatusImportacaoHistorico.PREVIA } });
}

export interface ResultadoImportacao {
  gravadas: number;
  novas: number;
  atualizadas: number;
  conflitosGravados: number;
  deixadas: number;
  iguais: number;
  mantidos: number;
  fora: number;
  perfilMudou: boolean;
}

export type Confirmacao = { tipo: "aplicada"; resultado: ResultadoImportacao } | { tipo: "mudou"; previa: PreviaHistoricos };

const mesmoPerfil = (a: PerfilAcademico, b: PerfilAcademico) =>
  a.curso?.id === b.curso?.id &&
  a.matriz?.id === b.matriz?.id &&
  a.anoIngresso === b.anoIngresso &&
  a.semestreIngresso === b.semestreIngresso;

export async function confirmarImportacao(
  alunoId: string,
  { importacaoId, impressao, aplicar }: { importacaoId: string; impressao: string; aplicar: readonly string[] },
): Promise<Confirmacao> {
  const importacao = await db.importacaoHistorico.findFirst({
    where: { id: importacaoId, alunoId, status: StatusImportacaoHistorico.PREVIA },
    select: SELECT_IMPORTACAO,
  });
  if (!importacao) throw new RegraDeNegocio("Esta prévia não existe mais. Envie os históricos de novo.");
  const previa = await montarPrevia(alunoId, importacao);
  if (previa.conferencia.bloqueios.length) throw new RegraDeNegocio(previa.conferencia.bloqueios[0]!);
  if (previa.impressao !== impressao) return { tipo: "mudou", previa };

  const marcadas = new Set(aplicar);
  const alteracoes = previa.plano.itens.filter((i) => i.acao !== "igual");
  const gravar = alteracoes.filter((i) => marcadas.has(i.disciplinaId));
  const situacoes = new Map<string, string[]>();
  for (const i of previa.plano.itens)
    if (i.acao === "igual" && i.novo.situacaoDocumento && i.atual?.situacaoDocumento !== i.novo.situacaoDocumento)
      situacoes.set(i.novo.situacaoDocumento, [...(situacoes.get(i.novo.situacaoDocumento) ?? []), i.disciplinaId]);
  const { antes, depois } = previa.perfil;
  const perfilMudou = Boolean(depois.curso) && !mesmoPerfil(antes, depois);
  const resultado: ResultadoImportacao = {
    gravadas: gravar.length,
    novas: gravar.filter((i) => i.acao === "nova").length,
    atualizadas: gravar.filter((i) => i.acao === "atualiza").length,
    conflitosGravados: gravar.filter((i) => i.acao === "conflito").length,
    deixadas: alteracoes.length - gravar.length,
    iguais: previa.resumo.iguais,
    mantidos: previa.resumo.mantidos,
    fora: previa.resumo.fora,
    perfilMudou,
  };

  await db.$transaction(
    async (tx) => {
      // A importação aplicada anterior sai antes, por causa do índice único (aluno, status), e a prévia só
      // vira aplicada uma vez.
      await tx.importacaoHistorico.deleteMany({ where: { alunoId, status: StatusImportacaoHistorico.APLICADA } });
      const { count } = await tx.importacaoHistorico.updateMany({
        where: { id: importacao.id, alunoId, status: StatusImportacaoHistorico.PREVIA },
        data: {
          status: StatusImportacaoHistorico.APLICADA,
          aplicadaEm: new Date(),
          resultado: {
            ...resultado,
            foraDaMatriz: previa.plano.foraDaMatriz,
            perfil: { antes, depois },
          } as unknown as Prisma.InputJsonValue,
        },
      });
      if (count !== 1) throw new RegraDeNegocio("Esta prévia já foi confirmada.");
      if (perfilMudou && depois.curso) {
        await tx.usuario.update({
          where: { id: alunoId },
          data: {
            cursoAtualId: depois.curso.id,
            matrizCurricularId: depois.matriz?.id ?? null,
            anoIngresso: depois.anoIngresso,
            semestreIngresso: depois.semestreIngresso,
          },
        });
      }
      for (const i of gravar) {
        await tx.historicoAlunoDisciplina.upsert({
          where: { alunoId_disciplinaId: { alunoId, disciplinaId: i.disciplinaId } },
          create: { alunoId, disciplinaId: i.disciplinaId, ...i.novo },
          update: i.novo,
        });
      }
      for (const [situacaoDocumento, ids] of situacoes) {
        await tx.historicoAlunoDisciplina.updateMany({ where: { alunoId, disciplinaId: { in: ids } }, data: { situacaoDocumento } });
      }
    },
    { timeout: 20_000 },
  );

  if (perfilMudou) {
    await auditar({
      usuarioId: alunoId,
      acao: "perfil.atualizar",
      entidade: "Usuario",
      entidadeId: alunoId,
      antes: {
        cursoAtualId: antes.curso?.id ?? null,
        matrizCurricularId: antes.matriz?.id ?? null,
        anoIngresso: antes.anoIngresso,
        semestreIngresso: antes.semestreIngresso,
      },
      depois: {
        cursoAtualId: depois.curso?.id ?? null,
        matrizCurricularId: depois.matriz?.id ?? null,
        anoIngresso: depois.anoIngresso,
        semestreIngresso: depois.semestreIngresso,
      },
    });
  }
  await auditar({
    usuarioId: alunoId,
    acao: "historico.importar_historicos",
    entidade: "HistoricoAlunoDisciplina",
    entidadeId: alunoId,
    cursoId: depois.curso?.id ?? null,
    depois: { ...resultado, matrizId: previa.matriz?.id ?? null },
  });
  return { tipo: "aplicada", resultado };
}

export interface HistoricosGuardados {
  aplicadaEm: string;
  documentos: DocumentoDaPrevia[];
  resultado: ResultadoImportacao | null;
  foraDaMatriz: ForaDaMatriz[];
}

export async function historicosGuardados(alunoId: string): Promise<HistoricosGuardados | null> {
  const vigente = await db.importacaoHistorico.findUnique({
    where: { alunoId_status: { alunoId, status: StatusImportacaoHistorico.APLICADA } },
    select: { aplicadaEm: true, resultado: true, documentos: SELECT_IMPORTACAO.documentos },
  });
  if (!vigente?.aplicadaEm) return null;
  const gravado = (vigente.resultado as unknown as (ResultadoImportacao & { foraDaMatriz?: ForaDaMatriz[] }) | null) ?? null;
  return {
    aplicadaEm: dataCurta(vigente.aplicadaEm),
    documentos: vigente.documentos.map((d) => ({
      id: d.id,
      tipo: d.tipo,
      nomeArquivo: d.nomeArquivo,
      tamanho: d.tamanho,
      emitidoEm: d.emitidoEm ? dataPt(d.emitidoEm.toISOString().slice(0, 10)) : null,
    })),
    resultado: gravado,
    foraDaMatriz: gravado?.foraDaMatriz ?? [],
  };
}

export async function documentoDoAluno(alunoId: string, documentoId: string) {
  return db.documentoHistorico.findFirst({
    where: { id: documentoId, importacao: { alunoId } },
    select: { nomeArquivo: true, conteudo: true, tamanho: true },
  });
}

export async function apagarHistoricosGuardados(alunoId: string): Promise<void> {
  await db.importacaoHistorico.deleteMany({ where: { alunoId } });
}
