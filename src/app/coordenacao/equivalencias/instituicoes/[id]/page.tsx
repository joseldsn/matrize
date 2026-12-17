import { Role } from "@prisma/client";
import { notFound } from "next/navigation";
import { cache } from "react";

import { listarCursosCoordenadosPor } from "@/lib/auth/permissoes";
import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import {
  carregarDisciplinaExternaDoCatalogo,
  carregarInstituicaoDoCatalogo,
  contarAnalisesDaInstituicaoNaConta,
  historicoDaInstituicao,
} from "@/modules/catalogo-externo/consultas";
import { nomeCurtoDaInstituicao } from "@/modules/catalogo-externo/visao";

import { TelaInstituicao } from "./tela-instituicao";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ disciplina?: string }> };

const carregar = cache(async (id: string) => {
  try {
    return await carregarInstituicaoDoCatalogo(id);
  } catch (e) {
    if (e instanceof ErroDominio) notFound();
    throw e;
  }
});

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  return { title: nomeCurtoDaInstituicao(await carregar(id)) };
}

export default async function InstituicaoPage({ params, searchParams }: Props) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const { id } = await params;
  const { disciplina } = await searchParams;
  const inst = await carregar(id);
  const daInstituicao = Boolean(disciplina && inst.cursos.some((c) => c.disciplinas.some((d) => d.id === disciplina)));
  const [cursoIds, historico, inicial] = await Promise.all([
    listarCursosCoordenadosPor(sessao.user.id),
    historicoDaInstituicao(inst, sessao.user.id),
    daInstituicao && disciplina ? carregarDisciplinaExternaDoCatalogo(disciplina) : Promise.resolve(null),
  ]);
  const analises = await contarAnalisesDaInstituicaoNaConta(inst.id, cursoIds);
  return <TelaInstituicao instituicao={inst} analises={analises} historico={historico.grupos} inicial={inicial} />;
}
