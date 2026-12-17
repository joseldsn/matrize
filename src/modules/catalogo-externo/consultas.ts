import { EscopoEquivalencia, Role, StatusEquivalencia } from "@prisma/client";

import { db } from "@/lib/db";
import { RecursoNaoEncontrado } from "@/lib/erros";
import { carregarLinhaTempo, type LinhaTempoCarregada } from "@/modules/auditoria/consulta";

import { avaliarExclusaoInstituicao, nomeCurtoDaInstituicao, type AvaliacaoExclusaoInstituicao } from "./visao";

export interface LinhaInstituicao {
  id: string;
  sigla: string | null;
  nome: string;
  cidade: string | null;
  estado: string | null;
  ativa: boolean;
  cursos: number;
  disciplinas: number;
}

export async function listarInstituicoesDoCatalogo(busca?: string): Promise<LinhaInstituicao[]> {
  const termo = busca?.trim();
  const contem = { contains: termo, mode: "insensitive" as const };
  const lista = await db.instituicaoExterna.findMany({
    where: termo
      ? {
          OR: [
            { nome: contem },
            { sigla: contem },
            { cidade: contem },
            { cursos: { some: { nome: contem } } },
            { cursos: { some: { disciplinas: { some: { OR: [{ nome: contem }, { codigo: contem }] } } } } },
          ],
        }
      : undefined,
    select: {
      id: true,
      sigla: true,
      nome: true,
      cidade: true,
      estado: true,
      ativa: true,
      cursos: { select: { _count: { select: { disciplinas: true } } } },
    },
    orderBy: [{ ativa: "desc" }, { nome: "asc" }],
  });
  return lista.map(({ cursos, ...i }) => ({ ...i, cursos: cursos.length, disciplinas: cursos.reduce((s, c) => s + c._count.disciplinas, 0) }));
}

export interface DisciplinaDaInstituicao {
  id: string;
  codigo: string | null;
  nome: string;
  horas: number;
  periodo: number | null;
  ano: number | null;
  ativa: boolean;
  analises: number;
  temEmenta: boolean;
}

export interface CursoDaInstituicao {
  id: string;
  nome: string;
  grau: string | null;
  ativo: boolean;
  disciplinas: DisciplinaDaInstituicao[];
}

export interface InstituicaoDoCatalogo {
  id: string;
  sigla: string | null;
  nome: string;
  cidade: string | null;
  estado: string | null;
  observacoes: string | null;
  ativa: boolean;
  cursos: CursoDaInstituicao[];
}

export async function carregarInstituicaoDoCatalogo(id: string): Promise<InstituicaoDoCatalogo> {
  const [inst, semEmenta] = await Promise.all([
    db.instituicaoExterna.findUnique({
      where: { id },
      select: {
        id: true,
        sigla: true,
        nome: true,
        cidade: true,
        estado: true,
        observacoes: true,
        ativa: true,
        cursos: {
          orderBy: [{ ativo: "desc" }, { nome: "asc" }],
          select: {
            id: true,
            nome: true,
            grau: true,
            ativo: true,
            disciplinas: {
              orderBy: [{ ativa: "desc" }, { codigo: "asc" }, { nome: "asc" }],
              select: {
                id: true,
                codigo: true,
                nome: true,
                cargaHoraria: true,
                periodoRecomendado: true,
                anoReferencia: true,
                ativa: true,
                _count: { select: { equivalenciaItens: true } },
              },
            },
          },
        },
      },
    }),
    db.disciplinaExterna.findMany({ where: { cursoExterno: { instituicaoExternaId: id }, ementa: null }, select: { id: true } }),
  ]);
  if (!inst) throw new RecursoNaoEncontrado("Instituição externa");
  const vazias = new Set(semEmenta.map((d) => d.id));
  return {
    ...inst,
    cursos: inst.cursos.map((c) => ({
      id: c.id,
      nome: c.nome,
      grau: c.grau,
      ativo: c.ativo,
      disciplinas: c.disciplinas.map((d) => ({
        id: d.id,
        codigo: d.codigo,
        nome: d.nome,
        horas: d.cargaHoraria,
        periodo: d.periodoRecomendado,
        ano: d.anoReferencia,
        ativa: d.ativa,
        analises: d._count.equivalenciaItens,
        temEmenta: !vazias.has(d.id),
      })),
    })),
  };
}

