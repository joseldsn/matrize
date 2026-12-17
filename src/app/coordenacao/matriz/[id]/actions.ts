"use server";

import { Role, TipoPreRequisito } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirRole } from "@/lib/auth/session";
import { ErroDominio, RecursoDuplicado, RegraDeNegocio } from "@/lib/erros";
import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";
import { disciplinaSchema } from "@/modules/disciplinas/schemas";
import {
  excluirDisciplina,
  obterDisciplinaParaCoordenador,
  salvarDisciplina,
  verificarExclusaoDisciplina,
} from "@/modules/disciplinas/service";
import { ementaDaDisciplina } from "@/modules/matrizes/consultas";
import type { AvaliacaoExclusao } from "@/modules/matrizes/exclusao";

export type CampoDisciplinaFolha =
  | "codigo"
  | "nome"
  | "cargaHoraria"
  | "chTeorica"
  | "chPratica"
  | "periodoRecomendado"
  | "tipo"
  | "cor"
  | "ementa"
  | "preRequisitos";

export interface DadosDisciplinaFolha {
  codigo: string;
  nome: string;
  cargaHoraria: string;
  chTeorica: string;
  chPratica: string;
  periodoRecomendado: string;
  tipo: string;
  cor: string;
  ementa?: string;
  preRequisitos?: Array<{ origemId: string; tipo: string }>;
}

export type EstadoDisciplinaFolha = { id?: string; erros?: ErrosCampos<CampoDisciplinaFolha>; erro?: string };

const CAMPOS: readonly string[] = [
  "codigo",
  "nome",
  "cargaHoraria",
  "chTeorica",
  "chPratica",
  "periodoRecomendado",
  "tipo",
  "cor",
  "ementa",
  "preRequisitos",
];

const preRequisitosSchema = z
  .array(z.object({ origemId: z.string().min(1), tipo: z.nativeEnum(TipoPreRequisito) }))
  .max(200)
  .optional();

export async function salvarDisciplinaAction(
  matrizId: string,
  disciplinaId: string | null,
  dados: DadosDisciplinaFolha,
): Promise<EstadoDisciplinaFolha> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const parsed = disciplinaSchema.safeParse(dados);
  if (!parsed.success) return { erros: errosPorCampo<CampoDisciplinaFolha>(parsed.error) };
  const pre = preRequisitosSchema.safeParse(dados.preRequisitos);
  if (!pre.success) return { erros: { preRequisitos: "Confira os pré-requisitos." } };
  try {
    const salva = await salvarDisciplina(matrizId, disciplinaId, sessao.user.id, {
      dados: parsed.data,
      preRequisitos: pre.data,
    });
    revalidatePath(`/coordenacao/matriz/${matrizId}`);
    return { id: salva.id };
  } catch (e) {
    if ((e instanceof RecursoDuplicado || e instanceof RegraDeNegocio) && e.campo && CAMPOS.includes(e.campo)) {
      return { erros: { [e.campo as CampoDisciplinaFolha]: e.message } };
    }
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }
}

export async function ementaDaDisciplinaAction(disciplinaId: string): Promise<string | null> {
  const sessao = await exigirRole(Role.COORDENACAO);
  return ementaDaDisciplina(disciplinaId, sessao.user.id);
}

export async function avaliarExclusaoDisciplinaAction(disciplinaId: string): Promise<AvaliacaoExclusao> {
  const sessao = await exigirRole(Role.COORDENACAO);
  await obterDisciplinaParaCoordenador(disciplinaId, sessao.user.id);
  return (await verificarExclusaoDisciplina(disciplinaId)).avaliacao;
}

export async function excluirDisciplinaAction(matrizId: string, disciplinaId: string): Promise<{ ok?: boolean; erro?: string }> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await excluirDisciplina(disciplinaId, sessao.user.id);
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }
  revalidatePath(`/coordenacao/matriz/${matrizId}`);
  return { ok: true };
}
