"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { passouDoLimite } from "@/lib/limite-tentativas-servidor";
import {
  ArquivosRecusados,
  confirmarImportacao,
  descartarPrevia,
  lerDeNovoOsGuardados,
  lerHistoricos,
  type ArquivoHistorico,
  type CampoHistorico,
  type PreviaHistoricos,
  type ResultadoImportacao,
} from "@/modules/historico-importacao/historicos";

export type ResultadoLeitura =
  | { ok: true; previa: PreviaHistoricos }
  | { ok: false; erro: string; campos?: Partial<Record<CampoHistorico, string>> };

export type ResultadoConfirmacao =
  | { ok: true; resultado: ResultadoImportacao }
  | { ok: false; erro: string; previa?: PreviaHistoricos };

async function arquivo(dados: FormData, campo: CampoHistorico): Promise<ArquivoHistorico | null> {
  const f = dados.get(campo);
  if (!(f instanceof File) || f.size === 0) return null;
  return { nome: f.name, bytes: Buffer.from(await f.arrayBuffer()) };
}

function falha(e: unknown): { ok: false; erro: string; campos?: Partial<Record<CampoHistorico, string>> } {
  if (e instanceof ArquivosRecusados) return { ok: false, erro: e.message, campos: e.porCampo };
  if (e instanceof ErroDominio) return { ok: false, erro: e.message };
  throw e;
}

export async function lerHistoricosAction(dados: FormData): Promise<ResultadoLeitura> {
  const sessao = await exigirRole(Role.ALUNO);
  const limite = await passouDoLimite("pdf.conta", sessao.user.id);
  if (limite) return { ok: false, erro: limite };
  try {
    const previa = await lerHistoricos(sessao.user.id, await arquivo(dados, "validavel"), await arquivo(dados, "visual"));
    return { ok: true, previa };
  } catch (e) {
    return falha(e);
  }
}

export async function lerDeNovoAction(): Promise<ResultadoLeitura> {
  const sessao = await exigirRole(Role.ALUNO);
  const limite = await passouDoLimite("pdf.conta", sessao.user.id);
  if (limite) return { ok: false, erro: limite };
  try {
    return { ok: true, previa: await lerDeNovoOsGuardados(sessao.user.id) };
  } catch (e) {
    return falha(e);
  }
}

const confirmacaoSchema = z.object({
  importacaoId: z.string().uuid(),
  impressao: z.string().regex(/^[0-9a-f]{64}$/),
  aplicar: z.array(z.string().uuid()).max(1000),
});

export async function confirmarHistoricosAction(entrada: unknown): Promise<ResultadoConfirmacao> {
  const sessao = await exigirRole(Role.ALUNO);
  const dados = confirmacaoSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados da prévia inválidos. Envie os históricos de novo." };
  try {
    const r = await confirmarImportacao(sessao.user.id, dados.data);
    if (r.tipo === "mudou") {
      return { ok: false, erro: "Seu histórico mudou desde a prévia. Confira de novo antes de confirmar.", previa: r.previa };
    }
    revalidatePath("/aluno", "layout");
    return { ok: true, resultado: r.resultado };
  } catch (e) {
    return falha(e);
  }
}

export async function descartarPreviaAction(): Promise<void> {
  const sessao = await exigirRole(Role.ALUNO);
  await descartarPrevia(sessao.user.id);
}
