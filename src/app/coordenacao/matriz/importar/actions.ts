"use server";

import { createHash } from "node:crypto";

import { revalidatePath } from "next/cache";
import { Role } from "@prisma/client";
import { z } from "zod";

import { ErroDominio, RecursoDuplicado, RegraDeNegocio } from "@/lib/erros";
import { exigirRole } from "@/lib/auth/session";
import { passouDoLimite } from "@/lib/limite-tentativas-servidor";
import { matrizSchema } from "@/modules/matrizes/schemas";
import {
  aplicarImportacaoGrade,
  checarDestinoGrade,
  gerarPreviaGrade,
  importarGradeEmCopia,
  lerCurriculoDoPdf,
  PdfNaoReconhecido,
  type DestinoGrade,
  type PayloadAplicarGrade,
  type ResultadoPreviaGrade,
} from "@/modules/grade-importacao/service";
import type { MatrizDoCurriculo } from "@/modules/importacao-sie/curriculo";
import {
  atualizarEquivalenciasDaMatriz,
  previaEquivalenciasDaMatriz,
  type PreviaEquivalencias,
} from "@/modules/importacao-sie/equivalencias-service";

const LIMITE_PDF = 4 * 1024 * 1024;

type Recusa = { ok: false; erro: string; oQueFazer?: string };

function conferirArquivo(arquivo: FormDataEntryValue | null): File | Recusa {
  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { ok: false, erro: "Escolha o PDF do Currículo dos Cursos." };
  }
  if (!/pdf$/i.test(arquivo.type) && !/\.pdf$/i.test(arquivo.name)) {
    return { ok: false, erro: "O arquivo não é um PDF.", oQueFazer: "Envie o relatório Currículo dos Cursos (11.02.01.99.13) em PDF." };
  }
  if (arquivo.size > LIMITE_PDF) {
    return {
      ok: false,
      erro: "O arquivo tem mais de 4 MB.",
      oQueFazer: "Envie o PDF original do relatório, sem digitalizar.",
    };
  }
  return arquivo;
}

export type ResultadoPreviaGradeAction = { ok: true; previa: ResultadoPreviaGrade } | Recusa;

function recusaDaLeitura(e: unknown): Recusa | null {
  if (e instanceof PdfNaoReconhecido) return { ok: false, erro: e.message, oQueFazer: e.oQueFazer };
  const msg = e instanceof Error ? e.message : "";
  if (/encrypt|password|cifrad/i.test(msg)) {
    return {
      ok: false,
      erro: "Este PDF está protegido por senha.",
      oQueFazer: "Abra o arquivo, salve uma cópia sem senha e envie de novo.",
    };
  }
  return null;
}

export async function previaGradeAction(formData: FormData): Promise<ResultadoPreviaGradeAction> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const arquivo = conferirArquivo(formData.get("arquivo"));
  if (!(arquivo instanceof File)) return arquivo;
  const limite = await passouDoLimite("pdf.conta", sessao.user.id);
  if (limite) return { ok: false, erro: limite };
  try {
    const cursoIdForcado = String(formData.get("cursoId") ?? "").trim() || undefined;
    const anoStr = String(formData.get("ano") ?? "").trim();
    const anoForcado = anoStr ? Number(anoStr) : undefined;
    const buffer = Buffer.from(await arquivo.arrayBuffer());
    const previa = await gerarPreviaGrade(sessao.user.id, buffer, {
      cursoIdForcado,
      anoForcado: anoForcado && Number.isInteger(anoForcado) ? anoForcado : undefined,
    });
    return { ok: true, previa };
  } catch (e) {
    const recusa = recusaDaLeitura(e);
    if (recusa) return recusa;
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    console.error("[matriz] erro inesperado ao ler o PDF", e);
    return {
      ok: false,
      erro: "Não deu para ler este PDF.",
      oQueFazer: "Confira se o texto do PDF é selecionável e envie de novo.",
    };
  }
}

export type ResultadoDestinoAction = { ok: true; destino: DestinoGrade } | { ok: false; erro: string };

export async function checarDestinoAction(cursoId: string, ano: number): Promise<ResultadoDestinoAction> {
  const sessao = await exigirRole(Role.COORDENACAO);
  if (!z.string().uuid().safeParse(cursoId).success || !Number.isInteger(ano)) {
    return { ok: false, erro: "Escolha o curso e o ano." };
  }
  try {
    return { ok: true, destino: await checarDestinoGrade(sessao.user.id, cursoId, ano) };
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    throw e;
  }
}

export type CampoImportacao = "cursoId" | "nome" | "anoInicio";

export type ResultadoImportacaoAction =
  | {
      ok: true;
      matrizId: string;
      criada: boolean;
      adicionadas: number;
      ignoradas: number;
      preRequisitos: number;
      equivalencias: string | null;
      avisoEquivalencias: string | null;
    }
  | { ok: false; erro?: string; oQueFazer?: string; erros?: Partial<Record<CampoImportacao, string>> };

const itemSchema = z.object({
  codigo: z.string(),
  nome: z.string(),
  cargaHoraria: z.number(),
  chTeorica: z.number().nullable().optional(),
  chPratica: z.number().nullable().optional(),
  periodoRecomendado: z.number().int().nullable(),
});

const dadosSchema = z.object({
  cursoId: z.string().uuid(),
  anoInicio: z.unknown(),
  nome: z.string(),
  origemId: z.string().uuid().nullable(),
  itens: z.array(itemSchema).min(1).max(500),
});

const destinoSchema = matrizSchema.pick({ nome: true, anoInicio: true });

