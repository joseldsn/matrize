"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";
import { avisar } from "@/lib/mensagens-servidor";
import {
  avaliarExclusaoDaInstituicao,
  carregarDisciplinaExternaDoCatalogo,
  type DetalheDisciplinaExterna,
} from "@/modules/catalogo-externo/consultas";
import {
  cursoExternoEdicaoSchema,
  cursoExternoSchema,
  disciplinaExternaEdicaoSchema,
  disciplinaExternaSchema,
  instituicaoExternaSchema,
} from "@/modules/catalogo-externo/schemas";
import {
  atualizarCursoExterno,
  atualizarDisciplinaExterna,
  atualizarInstituicao,
  criarCursoExterno,
  criarDisciplinaExterna,
  criarInstituicao,
  definirAtividadeCursoExterno,
  definirAtividadeDisciplinaExterna,
  definirAtividadeInstituicao,
  excluirInstituicao,
} from "@/modules/catalogo-externo/service";
import type { AvaliacaoExclusaoInstituicao } from "@/modules/catalogo-externo/visao";

import { erroDaAcao, erroNoCampo } from "../erro-no-campo";

const BASE = "/coordenacao/equivalencias/instituicoes";

type Resultado = { ok?: boolean; erro?: string };

const revalidar = () => revalidatePath("/coordenacao", "layout");

export type CampoInstituicao = "nome" | "sigla" | "cidade" | "estado" | "observacoes";
export type EstadoInstituicao = { erros?: ErrosCampos<CampoInstituicao>; erro?: string };
const CAMPOS_INSTITUICAO: readonly CampoInstituicao[] = ["nome", "sigla", "cidade", "estado", "observacoes"];

export async function salvarInstituicaoAction(
  id: string | null,
  _estado: EstadoInstituicao,
  formData: FormData,
): Promise<EstadoInstituicao> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const parsed = instituicaoExternaSchema.safeParse(Object.fromEntries(CAMPOS_INSTITUICAO.map((c) => [c, String(formData.get(c) ?? "")])));
  if (!parsed.success) return { erros: errosPorCampo<CampoInstituicao>(parsed.error) };
  let destino: string;
  try {
    destino = id ? (await atualizarInstituicao(id, sessao.user.id, parsed.data)).id : (await criarInstituicao(sessao.user.id, parsed.data)).id;
  } catch (e) {
    return erroNoCampo(e, CAMPOS_INSTITUICAO);
  }
  revalidar();
  await avisar(id ? "instituicao.atualizada" : "instituicao.criada");
  redirect(`${BASE}/${destino}`);
}

export async function definirAtivacaoInstituicaoAction(id: string, ativa: boolean): Promise<Resultado> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await definirAtividadeInstituicao(id, sessao.user.id, ativa);
  } catch (e) {
    return erroDaAcao(e);
  }
  revalidar();
  return { ok: true };
}

export async function avaliarExclusaoInstituicaoAction(id: string): Promise<AvaliacaoExclusaoInstituicao> {
  await exigirRole(Role.COORDENACAO);
  return avaliarExclusaoDaInstituicao(id);
}

export async function excluirInstituicaoAction(id: string): Promise<Resultado> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await excluirInstituicao(id, sessao.user.id);
  } catch (e) {
    return erroDaAcao(e);
  }
  revalidar();
  return { ok: true };
}

export type CampoCursoExterno = "nome" | "grau";
export type ResultadoCursoExterno = Resultado & { erros?: ErrosCampos<CampoCursoExterno> };

export async function salvarCursoExternoAction(
  instituicaoId: string,
  cursoId: string | null,
  valores: Record<CampoCursoExterno, string>,
): Promise<ResultadoCursoExterno> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const dados = { nome: valores.nome, grau: valores.grau };
  try {
    if (cursoId) {
      const parsed = cursoExternoEdicaoSchema.safeParse(dados);
      if (!parsed.success) return { erros: errosPorCampo<CampoCursoExterno>(parsed.error) };
      await atualizarCursoExterno(cursoId, sessao.user.id, parsed.data);
    } else {
      const parsed = cursoExternoSchema.safeParse({ ...dados, instituicaoExternaId: instituicaoId });
      if (!parsed.success) return { erros: errosPorCampo<CampoCursoExterno>(parsed.error) };
      await criarCursoExterno(sessao.user.id, parsed.data);
    }
  } catch (e) {
    return erroNoCampo(e, ["nome", "grau"] as const);
  }
  revalidar();
  return { ok: true };
}

