import { Role, StatusMatriz } from "@prisma/client";

import { exigirRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { resolverMatrizDoAluno } from "@/modules/aluno/consultas";
import { agruparDoCurriculo, equivalenciaDoAluno } from "@/modules/aluno/equivalencias";
import {
  listarCursosComEquivalencias,
  listarCursosEquivalentesDisponiveis,
  listarEquivalenciasDoCurriculo,
  listarEquivalenciasParaAluno,
  obterEquivalenciaParaAluno,
} from "@/modules/equivalencias/service";

import { TelaEquivalencias, type OpcaoFiltro } from "./tela-equivalencias";

export const dynamic = "force-dynamic";
export const metadata = { title: "Equivalências" };

type Busca = { escopo?: string; curso?: string; matriz?: string; q?: string; equiv?: string; equivalencia?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuidOuNada = (v?: string) => (v && UUID.test(v) ? v : undefined);

export default async function EquivalenciasAlunoPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const sessao = await exigirRole(Role.ALUNO);
  const sp = await searchParams;
  const escopo = sp.escopo === "todos" ? "todos" : "meu";
  const busca = sp.q?.trim() || undefined;
  const equiv = uuidOuNada(sp.equiv);
  const cursoOrigem = escopo === "todos" ? uuidOuNada(sp.curso) : undefined;
  const matrizOrigem = cursoOrigem ? uuidOuNada(sp.matriz) : undefined;
  const abertaId = uuidOuNada(sp.equivalencia);

  const resolucao = await resolverMatrizDoAluno(sessao.user.id);
  const semCurso = resolucao.tipo === "sem-curso";
  const matriz = resolucao.tipo === "ok" ? resolucao.matriz : null;

  const filtroOrigem =
    escopo === "meu"
      ? matriz
        ? { matrizCurricularId: matriz.id }
        : resolucao.tipo === "sem-matriz"
          ? { cursoId: resolucao.curso.id }
          : null
      : { cursoId: cursoOrigem, matrizCurricularId: matrizOrigem };

  const comDoCurriculo = Boolean(filtroOrigem && !equiv && (escopo === "meu" || cursoOrigem || busca));
  const [linhas, doCurriculo, cursosOrigem, cursosEquivalentes, inicial] = await Promise.all([
    filtroOrigem ? listarEquivalenciasParaAluno({ ...filtroOrigem, cursoEquivalenteId: equiv, busca }) : Promise.resolve([]),
    filtroOrigem && comDoCurriculo ? listarEquivalenciasDoCurriculo({ ...filtroOrigem, busca }) : Promise.resolve([]),
    listarCursosComEquivalencias(),
    listarCursosEquivalentesDisponiveis(),
    abertaId ? obterEquivalenciaParaAluno(abertaId) : Promise.resolve(null),
  ]);
  const matrizes = await db.matrizCurricular.findMany({
    where: {
      cursoId: { in: cursosOrigem.map((c) => c.id) },
      ativa: true,
      status: { in: [StatusMatriz.PUBLICADA, StatusMatriz.ARQUIVADA] },
    },
    select: { id: true, nome: true, cursoId: true },
    orderBy: { anoInicio: "desc" },
  });
  const matrizesPorCurso: Record<string, OpcaoFiltro[]> = {};
  for (const m of matrizes) (matrizesPorCurso[m.cursoId] ??= []).push({ valor: m.id, rotulo: m.nome });
  const opcaoCurso = (c: { id: string; nome: string; universidade: { sigla: string } }) => ({
    valor: c.id,
    rotulo: `${c.nome} · ${c.universidade.sigla}`,
  });

  return (
    <TelaEquivalencias
      escopo={escopo}
      semCurso={semCurso}
      matrizNome={matriz?.nome ?? null}
      linhas={linhas.map(equivalenciaDoAluno)}
      outras={agruparDoCurriculo(doCurriculo)}
      filtros={{ q: busca ?? "", equiv: equiv ?? "", curso: cursoOrigem ?? "", matriz: matrizOrigem ?? "" }}
      cursosOrigem={cursosOrigem.map(opcaoCurso)}
      matrizesPorCurso={matrizesPorCurso}
      cursosEquivalentes={cursosEquivalentes.map(opcaoCurso)}
      inicial={inicial ? { linha: equivalenciaDoAluno(inicial.linha), ementas: inicial.ementas } : null}
    />
  );
}