export async function contarAnalisesDaInstituicaoNaConta(id: string, cursoIds: string[]): Promise<number> {
  if (cursoIds.length === 0) return 0;
  return db.equivalencia.count({
    where: {
      escopo: EscopoEquivalencia.EXTERNA,
      ativa: true,
      cursoId: { in: cursoIds },
      itens: { some: { disciplinaExterna: { cursoExterno: { instituicaoExternaId: id } } } },
    },
  });
}

export async function historicoDaInstituicao(inst: InstituicaoDoCatalogo, voce: string): Promise<LinhaTempoCarregada> {
  return carregarLinhaTempo(
    {
      tipo: "objetos",
      objetos: [
        { entidade: "InstituicaoExterna", ids: [inst.id] },
        { entidade: "CursoExterno", ids: inst.cursos.map((c) => c.id) },
        { entidade: "DisciplinaExterna", ids: inst.cursos.flatMap((c) => c.disciplinas.map((d) => d.id)) },
      ],
    },
    {},
    { perfil: Role.COORDENACAO, voce, semLink: true },
  );
}

export interface DetalheDisciplinaExterna {
  id: string;
  instituicaoId: string;
  instituicao: string;
  instituicaoAtiva: boolean;
  cursoId: string;
  curso: string;
  cursoAtivo: boolean;
  codigo: string | null;
  nome: string;
  horas: number;
  periodo: number | null;
  ano: number | null;
  ativa: boolean;
  ementa: string | null;
  analises: number;
  travada: boolean;
}

export async function carregarDisciplinaExternaDoCatalogo(id: string): Promise<DetalheDisciplinaExterna> {
  const d = await db.disciplinaExterna.findUnique({
    where: { id },
    select: {
      id: true,
      codigo: true,
      nome: true,
      cargaHoraria: true,
      periodoRecomendado: true,
      anoReferencia: true,
      ativa: true,
      ementa: true,
      cursoExterno: {
        select: { id: true, nome: true, ativo: true, instituicao: { select: { id: true, sigla: true, nome: true, ativa: true } } },
      },
      equivalenciaItens: { select: { equivalencia: { select: { status: true } } } },
    },
  });
  if (!d) throw new RecursoNaoEncontrado("Disciplina externa");
  return {
    id: d.id,
    instituicaoId: d.cursoExterno.instituicao.id,
    instituicao: nomeCurtoDaInstituicao(d.cursoExterno.instituicao),
    instituicaoAtiva: d.cursoExterno.instituicao.ativa,
    cursoId: d.cursoExterno.id,
    curso: d.cursoExterno.nome,
    cursoAtivo: d.cursoExterno.ativo,
    codigo: d.codigo,
    nome: d.nome,
    horas: d.cargaHoraria,
    periodo: d.periodoRecomendado,
    ano: d.anoReferencia,
    ativa: d.ativa,
    ementa: d.ementa,
    analises: d.equivalenciaItens.length,
    travada: d.equivalenciaItens.some((i) => i.equivalencia.status !== StatusEquivalencia.EM_ANALISE),
  };
}

export async function avaliarExclusaoDaInstituicao(id: string): Promise<AvaliacaoExclusaoInstituicao> {
  const inst = await db.instituicaoExterna.findUnique({
    where: { id },
    select: { ativa: true, cursos: { select: { _count: { select: { disciplinas: true } } } } },
  });
  if (!inst) throw new RecursoNaoEncontrado("Instituição externa");
  const analises = await db.equivalencia.count({
    where: { itens: { some: { disciplinaExterna: { cursoExterno: { instituicaoExternaId: id } } } } },
  });
  return avaliarExclusaoInstituicao({
    analises,
    cursos: inst.cursos.length,
    disciplinas: inst.cursos.reduce((s, c) => s + c._count.disciplinas, 0),
    ativa: inst.ativa,
  });
}
