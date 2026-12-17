"use server";

// A aplicação recebe os PDFs de novo, relê os arquivos e confere a assinatura da prévia, para que os
// dados gravados venham da leitura no servidor, e não do que o navegador enviou.
import { revalidatePath } from "next/cache";
import { Role } from "@prisma/client";
import { z } from "zod";

import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { passouDoLimite } from "@/lib/limite-tentativas-servidor";
import { PdfNaoReconhecido } from "@/modules/grade-importacao/service";
import {
  aplicarImportacaoSie,
  CURSO_NOVO,
  gerarPreviaSie,
  type ArquivoSie,
  type PreviaSie,
  type ResultadoSie,
} from "@/modules/importacao-sie/service";

const LIMITE_TOTAL = 4 * 1024 * 1024;
const MAX_ARQUIVOS = 2;

type Recusa = { ok: false; erro: string; oQueFazer?: string };

async function lerArquivos(formData: FormData): Promise<ArquivoSie[] | Recusa> {
  const arquivos = formData.getAll("arquivos").filter((a): a is File => a instanceof File && a.size > 0);
  if (arquivos.length === 0) return { ok: false, erro: "Escolha ao menos um PDF." };
  if (arquivos.length > MAX_ARQUIVOS) {
    return { ok: false, erro: "Envie no máximo dois PDFs.", oQueFazer: "Um relatório de currículo e um de oferta, do mesmo curso." };
  }
  const naoPdf = arquivos.find((a) => !/pdf$/i.test(a.type) && !/\.pdf$/i.test(a.name));
  if (naoPdf) return { ok: false, erro: `${naoPdf.name} não é um PDF.`, oQueFazer: "Envie os relatórios da UFU em PDF." };
  if (arquivos.reduce((n, a) => n + a.size, 0) > LIMITE_TOTAL) {
    return {
      ok: false,
      erro: "Os arquivos passam de 4 MB juntos.",
      oQueFazer: "Envie os PDFs originais dos relatórios, sem digitalizar, ou um por vez.",
    };
  }
  return Promise.all(arquivos.map(async (a) => ({ nome: a.name, buffer: Buffer.from(await a.arrayBuffer()) })));
}

function recusaDoErro(e: unknown, contexto: string): Recusa {
  if (e instanceof PdfNaoReconhecido) return { ok: false, erro: e.message, oQueFazer: e.oQueFazer };
  if (e instanceof ErroDominio) return { ok: false, erro: e.message };
  const msg = e instanceof Error ? e.message : "";
  if (/encrypt|password|cifrad/i.test(msg)) {
    return {
      ok: false,
      erro: "Um dos PDFs está protegido por senha.",
      oQueFazer: "Abra o arquivo, salve uma cópia sem senha e envie de novo.",
    };
  }
  console.error(`[importar-sie] erro inesperado ${contexto}`, e);
  return { ok: false, erro: "Não deu para ler os PDFs.", oQueFazer: "Confira se o texto dos PDFs é selecionável e envie de novo." };
}

const escolhaCurso = z.union([z.literal(CURSO_NOVO), z.string().uuid(), z.literal("")]);

export type ResultadoPreviaSieAction = { ok: true; previa: PreviaSie } | Recusa;

export async function previaSieAction(formData: FormData): Promise<ResultadoPreviaSieAction> {
  const sessao = await exigirRole(Role.ADMIN_GERAL);
  const universidadeId = z.string().uuid().safeParse(formData.get("universidadeId"));
  if (!universidadeId.success) return { ok: false, erro: "Escolha a universidade." };
  const curso = escolhaCurso.safeParse(String(formData.get("curso") ?? ""));
  const arquivos = await lerArquivos(formData);
  if (!Array.isArray(arquivos)) return arquivos;
  const limite = await passouDoLimite("pdf.conta", sessao.user.id);
  if (limite) return { ok: false, erro: limite };
  try {
    const previa = await gerarPreviaSie(arquivos, {
      universidadeId: universidadeId.data,
      curso: curso.success ? curso.data || undefined : undefined,
    });
    return { ok: true, previa };
  } catch (e) {
    return recusaDoErro(e, "na prévia");
  }
}

export type ResultadoImportarSieAction = { ok: true; resultado: ResultadoSie } | Recusa;

const dadosSchema = z.object({
  universidadeId: z.string().uuid(),
  curso: escolhaCurso,
  nomeMatriz: z.string().max(255).optional(),
  atualizarExistentes: z.boolean().optional(),
  assinatura: z.string().min(1).max(64),
});

export async function importarSieAction(formData: FormData): Promise<ResultadoImportarSieAction> {
  const sessao = await exigirRole(Role.ADMIN_GERAL);
  let bruto: unknown = null;
  try {
    bruto = JSON.parse(String(formData.get("dados") ?? ""));
  } catch {
    bruto = null;
  }
  const dados = dadosSchema.safeParse(bruto);
  if (!dados.success || !dados.data.curso) return { ok: false, erro: "Confira o curso e tente de novo." };
  const arquivos = await lerArquivos(formData);
  if (!Array.isArray(arquivos)) return arquivos;
  const limite = await passouDoLimite("pdf.conta", sessao.user.id);
  if (limite) return { ok: false, erro: limite };
  try {
    const resultado = await aplicarImportacaoSie(sessao.user.id, arquivos, { ...dados.data, curso: dados.data.curso });
    revalidatePath("/admin", "layout");
    return { ok: true, resultado };
  } catch (e) {
    return recusaDoErro(e, "na importação");
  }
}