export async function definirAtivacaoCursoExternoAction(cursoId: string, ativo: boolean): Promise<Resultado> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await definirAtividadeCursoExterno(cursoId, sessao.user.id, ativo);
  } catch (e) {
    return erroDaAcao(e);
  }
  revalidar();
  return { ok: true };
}

export type CampoDisciplinaDoCatalogo =
  | "cursoExternoId"
  | "codigo"
  | "nome"
  | "cargaHoraria"
  | "periodoRecomendado"
  | "anoReferencia"
  | "ementa";
export type EstadoDisciplinaDoCatalogo = { erros?: ErrosCampos<CampoDisciplinaDoCatalogo>; erro?: string };
const CAMPOS_DISCIPLINA: readonly CampoDisciplinaDoCatalogo[] = [
  "cursoExternoId",
  "codigo",
  "nome",
  "cargaHoraria",
  "periodoRecomendado",
  "anoReferencia",
  "ementa",
];

function dadosDaDisciplina(formData: FormData) {
  const texto = (c: string) => String(formData.get(c) ?? "").trim();
  return {
    codigo: texto("codigo"),
    nome: texto("nome"),
    cargaHoraria: texto("cargaHoraria"),
    ementa: texto("ementa"),
    periodoRecomendado: texto("periodoRecomendado") || null,
    anoReferencia: texto("anoReferencia") || null,
  };
}

export async function salvarDisciplinaExternaAction(
  instituicaoId: string,
  disciplinaId: string | null,
  _estado: EstadoDisciplinaDoCatalogo,
  formData: FormData,
): Promise<EstadoDisciplinaDoCatalogo> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const dados = dadosDaDisciplina(formData);
  let destino: string;
  try {
    if (disciplinaId) {
      const parsed = disciplinaExternaEdicaoSchema.safeParse(dados);
      if (!parsed.success) return { erros: errosPorCampo<CampoDisciplinaDoCatalogo>(parsed.error) };
      const d = await atualizarDisciplinaExterna(disciplinaId, sessao.user.id, parsed.data, {
        confirmouCompletarCodigo: formData.get("confirmarCodigo") === "on",
      });
      destino = `${BASE}/${instituicaoId}?curso=${d.cursoExternoId}&disciplina=${d.id}`;
    } else {
      const parsed = disciplinaExternaSchema.safeParse({ ...dados, cursoExternoId: String(formData.get("cursoExternoId") ?? "") });
      if (!parsed.success) return { erros: errosPorCampo<CampoDisciplinaDoCatalogo>(parsed.error) };
      const d = await criarDisciplinaExterna(sessao.user.id, parsed.data);
      destino = `${BASE}/${instituicaoId}?curso=${d.cursoExternoId}`;
    }
  } catch (e) {
    return erroNoCampo(e, CAMPOS_DISCIPLINA);
  }
  revalidar();
  await avisar(disciplinaId ? "instituicao.disciplina-atualizada" : "instituicao.disciplina-criada");
  redirect(destino);
}

export async function definirAtivacaoDisciplinaExternaAction(id: string, ativa: boolean): Promise<Resultado> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await definirAtividadeDisciplinaExterna(id, sessao.user.id, ativa);
  } catch (e) {
    return erroDaAcao(e);
  }
  revalidar();
  return { ok: true };
}

export async function detalheDisciplinaExternaAction(id: string): Promise<DetalheDisciplinaExterna | null> {
  await exigirRole(Role.COORDENACAO);
  try {
    return await carregarDisciplinaExternaDoCatalogo(id);
  } catch (e) {
    if (e instanceof ErroDominio) return null;
    throw e;
  }
}
