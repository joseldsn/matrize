"use server";

import { Role, StatusHistorico } from "@prisma/client";

import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { passouDoLimite } from "@/lib/limite-tentativas-servidor";
import type { RegistroAluno, StatusRegistro } from "@/modules/aluno/matriz-derivacao";
import { obterEmentaParaAluno, resolverMatrizDoAluno } from "@/modules/aluno/consultas";
import { historicoSchema } from "@/modules/historico/schemas";
import {
  aplicarStatusHistorico,
  removerRegistroHistorico,
  type ValoresRegistro,
} from "@/modules/historico/service";
import {
  aplicarImportacaoAluno,
  gerarPreviaImportacaoAluno,
  type ResultadoPreviaImportacao,
} from "@/modules/historico-importacao/service";

export interface EntradaRegistro {
  disciplinaId: string;
  status: "APROVADA" | "REPROVADA" | "CURSANDO";
  nota: string;
  frequencia: string;
  periodoCursado: string;
}

export type ResultadoRegistro = { ok: true; registro: RegistroAluno } | { ok: false; erro: string };

export async function salvarRegistroAction(e: EntradaRegistro): Promise<ResultadoRegistro> {
  const sessao = await exigirRole(Role.ALUNO);
  const parsed = historicoSchema.safeParse({
    status: e.status,
    nota: e.nota.trim().replace(",", "."),
    frequencia: e.frequencia,
    periodoCursado: e.periodoCursado,
  });
  if (!parsed.success)
    return { ok: false, erro: parsed.error.errors[0]?.message ?? "Dados inválidos." };
  if (parsed.data.status === StatusHistorico.PENDENTE)
    return { ok: false, erro: "Escolha Cursando, Aprovada ou Reprovada." };
  try {
    const r = await aplicarStatusHistorico(sessao.user.id, e.disciplinaId, parsed.data);
    if (!r) return { ok: false, erro: "Não foi possível salvar." };
    return {
      ok: true,
      registro: {
        status: r.status as RegistroAluno["status"],
        nota: r.nota === null ? null : Number(r.nota),
        frequencia: r.frequencia,
        periodoCursado: r.periodoCursado,
        situacaoDocumento: r.situacaoDocumento,
      },
    };
  } catch (err) {
    if (err instanceof ErroDominio) return { ok: false, erro: err.message };
    throw err;
  }
}

export type ResultadoRemocao =
  | { ok: true; anterior: ValoresRegistro | null }
  | { ok: false; erro: string };

export async function removerRegistroAction(disciplinaId: string): Promise<ResultadoRemocao> {
  const sessao = await exigirRole(Role.ALUNO);
  try {
    return { ok: true, anterior: await removerRegistroHistorico(sessao.user.id, disciplinaId) };
  } catch (err) {
    if (err instanceof ErroDominio) return { ok: false, erro: err.message };
    throw err;
  }
}

export async function ementaAction(disciplinaId: string): Promise<string | null> {
  await exigirRole(Role.ALUNO);
  return obterEmentaParaAluno(disciplinaId);
}

const LIMITE_PDF = 4 * 1024 * 1024;

async function matrizDoAluno(alunoId: string, matrizId: string) {
  const r = await resolverMatrizDoAluno(alunoId, matrizId);
  return r.tipo === "ok" && r.matriz.id === matrizId;
}

export type ResultadoPrevia =
  | { ok: true; previa: ResultadoPreviaImportacao }
  | { ok: false; erro: string; oQueFazer?: string };

export async function previaImportacaoAction(
  matrizId: string,
  formData: FormData,
): Promise<ResultadoPrevia> {
  const sessao = await exigirRole(Role.ALUNO);
  if (!(await matrizDoAluno(sessao.user.id, matrizId)))
    return { ok: false, erro: "Esta matriz não está disponível para você." };

  const arquivo = formData.get("arquivo");
  const texto = String(formData.get("texto") ?? "").trim();
  let entrada: string | Buffer | null = null;
  if (arquivo instanceof File && arquivo.size > 0) {
    if (arquivo.size > LIMITE_PDF) {
      return {
        ok: false,
        erro: "O arquivo tem mais de 4 MB.",
        oQueFazer: "Envie um PDF menor ou cole o texto do histórico.",
      };
    }
    if (!/pdf$/i.test(arquivo.type) && !/\.pdf$/i.test(arquivo.name)) {
      return {
        ok: false,
        erro: "O arquivo não é um PDF.",
        oQueFazer: "Envie o histórico em PDF ou cole o texto.",
      };
    }
    entrada = Buffer.from(await arquivo.arrayBuffer());
  } else if (texto) {
    entrada = texto;
  }
  if (!entrada) return { ok: false, erro: "Envie um PDF ou cole o texto do histórico." };
  const limite = await passouDoLimite("pdf.conta", sessao.user.id);
  if (limite) return { ok: false, erro: limite };

  try {
    return {
      ok: true,
      previa: await gerarPreviaImportacaoAluno(sessao.user.id, entrada, matrizId),
    };
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    const msg = e instanceof Error ? e.message : "";
    if (/encrypt|password|cifrad/i.test(msg)) {
      return {
        ok: false,
        erro: "Este PDF está protegido por senha.",
        oQueFazer: "Remova a senha ou cole o texto do histórico.",
      };
    }
    console.error("[aluno/matriz] erro inesperado ao ler o PDF", e);
    return {
      ok: false,
      erro: "Não deu para ler o texto deste PDF.",
      oQueFazer:
        "Confira se o texto do PDF é selecionável ou cole o texto do histórico em Colar texto.",
    };
  }
}

export interface ItemImportacao {
  disciplinaId: string;
  status: StatusRegistro;
  nota: number | null;
  frequencia: number | null;
  periodoCursado: string | null;
}

export type ResultadoAplicar = { ok: true; aplicadas: number } | { ok: false; erro: string };

export async function aplicarImportacaoAction(
  matrizId: string,
  itens: ItemImportacao[],
): Promise<ResultadoAplicar> {
  const sessao = await exigirRole(Role.ALUNO);
  if (!(await matrizDoAluno(sessao.user.id, matrizId)))
    return { ok: false, erro: "Esta matriz não está disponível para você." };
  try {
    const r = await aplicarImportacaoAluno(sessao.user.id, matrizId, itens);
    return { ok: true, aplicadas: r.aplicadas };
  } catch (e) {
    if (e instanceof ErroDominio) return { ok: false, erro: e.message };
    throw e;
  }
}
