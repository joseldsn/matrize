"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Role } from "@prisma/client";

import { ErroDominio, RecursoDuplicado, RegraDeNegocio } from "@/lib/erros";
import { exigirRole } from "@/lib/auth/session";
import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";
import { avisar } from "@/lib/mensagens-servidor";
import type { AvaliacaoExclusao } from "@/modules/matrizes/exclusao";
import { origensDeDuplicacao, type OrigemDuplicacao } from "@/modules/periodos/consultas";
import type { ResumoPublicacaoPeriodo } from "@/modules/periodos/lista";
import {
  arquivarPeriodo,
  atualizarMetaPeriodo,
  criarPeriodo,
  duplicarPeriodo,
  excluirPeriodo,
  marcarPeriodoComoConferido,
  obterPeriodoParaCoordenador,
  prepararDuplicacaoPeriodo,
  prepararPublicacaoPeriodo,
  publicarPeriodo,
  verificarExclusaoPeriodo,
} from "@/modules/periodos/service";
import {
  periodoDuplicacaoSchema,
  periodoEdicaoSchema,
  periodoSchema,
} from "@/modules/periodos/schemas";

export type CampoPeriodo = "cursoId" | "nome" | "ano" | "semestre";
export type EstadoPeriodo = { erros?: ErrosCampos<CampoPeriodo>; erro?: string };
export type Resultado = { ok?: boolean; erro?: string };

const CAMPOS_PERIODO: readonly string[] = ["cursoId", "nome", "ano", "semestre"];

function erroDoPeriodo(e: unknown, padrao?: CampoPeriodo): EstadoPeriodo {
  if (e instanceof RecursoDuplicado || e instanceof RegraDeNegocio) {
    const campo = e.campo && CAMPOS_PERIODO.includes(e.campo) ? (e.campo as CampoPeriodo) : padrao;
    if (campo) return { erros: { [campo]: e.message } };
  }
  if (e instanceof ErroDominio) return { erro: e.message };
  throw e;
}

function resultadoDe(e: unknown): Resultado {
  if (e instanceof ErroDominio) return { erro: e.message };
  throw e;
}

export async function salvarPeriodoAction(id: string | null, _estado: EstadoPeriodo, formData: FormData): Promise<EstadoPeriodo> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const valores = {
    cursoId: String(formData.get("cursoId") ?? ""),
    nome: formData.get("nome") ?? "",
    ano: formData.get("ano") ?? "",
    semestre: formData.get("semestre") ?? "",
  };
  let destino: string;
  if (id) {
    const parsed = periodoEdicaoSchema.safeParse(valores);
    if (!parsed.success) return { erros: errosPorCampo<CampoPeriodo>(parsed.error) };
    try {
      await atualizarMetaPeriodo(id, sessao.user.id, parsed.data);
    } catch (e) {
      return erroDoPeriodo(e);
    }
    destino = id;
  } else {
    const parsed = periodoSchema.safeParse(valores);
    if (!parsed.success) return { erros: errosPorCampo<CampoPeriodo>(parsed.error) };
    try {
      destino = (await criarPeriodo(sessao.user.id, parsed.data)).id;
    } catch (e) {
      return erroDoPeriodo(e, "cursoId");
    }
  }
  revalidatePath("/coordenacao", "layout");
  await avisar(id ? "periodo.atualizado" : "periodo.criado");
  redirect(`/coordenacao/horarios/${destino}`);
}

export async function prepararPublicacaoPeriodoAction(id: string): Promise<ResumoPublicacaoPeriodo> {
  const sessao = await exigirRole(Role.COORDENACAO);
  return prepararPublicacaoPeriodo(id, sessao.user.id);
}

export async function publicarAction(id: string): Promise<Resultado> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await publicarPeriodo(id, sessao.user.id);
  } catch (e) {
    return resultadoDe(e);
  }
  revalidatePath("/coordenacao", "layout");
  return { ok: true };
}

export async function arquivarAction(id: string): Promise<Resultado> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await arquivarPeriodo(id, sessao.user.id);
  } catch (e) {
    return resultadoDe(e);
  }
  revalidatePath("/coordenacao", "layout");
  return { ok: true };
}

export async function avaliarExclusaoPeriodoAction(id: string): Promise<AvaliacaoExclusao> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const periodo = await obterPeriodoParaCoordenador(id, sessao.user.id);
  return (await verificarExclusaoPeriodo(id, periodo.status)).avaliacao;
}

export async function excluirAction(id: string, voltarParaLista: boolean): Promise<Resultado> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await excluirPeriodo(id, sessao.user.id);
  } catch (e) {
    return resultadoDe(e);
  }
  revalidatePath("/coordenacao", "layout");
  if (!voltarParaLista) return { ok: true };
  await avisar("periodo.excluido");
  redirect("/coordenacao/horarios");
}

export async function prepararDuplicacaoAction(
  id: string,
): Promise<{ nome: string; ano: number; semestre: 1 | 2; ofertasAtivas: number; cursoNome: string }> {
  const sessao = await exigirRole(Role.COORDENACAO);
  return prepararDuplicacaoPeriodo(id, sessao.user.id);
}

export type CampoDuplicacao = "novoNome" | "novoAno" | "novoSemestre";
export type EstadoDuplicacao = { id?: string; erros?: ErrosCampos<CampoDuplicacao>; erro?: string };

export async function duplicarAction(
  origemId: string,
  dados: { novoNome: string; novoAno: string; novoSemestre: string },
): Promise<EstadoDuplicacao> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const parsed = periodoDuplicacaoSchema.safeParse(dados);
  if (!parsed.success) return { erros: errosPorCampo<CampoDuplicacao>(parsed.error) };
  try {
    const novo = await duplicarPeriodo(origemId, sessao.user.id, parsed.data);
    revalidatePath("/coordenacao", "layout");
    return { id: novo.id };
  } catch (e) {
    if (e instanceof RecursoDuplicado) return { erros: { novoSemestre: e.message } };
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }
}

export async function conferirPeriodoAction(id: string): Promise<Resultado> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await marcarPeriodoComoConferido(id, sessao.user.id);
  } catch (e) {
    return resultadoDe(e);
  }
  revalidatePath(`/coordenacao/horarios/${id}`);
  return { ok: true };
}

export async function origensDeDuplicacaoAction(): Promise<OrigemDuplicacao[]> {
  const sessao = await exigirRole(Role.COORDENACAO);
  return origensDeDuplicacao(sessao.user.id);
}
