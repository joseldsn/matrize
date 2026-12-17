"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Role } from "@prisma/client";

import { exigirRole } from "@/lib/auth/session";
import { anoAtualLocal } from "@/lib/datas";
import { db } from "@/lib/db";
import { ErroDominio, RecursoDuplicado, RegraDeNegocio } from "@/lib/erros";
import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";
import { avisar } from "@/lib/mensagens-servidor";
import type { AvaliacaoExclusao } from "@/modules/matrizes/exclusao";
import { sugestaoNovaVersao } from "@/modules/matrizes/lista";
import type { ResumoPublicacao } from "@/modules/matrizes/publicacao";
import {
  arquivarMatriz,
  atualizarMetaMatriz,
  criarMatriz,
  duplicarMatriz,
  excluirMatriz,
  inserirPeriodoNoMeio,
  marcarMatrizComoConferida,
  obterMatrizParaCoordenador,
  prepararPublicacao,
  publicarMatriz,
  verificarExclusaoMatriz,
} from "@/modules/matrizes/service";
import {
  matrizDuplicacaoSchema,
  matrizEdicaoSchema,
  matrizSchema,
} from "@/modules/matrizes/schemas";

export type CampoMatriz = "cursoId" | "nome" | "anoInicio" | "qtdePeriodos" | "chExigida" | "chOptativas" | "chComplementares";
export type EstadoMatriz = { erros?: ErrosCampos<CampoMatriz>; erro?: string };
export type Resultado = { ok?: boolean; erro?: string };

const CAMPOS_MATRIZ: readonly string[] = ["cursoId", "nome", "anoInicio", "qtdePeriodos", "chExigida", "chOptativas", "chComplementares"];

function erroDaMatriz(e: unknown, padrao?: CampoMatriz): EstadoMatriz {
  if (e instanceof RecursoDuplicado || e instanceof RegraDeNegocio) {
    const campo = e.campo && CAMPOS_MATRIZ.includes(e.campo) ? (e.campo as CampoMatriz) : padrao;
    if (campo) return { erros: { [campo]: e.message } };
  }
  if (e instanceof ErroDominio) return { erro: e.message };
  throw e;
}

function resultadoDe(e: unknown): Resultado {
  if (e instanceof ErroDominio) return { erro: e.message };
  throw e;
}

export async function salvarMatrizAction(id: string | null, _estado: EstadoMatriz, formData: FormData): Promise<EstadoMatriz> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const valores = {
    cursoId: String(formData.get("cursoId") ?? ""),
    nome: formData.get("nome") ?? "",
    anoInicio: formData.get("anoInicio") ?? "",
    qtdePeriodos: formData.get("qtdePeriodos") ?? "",
    chExigida: formData.get("chExigida") ?? "",
    chOptativas: formData.get("chOptativas") ?? "",
    chComplementares: formData.get("chComplementares") ?? "",
  };
  let destino: string;
  if (id) {
    const parsed = matrizEdicaoSchema.safeParse(valores);
    if (!parsed.success) return { erros: errosPorCampo<CampoMatriz>(parsed.error) };
    try {
      await atualizarMetaMatriz(id, sessao.user.id, parsed.data);
    } catch (e) {
      return erroDaMatriz(e);
    }
    destino = id;
  } else {
    const parsed = matrizSchema.safeParse(valores);
    if (!parsed.success) return { erros: errosPorCampo<CampoMatriz>(parsed.error) };
    try {
      destino = (await criarMatriz(sessao.user.id, parsed.data)).id;
    } catch (e) {
      return erroDaMatriz(e, "cursoId");
    }
  }
  revalidatePath("/coordenacao", "layout");
  await avisar(id ? "matriz.atualizada" : "matriz.criada");
  redirect(`/coordenacao/matriz/${destino}`);
}

export async function prepararPublicacaoAction(id: string): Promise<ResumoPublicacao & { nome: string }> {
  const sessao = await exigirRole(Role.COORDENACAO);
  return prepararPublicacao(id, sessao.user.id);
}

export async function publicarAction(id: string): Promise<Resultado> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await publicarMatriz(id, sessao.user.id);
  } catch (e) {
    return resultadoDe(e);
  }
  revalidatePath("/coordenacao", "layout");
  return { ok: true };
}

export async function arquivarAction(id: string): Promise<Resultado> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await arquivarMatriz(id, sessao.user.id);
  } catch (e) {
    return resultadoDe(e);
  }
  revalidatePath("/coordenacao", "layout");
  return { ok: true };
}

export async function avaliarExclusaoMatrizAction(id: string): Promise<AvaliacaoExclusao> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const matriz = await obterMatrizParaCoordenador(id, sessao.user.id);
  return (await verificarExclusaoMatriz(id, matriz.status)).avaliacao;
}

export async function excluirMatrizAction(id: string, voltarParaLista: boolean): Promise<Resultado> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await excluirMatriz(id, sessao.user.id);
  } catch (e) {
    return resultadoDe(e);
  }
  revalidatePath("/coordenacao", "layout");
  if (!voltarParaLista) return { ok: true };
  await avisar("matriz.excluida");
  redirect("/coordenacao/matriz");
}

export async function prepararVersaoAction(id: string): Promise<{ nome: string; ano: number; disciplinas: number }> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const origem = await obterMatrizParaCoordenador(id, sessao.user.id);
  const anos = await db.matrizCurricular.findMany({ where: { cursoId: origem.cursoId }, select: { anoInicio: true } });
  const sugestao = sugestaoNovaVersao(origem, anos.map((a) => a.anoInicio), anoAtualLocal());
  return { ...sugestao, disciplinas: origem.disciplinas.length };
}

export type CampoVersao = "novoNome" | "novoAnoInicio";
export type EstadoVersao = { id?: string; erros?: ErrosCampos<CampoVersao>; erro?: string };

export async function criarVersaoAction(origemId: string, dados: { novoNome: string; novoAnoInicio: string }): Promise<EstadoVersao> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const parsed = matrizDuplicacaoSchema.safeParse(dados);
  if (!parsed.success) return { erros: errosPorCampo<CampoVersao>(parsed.error) };
  try {
    const nova = await duplicarMatriz(origemId, sessao.user.id, parsed.data);
    revalidatePath("/coordenacao", "layout");
    return { id: nova.id };
  } catch (e) {
    if (e instanceof RecursoDuplicado) return { erros: { novoAnoInicio: e.message } };
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }
}

export async function conferirMatrizAction(id: string): Promise<Resultado> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await marcarMatrizComoConferida(id, sessao.user.id);
  } catch (e) {
    return resultadoDe(e);
  }
  revalidatePath(`/coordenacao/matriz/${id}`);
  return { ok: true };
}

export async function inserirPeriodoAction(id: string, posicao: number): Promise<Resultado> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await inserirPeriodoNoMeio(id, sessao.user.id, posicao);
  } catch (e) {
    return resultadoDe(e);
  }
  revalidatePath("/coordenacao", "layout");
  return { ok: true };
}
