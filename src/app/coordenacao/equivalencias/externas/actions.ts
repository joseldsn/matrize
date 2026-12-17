"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Role } from "@prisma/client";

import { exigirRole } from "@/lib/auth/session";
import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";
import { avisar } from "@/lib/mensagens-servidor";
import { disciplinaExternaSchema } from "@/modules/catalogo-externo/schemas";
import { criarDisciplinaExterna } from "@/modules/catalogo-externo/service";
import type { DisciplinaExternaDoSeletor } from "@/modules/equivalencias/consultas";
import { atualizarEquivalenciaExterna, criarEquivalenciaExterna } from "@/modules/equivalencias/service";
import { equivalenciaExternaEdicaoSchema, equivalenciaExternaSchema } from "@/modules/equivalencias/schemas";

import { erroNoCampo } from "../erro-no-campo";

const BASE = "/coordenacao/equivalencias/externas";

export type CampoAnaliseExterna =
  | "origemDisciplinaIds"
  | "disciplinaExternaIds"
  | "observacoes"
  | "statusInicial";
export type EstadoAnaliseExterna = { erros?: ErrosCampos<CampoAnaliseExterna>; erro?: string };

const CAMPOS_ANALISE: readonly CampoAnaliseExterna[] = [
  "origemDisciplinaIds",
  "disciplinaExternaIds",
  "observacoes",
  "statusInicial",
];

function dadosDaAnalise(formData: FormData) {
  const ids = (campo: string) => formData.getAll(campo).map(String).filter(Boolean);
  return {
    origemDisciplinaIds: ids("origemDisciplinaIds"),
    disciplinaExternaIds: ids("disciplinaExternaIds"),
    observacoes: String(formData.get("observacoes") ?? ""),
  };
}

export async function salvarAnaliseExternaAction(
  id: string | null,
  _estado: EstadoAnaliseExterna,
  formData: FormData,
): Promise<EstadoAnaliseExterna> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const dados = dadosDaAnalise(formData);
  let destino: string;
  if (id) {
    const parsed = equivalenciaExternaEdicaoSchema.safeParse(dados);
    if (!parsed.success) return { erros: errosPorCampo<CampoAnaliseExterna>(parsed.error) };
    try {
      await atualizarEquivalenciaExterna(id, sessao.user.id, parsed.data);
    } catch (e) {
      return erroNoCampo(e, CAMPOS_ANALISE);
    }
    destino = id;
  } else {
    const parsed = equivalenciaExternaSchema.safeParse({ ...dados, statusInicial: String(formData.get("statusInicial") ?? "") });
    if (!parsed.success) return { erros: errosPorCampo<CampoAnaliseExterna>(parsed.error) };
    try {
      destino = (await criarEquivalenciaExterna(sessao.user.id, parsed.data)).id;
    } catch (e) {
      return erroNoCampo(e, CAMPOS_ANALISE);
    }
  }
  revalidatePath("/coordenacao", "layout");
  await avisar(id ? "externa.atualizada" : "externa.criada");
  redirect(`${BASE}/${destino}`);
}

export type CampoDisciplinaExterna = "codigo" | "nome" | "cargaHoraria" | "periodoRecomendado" | "anoReferencia" | "ementa";
export type ResultadoDisciplinaExterna = {
  erros?: ErrosCampos<CampoDisciplinaExterna>;
  erro?: string;
  disciplina?: DisciplinaExternaDoSeletor;
};

const CAMPOS_DISCIPLINA: readonly CampoDisciplinaExterna[] = ["codigo", "nome", "cargaHoraria", "periodoRecomendado", "anoReferencia", "ementa"];

export async function cadastrarDisciplinaExternaAction(
  cursoExternoId: string,
  valores: Record<CampoDisciplinaExterna, string>,
): Promise<ResultadoDisciplinaExterna> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const parsed = disciplinaExternaSchema.safeParse({
    cursoExternoId,
    codigo: valores.codigo,
    nome: valores.nome,
    cargaHoraria: valores.cargaHoraria.trim(),
    ementa: valores.ementa,
    periodoRecomendado: valores.periodoRecomendado.trim() || null,
    anoReferencia: valores.anoReferencia.trim() || null,
  });
  if (!parsed.success) return { erros: errosPorCampo<CampoDisciplinaExterna>(parsed.error) };
  try {
    const d = await criarDisciplinaExterna(sessao.user.id, parsed.data);
    revalidatePath("/coordenacao", "layout");
    return {
      disciplina: { id: d.id, cursoId: d.cursoExternoId, codigo: d.codigo, nome: d.nome, horas: d.cargaHoraria, ano: d.anoReferencia },
    };
  } catch (e) {
    return erroNoCampo(e, CAMPOS_DISCIPLINA);
  }
}
