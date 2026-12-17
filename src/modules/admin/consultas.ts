import { Role, type Prisma } from "@prisma/client";

import { normalizarBusca } from "@/lib/busca";
import { db } from "@/lib/db";
import { RecursoNaoEncontrado } from "@/lib/erros";
import { agruparCoordenacoes, type GrupoCoordenacao, type StatusVinculo } from "@/modules/coordenacoes/agrupar";
import { GRAUS, opcoesComExistentes, TURNOS } from "@/modules/cursos/opcoes";

import type { FatosPassosAdmin } from "./primeiros-passos";
import { pendenciasAdmin, type Pendencia, type TotaisAdmin } from "./resumo";

export type StatusFeminino = "todas" | "ativas" | "inativas";
export type StatusMasculino = "todos" | "ativos" | "inativos";

export function lerStatusFeminino(v: string | undefined): StatusFeminino {
  return v === "ativas" || v === "inativas" ? v : "todas";
}

export function lerStatusMasculino(v: string | undefined): StatusMasculino {
  return v === "ativos" || v === "inativos" ? v : "todos";
}

const casa = (busca: string, ...partes: Array<string | null | undefined>) =>
  !busca || normalizarBusca(partes.filter(Boolean).join(" ")).includes(busca);

const CURSO_SEM_COORDENACAO = { ativo: true, coordenacoes: { none: { ativa: true } } } satisfies Prisma.CursoWhereInput;

export async function carregarResumoAdmin(): Promise<{ totais: TotaisAdmin; pendencias: Pendencia[] }> {
  const [universidades, cursos, vinculos, cursosSemCoordenacao] = await Promise.all([
    db.universidade.groupBy({ by: ["ativa"], _count: { _all: true } }),
    db.curso.groupBy({ by: ["ativo"], _count: { _all: true } }),
    db.coordenacaoCurso.groupBy({ by: ["ativa"], _count: { _all: true } }),
    db.curso.count({ where: CURSO_SEM_COORDENACAO }),
  ]);
  const de = <T extends Record<string, unknown>>(lista: Array<T & { _count: { _all: number } }>, campo: keyof T, valor: boolean) =>
    lista.find((x) => x[campo] === valor)?._count._all ?? 0;
  const totais: TotaisAdmin = {
    universidades: { ativas: de(universidades, "ativa", true), inativas: de(universidades, "ativa", false) },
    cursos: { ativos: de(cursos, "ativo", true), inativos: de(cursos, "ativo", false) },
    coordenacoes: { ativas: de(vinculos, "ativa", true), inativas: de(vinculos, "ativa", false) },
  };
  return {
    totais,
    pendencias: pendenciasAdmin({ cursosSemCoordenacao, vinculosInativos: totais.coordenacoes.inativas }),
  };
}

export async function carregarFatosPassosAdmin(): Promise<FatosPassosAdmin> {
  const [universidades, cursosAtivos, semCoordenacao] = await Promise.all([
    db.universidade.groupBy({ by: ["ativa"], _count: { _all: true } }),
    db.curso.count({ where: { ativo: true } }),
    db.curso.findMany({ where: CURSO_SEM_COORDENACAO, select: { id: true, nome: true }, orderBy: { nome: "asc" } }),
  ]);
  const de = (ativa: boolean) => universidades.find((u) => u.ativa === ativa)?._count._all ?? 0;
  return { universidades: { ativas: de(true), inativas: de(false) }, cursosAtivos, semCoordenacao };
}

export interface UniversidadeLinha {
  id: string;
  sigla: string;
  nome: string;
  cidade: string | null;
  estado: string | null;
  ativa: boolean;
  cursos: number;
}

export async function listarUniversidadesAdmin(f: { busca?: string; status: StatusFeminino }) {
  const todas = await db.universidade.findMany({
    orderBy: { sigla: "asc" },
    include: { _count: { select: { cursos: true } } },
  });
  const busca = normalizarBusca(f.busca ?? "");
  const pelaBusca = todas.filter((u) => casa(busca, u.sigla, u.nome, u.cidade));
  const contagem = {
    todas: pelaBusca.length,
    ativas: pelaBusca.filter((u) => u.ativa).length,
    inativas: pelaBusca.filter((u) => !u.ativa).length,
  };
  const itens: UniversidadeLinha[] = pelaBusca
    .filter((u) => f.status === "todas" || (f.status === "ativas" ? u.ativa : !u.ativa))
    .map((u) => ({ id: u.id, sigla: u.sigla, nome: u.nome, cidade: u.cidade, estado: u.estado, ativa: u.ativa, cursos: u._count.cursos }));
  return { itens, contagem, total: todas.length };
}

export async function carregarUniversidadeAdmin(id: string) {
  const u = await db.universidade.findUnique({
    where: { id },
    include: { cursos: { select: { id: true, nome: true, ativo: true }, orderBy: { nome: "asc" } } },
  });
  if (!u) throw new RecursoNaoEncontrado("Universidade");
  return u;
}

export interface CursoLinha {
  id: string;
  nome: string;
  codigo: string | null;
  grau: string | null;
  turno: string | null;
  campus: string | null;
  ativo: boolean;
  universidade: { id: string; sigla: string };
}