/** Grava as equivalências do currículo depois da matriz. Se falharem, viram aviso e a matriz continua gravada. */
async function equivalenciasDepoisDaMatriz(
  usuarioId: string,
  matrizId: string,
  curriculo: MatrizDoCurriculo,
  fonte: { documento: string; sha256: string },
) {
  try {
    const { texto } = await atualizarEquivalenciasDaMatriz(usuarioId, matrizId, curriculo, fonte, { conferirAno: false });
    return { equivalencias: texto, avisoEquivalencias: null };
  } catch (e) {
    console.error("[matriz] equivalências do currículo não gravadas", e);
    const motivo = e instanceof ErroDominio ? e.message : "Importe o PDF de novo para tentar outra vez.";
    return { equivalencias: null, avisoEquivalencias: `As equivalências do currículo não entraram. ${motivo}` };
  }
}

/**
 * Os pré-requisitos, a unidade e a carga exigida saem do PDF lido de novo aqui, e não do que o
 * navegador enviou. Disciplina sem período entra como optativa.
 */
export async function importarMatrizAction(formData: FormData): Promise<ResultadoImportacaoAction> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const arquivo = conferirArquivo(formData.get("arquivo"));
  if (!(arquivo instanceof File)) return arquivo;

  let bruto: unknown;
  try {
    bruto = JSON.parse(String(formData.get("dados") ?? ""));
  } catch {
    bruto = null;
  }
  const dados = dadosSchema.safeParse(bruto);
  if (!dados.success) return { ok: false, erro: "Confira as disciplinas e tente de novo." };
  const destino = destinoSchema.safeParse({ nome: dados.data.nome, anoInicio: dados.data.anoInicio });
  if (!destino.success) {
    const erros: Partial<Record<CampoImportacao, string>> = {};
    for (const i of destino.error.issues) {
      const campo = i.path[0] as CampoImportacao;
      erros[campo] ??= i.message;
    }
    return { ok: false, erros };
  }

  const limite = await passouDoLimite("pdf.conta", sessao.user.id);
  if (limite) return { ok: false, erro: limite };
  const buffer = Buffer.from(await arquivo.arrayBuffer());
  let curriculo;
  try {
    curriculo = await lerCurriculoDoPdf(buffer);
  } catch (e) {
    const recusa = recusaDaLeitura(e);
    if (recusa) return recusa;
    throw e;
  }
  const fonte = {
    documento: arquivo.name.slice(0, 255),
    sha256: createHash("sha256").update(buffer).digest("hex"),
    bytes: buffer.length,
  };
  const payload: PayloadAplicarGrade = {
    cursoId: dados.data.cursoId,
    anoInicio: destino.data.anoInicio,
    nome: destino.data.nome,
    itens: dados.data.itens.map((i) => ({
      ...i,
      tipo: i.periodoRecomendado === null ? "OPTATIVA" : "OBRIGATORIA",
    })),
  };

  try {
    const r = dados.data.origemId
      ? await importarGradeEmCopia(sessao.user.id, dados.data.origemId, payload, fonte, curriculo)
      : await aplicarImportacaoGrade(sessao.user.id, payload, fonte, curriculo);
    const equivalencias = await equivalenciasDepoisDaMatriz(sessao.user.id, r.matrizId, curriculo, fonte);
    revalidatePath("/coordenacao", "layout");
    return { ok: true, ...r, ...equivalencias };
  } catch (e) {
    if ((e instanceof RecursoDuplicado || e instanceof RegraDeNegocio) && e.campo) {
      const campo: CampoImportacao | null =
        e.campo === "anoInicio" || e.campo === "novoAnoInicio"
          ? "anoInicio"
          : e.campo === "nome" || e.campo === "novoNome"
            ? "nome"
            : e.campo === "cursoId"
              ? "cursoId"
              : null;
      if (campo) return { ok: false, erros: { [campo]: e.message } };
    }
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    throw e;
  }
}

export type ResultadoEquivalenciasAction = ({ ok: true } & PreviaEquivalencias) | Recusa;

async function lerEnvioDeEquivalencias(formData: FormData, usuarioId: string) {
  const arquivo = conferirArquivo(formData.get("arquivo"));
  if (!(arquivo instanceof File)) return arquivo;
  const matrizId = z.string().uuid().safeParse(formData.get("matrizId"));
  if (!matrizId.success) return { ok: false as const, erro: "Escolha a matriz e tente de novo." };
  const limite = await passouDoLimite("pdf.conta", usuarioId);
  if (limite) return { ok: false as const, erro: limite };
  const buffer = Buffer.from(await arquivo.arrayBuffer());
  try {
    return {
      matrizId: matrizId.data,
      curriculo: await lerCurriculoDoPdf(buffer),
      fonte: { documento: arquivo.name.slice(0, 255), sha256: createHash("sha256").update(buffer).digest("hex") },
    };
  } catch (e) {
    const recusa = recusaDaLeitura(e);
    if (recusa) return recusa;
    throw e;
  }
}

export async function previaEquivalenciasAction(formData: FormData): Promise<ResultadoEquivalenciasAction> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const envio = await lerEnvioDeEquivalencias(formData, sessao.user.id);
  if ("ok" in envio) return envio;
  try {
    return { ok: true, ...(await previaEquivalenciasDaMatriz(sessao.user.id, envio.matrizId, envio.curriculo)) };
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    throw e;
  }
}

export async function atualizarEquivalenciasAction(formData: FormData): Promise<ResultadoEquivalenciasAction> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const envio = await lerEnvioDeEquivalencias(formData, sessao.user.id);
  if ("ok" in envio) return envio;
  try {
    const r = await atualizarEquivalenciasDaMatriz(sessao.user.id, envio.matrizId, envio.curriculo, envio.fonte);
    revalidatePath("/coordenacao", "layout");
    revalidatePath("/aluno", "layout");
    return { ok: true, texto: r.texto, novas: r.novas, mudam: r.mudam };
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    throw e;
  }
}
