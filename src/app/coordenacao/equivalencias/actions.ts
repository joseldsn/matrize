"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Role, type EscopoEquivalencia } from "@prisma/client";

import { exigirRole } from "@/lib/auth/session";
import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";
import { avisar } from "@/lib/mensagens-servidor";
import {
  aprovarEquivalencia,
  atualizarEquivalencia,
  criarEquivalencia,
  excluirEquivalencia,
  inativarEquivalencia,
  reabrirEquivalencia,
  reativarEquivalencia,
  rejeitarEquivalencia,
} from "@/modules/equivalencias/service";
import {
  decisaoEquivalenciaSchema,
  equivalenciaEdicaoSchema,
  equivalenciaSchema,
} from "@/modules/equivalencias/schemas";

import { erroDaAcao, erroNoCampo } from "./erro-no-campo";

export type CampoEquivalencia =
  | "origemDisciplinaIds"
  | "equivalenteDisciplinaIds"
  | "observacoes"
  | "statusInicial";
export type EstadoEquivalencia = { erros?: ErrosCampos<CampoEquivalencia>; erro?: string };
type ResultadoAnalise = { ok?: boolean; erro?: string };

const CAMPOS_EQUIVALENCIA: readonly CampoEquivalencia[] = [
  "origemDisciplinaIds",
  "equivalenteDisciplinaIds",
  "observacoes",
  "statusInicial",
];

const idsDoCampo = (formData: FormData, campo: string) => formData.getAll(campo).map(String).filter(Boolean);

function dadosDaEquivalencia(formData: FormData) {
  return {
    origemDisciplinaIds: idsDoCampo(formData, "origemDisciplinaIds"),
    equivalenteDisciplinaIds: idsDoCampo(formData, "equivalenteDisciplinaIds"),
    observacoes: String(formData.get("observacoes") ?? ""),
  };
}

export async function salvarEquivalenciaAction(
  id: string | null,
  _estado: EstadoEquivalencia,
  formData: FormData,
): Promise<EstadoEquivalencia> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const dados = dadosDaEquivalencia(formData);
  let destino: string;
  if (id) {
    const parsed = equivalenciaEdicaoSchema.safeParse(dados);
    if (!parsed.success) return { erros: errosPorCampo<CampoEquivalencia>(parsed.error) };
    try {
      await atualizarEquivalencia(id, sessao.user.id, parsed.data);
    } catch (e) {
      return erroNoCampo(e, CAMPOS_EQUIVALENCIA);
    }
    destino = id;
  } else {
    const parsed = equivalenciaSchema.safeParse({ ...dados, statusInicial: String(formData.get("statusInicial") ?? "") });
    if (!parsed.success) return { erros: errosPorCampo<CampoEquivalencia>(parsed.error) };
    try {
      destino = (await criarEquivalencia(sessao.user.id, parsed.data)).id;
    } catch (e) {
      return erroNoCampo(e, CAMPOS_EQUIVALENCIA);
    }
  }
  revalidatePath("/coordenacao", "layout");
  await avisar(id ? "equivalencia.atualizada" : "equivalencia.criada");
  redirect(`/coordenacao/equivalencias/${destino}`);
}

export async function decidirAnaliseAction(
  id: string,
  intencao: "aprovar" | "rejeitar",
  parecer: string,
): Promise<ResultadoAnalise> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const parsed = decisaoEquivalenciaSchema.safeParse({ intencao, parecer });
  if (!parsed.success) return { erro: parsed.error.errors[0]?.message ?? "Não foi possível decidir." };
  try {
    if (parsed.data.intencao === "aprovar") await aprovarEquivalencia(id, sessao.user.id, parsed.data.parecer);
    else await rejeitarEquivalencia(id, sessao.user.id, parsed.data.parecer ?? "");
  } catch (e) {
    return erroDaAcao(e);
  }
  revalidatePath("/coordenacao", "layout");
  return { ok: true };
}

export async function reabrirAnaliseAction(id: string): Promise<ResultadoAnalise> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await reabrirEquivalencia(id, sessao.user.id);
  } catch (e) {
    return erroDaAcao(e);
  }
  revalidatePath("/coordenacao", "layout");
  return { ok: true };
}

export async function inativarAnaliseAction(id: string): Promise<ResultadoAnalise> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await inativarEquivalencia(id, sessao.user.id);
  } catch (e) {
    return erroDaAcao(e);
  }
  revalidatePath("/coordenacao", "layout");
  return { ok: true };
}

export async function reativarAnaliseAction(id: string): Promise<ResultadoAnalise> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await reativarEquivalencia(id, sessao.user.id);
  } catch (e) {
    return erroDaAcao(e);
  }
  revalidatePath("/coordenacao", "layout");
  return { ok: true };
}

export async function excluirAnaliseAction(id: string, daAnalise: boolean): Promise<ResultadoAnalise> {
  const sessao = await exigirRole(Role.COORDENACAO);
  let escopo: EscopoEquivalencia;
  try {
    escopo = (await excluirEquivalencia(id, sessao.user.id)).escopo;
  } catch (e) {
    return erroDaAcao(e);
  }
  revalidatePath("/coordenacao", "layout");
  if (!daAnalise) return { ok: true };
  const externa = escopo === "EXTERNA";
  await avisar(externa ? "externa.excluida" : "equivalencia.excluida");
  redirect(externa ? "/coordenacao/equivalencias/externas" : "/coordenacao/equivalencias");
}