export async function listarCursosAdmin(f: { busca?: string; status: StatusMasculino; universidadeId?: string }) {
  const [todos, universidades] = await Promise.all([
    db.curso.findMany({
      orderBy: [{ nome: "asc" }],
      include: { universidade: { select: { id: true, sigla: true, nome: true } } },
    }),
    db.universidade.findMany({ orderBy: { sigla: "asc" }, select: { id: true, sigla: true, nome: true, ativa: true } }),
  ]);
  const busca = normalizarBusca(f.busca ?? "");
  const pelaBusca = todos
    .filter((c) => !f.universidadeId || c.universidadeId === f.universidadeId)
    .filter((c) => casa(busca, c.nome, c.codigo, c.universidade.sigla, c.universidade.nome));
  const contagem = {
    todos: pelaBusca.length,
    ativos: pelaBusca.filter((c) => c.ativo).length,
    inativos: pelaBusca.filter((c) => !c.ativo).length,
  };
  const itens: CursoLinha[] = pelaBusca
    .filter((c) => f.status === "todos" || (f.status === "ativos" ? c.ativo : !c.ativo))
    .map((c) => ({
      id: c.id,
      nome: c.nome,
      codigo: c.codigo,
      grau: c.grau,
      turno: c.turno,
      campus: c.campus,
      ativo: c.ativo,
      universidade: { id: c.universidade.id, sigla: c.universidade.sigla },
    }));
  return { itens, contagem, universidades, total: todos.length };
}

export async function opcoesDoFormularioCurso(universidadeAtualId?: string) {
  const [universidades, valores] = await Promise.all([
    db.universidade.findMany({
      where: { OR: [{ ativa: true }, ...(universidadeAtualId ? [{ id: universidadeAtualId }] : [])] },
      orderBy: { nome: "asc" },
      select: { id: true, nome: true, sigla: true, ativa: true },
    }),
    db.curso.findMany({ select: { grau: true, turno: true } }),
  ]);
  return {
    universidades,
    graus: opcoesComExistentes(GRAUS, valores.map((v) => v.grau)),
    turnos: opcoesComExistentes(TURNOS, valores.map((v) => v.turno)),
  };
}

export async function carregarCursoAdmin(id: string) {
  const c = await db.curso.findUnique({
    where: { id },
    include: {
      universidade: { select: { id: true, nome: true, sigla: true, ativa: true } },
      _count: { select: { matrizes: true, periodosLetivos: true, coordenacoes: true } },
    },
  });
  if (!c) throw new RecursoNaoEncontrado("Curso");
  return c;
}

export async function carregarCoordenacoesAdmin(f: { busca?: string; status: StatusVinculo; cursoId?: string }) {
  const [cursos, vinculos] = await Promise.all([
    db.curso.findMany({ select: { id: true, nome: true, ativo: true, universidade: { select: { sigla: true } } } }),
    db.coordenacaoCurso.findMany({
      select: { id: true, cursoId: true, ativa: true, criadoEm: true, usuario: { select: { nome: true, email: true } } },
    }),
  ]);
  const { grupos, contagem } = agruparCoordenacoes(
    cursos.map((c) => ({ id: c.id, nome: c.nome, universidade: c.universidade.sigla, ativo: c.ativo })),
    vinculos.map((v) => ({ id: v.id, cursoId: v.cursoId, pessoa: v.usuario.nome, email: v.usuario.email, ativa: v.ativa, criadoEm: v.criadoEm })),
    { status: f.status, busca: f.busca, cursoId: f.cursoId },
  );
  const opcoesCurso = cursos
    .map((c) => ({ valor: c.id, rotulo: `${c.nome} · ${c.universidade.sigla}` }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR"));
  return { grupos, contagem, opcoesCurso, haCursoAtivo: cursos.some((c) => c.ativo) };
}

export type { GrupoCoordenacao, StatusVinculo };

export async function opcoesDoVinculo() {
  const [cursos, contas] = await Promise.all([
    db.curso.findMany({
      where: { ativo: true },
      select: { id: true, nome: true, universidade: { select: { sigla: true } } },
    }),
    db.usuario.findMany({
      where: { role: Role.COORDENACAO, ativo: true },
      orderBy: { nome: "asc" },
      select: { id: true, nome: true, email: true, coordenacoes: { select: { cursoId: true } } },
    }),
  ]);
  return {
    cursos: cursos
      .map((c) => ({ valor: c.id, rotulo: `${c.nome} · ${c.universidade.sigla}` }))
      .sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR")),
    contas: contas.map((u) => ({ id: u.id, nome: u.nome, email: u.email, cursoIds: u.coordenacoes.map((k) => k.cursoId) })),
  };
}

export async function opcoesDaImportacaoSie(cursoId?: string) {
  const [universidades, curso] = await Promise.all([
    db.universidade.findMany({ where: { ativa: true }, orderBy: { nome: "asc" }, select: { id: true, sigla: true, nome: true } }),
    cursoId ? db.curso.findUnique({ where: { id: cursoId }, select: { universidadeId: true } }) : null,
  ]);
  return { universidades, universidadeInicial: curso?.universidadeId ?? null };
}
