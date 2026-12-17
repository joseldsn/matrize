"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { exigirRole } from "@/lib/auth/session";
import { ErroDominio, RecursoDuplicado, RegraDeNegocio } from "@/lib/erros";
import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";
import { avisar } from "@/lib/mensagens-servidor";
import type { AvaliacaoExclusao } from "@/modules/cursos/exclusao";
import { cursoSchema } from "@/modules/cursos/schemas";
import {
  alternarAtivacaoCurso,
  atualizarCurso,
  criarCurso,
  excluirCurso,
  verificarExclusaoCurso,
} from "@/modules/cursos/service";

export type CampoCurso = "universidadeId" | "nome" | "codigo" | "grau" | "turno" | "campus";
export type EstadoCurso = { erros?: ErrosCampos<CampoCurso>; erro?: string };

export async function salvarCursoAction(id: string | null, _estadoAnterior: EstadoCurso, formData: FormData): Promise<EstadoCurso> {
  const sessao = await exigirRole(Role.ADMIN_GERAL);
  const parsed = cursoSchema.safeParse({
    universidadeId: String(formData.get("universidadeId") ?? ""),
    nome: formData.get("nome") ?? "",
    codigo: formData.get("codigo") ?? "",
    grau: formData.get("grau") ?? "",
    turno: formData.get("turno") ?? "",
    campus: formData.get("campus") ?? "",
  });
  if (!parsed.success) return { erros: errosPorCampo<CampoCurso>(parsed.error) };

  try {
    if (id) await atualizarCurso(id, parsed.data, sessao.user.id);
    else await criarCurso(parsed.data, sessao.user.id);
  } catch (e) {
    if (e instanceof RecursoDuplicado) return { erros: { nome: e.message } };
    if (e instanceof RegraDeNegocio) return { erros: { universidadeId: e.message } };
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }

  revalidatePath("/admin", "layout");
  await avisar(id ? "curso.salvo" : "curso.criado");
  redirect("/admin/cursos");
}

export async function definirAtivacaoCursoAction(id: string, ativo: boolean): Promise<{ ok?: boolean; erro?: string }> {
  const sessao = await exigirRole(Role.ADMIN_GERAL);
  try {
    await alternarAtivacaoCurso(id, sessao.user.id, ativo);
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function avaliarExclusaoCursoAction(id: string): Promise<AvaliacaoExclusao> {
  await exigirRole(Role.ADMIN_GERAL);
  const { avaliacao } = await verificarExclusaoCurso(id);
  return avaliacao;
}

export async function excluirCursoAction(id: string): Promise<{ ok?: boolean; erro?: string }> {
  const sessao = await exigirRole(Role.ADMIN_GERAL);
  try {
    await excluirCurso(id, sessao.user.id);
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}
