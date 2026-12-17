"use server";

import { createHash } from "node:crypto";

import { revalidatePath } from "next/cache";
import { Role } from "@prisma/client";
import { z } from "zod";

import { ErroDominio } from "@/lib/erros";
import { exigirRole } from "@/lib/auth/session";
import { passouDoLimite } from "@/lib/limite-tentativas-servidor";
import { PdfNaoReconhecido } from "@/modules/grade-importacao/service";
import { aplicarOfertasSchema } from "@/modules/ofertas-importacao/schemas";
import {
  aplicarImportacaoOfertas,
  checarPeriodoDestino,
  gerarPreviaOfertas,
  type OfertaExistente,
  type PayloadAplicarOfertas,
  type PeriodoExistenteInfo,
  type ResultadoAplicarOfertas,
  type ResultadoPreviaOfertas,
} from "@/modules/ofertas-importacao/service";

const LIMITE_PDF = 4 * 1024 * 1024;

type Recusa = { ok: false; erro: string; oQueFazer?: string };

function conferirArquivo(arquivo: FormDataEntryValue | null): File | Recusa {
  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { ok: false, erro: "Escolha o PDF da oferta de disciplinas." };
  }
  if (!/pdf$/i.test(arquivo.type) && !/\.pdf$/i.test(arquivo.name)) {
    return {
      ok: false,
      erro: "O arquivo não é um PDF.",
      oQueFazer: "Envie o relatório Oferta de Disciplinas UFU (por Curso) em PDF.",
    };
  }
  if (arquivo.size > LIMITE_PDF) {
    return { ok: false, erro: "O arquivo tem mais de 4 MB.", oQueFazer: "Envie o PDF original do relatório, sem digitalizar." };
  }
  return arquivo;
}

export type ResultadoPreviaOfertasAction = { ok: true; previa: ResultadoPreviaOfertas } | Recusa;

export async function previaOfertasAction(formData: FormData): Promise<ResultadoPreviaOfertasAction> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const arquivo = conferirArquivo(formData.get("arquivo"));
  if (!(arquivo instanceof File)) return arquivo;
  const limite = await passouDoLimite("pdf.conta", sessao.user.id);
  if (limite) return { ok: false, erro: limite };
  try {
    const cursoIdForcado = String(formData.get("cursoId") ?? "").trim() || undefined;
    const anoStr = String(formData.get("ano") ?? "").trim();
    const anoForcado = anoStr ? Number(anoStr) : undefined;
    const semestreForcado = Number(String(formData.get("semestre") ?? "").trim());
    const buffer = Buffer.from(await arquivo.arrayBuffer());
    const previa = await gerarPreviaOfertas(sessao.user.id, buffer, {
      cursoIdForcado,
      anoForcado: anoForcado && Number.isInteger(anoForcado) ? anoForcado : undefined,
      semestreForcado: semestreForcado === 1 || semestreForcado === 2 ? semestreForcado : undefined,
    });
    return { ok: true, previa };
  } catch (e) {
    if (e instanceof PdfNaoReconhecido) return { ok: false, erro: e.message, oQueFazer: e.oQueFazer };
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    const msg = e instanceof Error ? e.message : "";
    if (/encrypt|password|cifrad/i.test(msg)) {
      return {
        ok: false,
        erro: "Este PDF está protegido por senha.",
        oQueFazer: "Abra o arquivo, salve uma cópia sem senha e envie de novo.",
      };
    }
    console.error("[ofertas] erro inesperado ao ler o PDF", e);
    return {
      ok: false,
      erro: "Não deu para ler este PDF.",
      oQueFazer: "Confira se o texto do PDF é selecionável e envie de novo.",
    };
  }
}

export type ResultadoDestinoOfertasAction =
  | { ok: true; periodoExistente: PeriodoExistenteInfo | null; ofertasExistentes: OfertaExistente[] }
  | { ok: false; erro: string };

export async function checarPeriodoDestinoAction(
  cursoId: string,
  ano: number,
  semestre: number,
): Promise<ResultadoDestinoOfertasAction> {
  const sessao = await exigirRole(Role.COORDENACAO);
  if (!z.string().uuid().safeParse(cursoId).success || !Number.isInteger(ano) || (semestre !== 1 && semestre !== 2)) {
    return { ok: false, erro: "Escolha o curso, o ano e o semestre." };
  }
  try {
    return { ok: true, ...(await checarPeriodoDestino(sessao.user.id, cursoId, ano, semestre)) };
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    throw e;
  }
}

export type CampoImportacaoOfertas = "cursoId" | "ano" | "semestre" | "nome";

export type ResultadoImportacaoOfertasAction =
  | ({ ok: true } & ResultadoAplicarOfertas)
  | { ok: false; erro?: string; oQueFazer?: string; erros?: Partial<Record<CampoImportacaoOfertas, string>> };

const destinoSchema = aplicarOfertasSchema.pick({ cursoId: true, ano: true, semestre: true, nome: true });

export async function importarOfertasAction(formData: FormData): Promise<ResultadoImportacaoOfertasAction> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const arquivo = conferirArquivo(formData.get("arquivo"));
  if (!(arquivo instanceof File)) return arquivo;

  let dados: PayloadAplicarOfertas | null;
  try {
    dados = JSON.parse(String(formData.get("dados") ?? "")) as PayloadAplicarOfertas;
  } catch {
    dados = null;
  }
  if (!dados || typeof dados !== "object") return { ok: false, erro: "Confira as turmas e tente de novo." };
  const destino = destinoSchema.safeParse(dados);
  if (!destino.success) {
    const erros: Partial<Record<CampoImportacaoOfertas, string>> = {};
    for (const i of destino.error.issues) erros[i.path[0] as CampoImportacaoOfertas] ??= i.message;
    return { ok: false, erros };
  }

  const buffer = Buffer.from(await arquivo.arrayBuffer());
  const fonte = {
    documento: arquivo.name.slice(0, 255),
    sha256: createHash("sha256").update(buffer).digest("hex"),
    bytes: buffer.length,
  };
  try {
    const r = await aplicarImportacaoOfertas(sessao.user.id, { ...dados, nomeArquivo: fonte.documento }, fonte);
    revalidatePath("/coordenacao", "layout");
    return { ok: true, ...r };
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    throw e;
  }
}
