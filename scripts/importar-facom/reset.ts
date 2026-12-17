/**
 * Desfaz só o que o dataset declara: as matrizes (curso e ano) das grades e as equivalências com
 * chaveImportacao do dataset. Cursos e a UFU nunca são apagados. Se houver histórico, oferta,
 * planejamento ou fila ligados, o reset recusa e lista as contagens, e --forcar apaga também esses
 * vínculos.
 */

import { PrismaClient } from "@prisma/client";
import { NOME_DATASET, type DatasetFacom } from "./carregar";

export interface RelatorioReset {
  matrizesRemovidas: { grade: string; matrizId: string; disciplinas: number }[];
  equivalenciasRemovidas: number;
  vinculosForcados: { historicos: number; planejamentoOfertas: number; filas: number; ofertas: number; equivalenciasManuais: number };
  avisos: string[];
}

export async function resetarDataset(
  prisma: PrismaClient,
  ds: DatasetFacom,
  opcoes: { forcar: boolean; grades: string[] },
): Promise<RelatorioReset> {
  const relatorio: RelatorioReset = {
    matrizesRemovidas: [],
    equivalenciasRemovidas: 0,
    vinculosForcados: { historicos: 0, planejamentoOfertas: 0, filas: 0, ofertas: 0, equivalenciasManuais: 0 },
    avisos: [],
  };

  const gradesAlvo =
    opcoes.grades.length > 0 ? ds.grades.filter((g) => opcoes.grades.includes(g.slug)) : ds.grades;

  const universidade = await prisma.universidade.findUnique({ where: { sigla: "UFU" }, select: { id: true } });
  if (!universidade) {
    relatorio.avisos.push("Universidade UFU não existe no banco: nada a resetar.");
    return relatorio;
  }
  const cursos = await prisma.curso.findMany({
    where: { universidadeId: universidade.id, nome: { in: ds.cursos.map((c) => c.nome) } },
    select: { id: true, nome: true },
  });
  const cursoIdPorSlug = new Map<string, string>();
  for (const c of ds.cursos) {
    const achado = cursos.find((x) => x.nome === c.nome);
    if (achado) cursoIdPorSlug.set(c.slug, achado.id);
  }

  const matrizesAlvo: { grade: string; matrizId: string }[] = [];
  for (const grade of gradesAlvo) {
    const cursoId = cursoIdPorSlug.get(grade.curso);
    if (!cursoId) continue;
    const matriz = await prisma.matrizCurricular.findUnique({
      where: { cursoId_anoInicio: { cursoId, anoInicio: grade.anoInicio } },
      select: { id: true, importacaoLoteId: true },
    });
    if (!matriz) continue;
    if (matriz.importacaoLoteId === null) {
      relatorio.avisos.push(
        `${grade.slug}: matriz em (curso, ${grade.anoInicio}) NÃO pertence ao dataset (sem lote): preservada.`,
      );
      continue;
    }
    matrizesAlvo.push({ grade: grade.slug, matrizId: matriz.id });
  }

  if (matrizesAlvo.length === 0 && opcoes.grades.length === 0) {
    relatorio.avisos.push("Nenhuma matriz do dataset encontrada no banco.");
  }
  const matrizIds = matrizesAlvo.map((m) => m.matrizId);

  const filtroDisciplina = { matrizCurricularId: { in: matrizIds } };
  const foraDoDataset = {
    OR: [{ chaveImportacao: null }, { NOT: { chaveImportacao: { startsWith: `${NOME_DATASET}:` } } }],
    itens: { some: { disciplina: filtroDisciplina } },
  };
  const [historicos, ofertas, planejamentoOfertas, filas, equivalenciasManuais] = await Promise.all([
    prisma.historicoAlunoDisciplina.count({ where: { disciplina: filtroDisciplina } }),
    prisma.ofertaDisciplina.count({ where: { disciplina: filtroDisciplina } }),
    prisma.planejamentoAlunoOferta.count({ where: { oferta: { disciplina: filtroDisciplina } } }),
    prisma.filaEspera.count({ where: { oferta: { disciplina: filtroDisciplina } } }),
    prisma.equivalencia.count({ where: foraDoDataset }),
  ]);

  const temVinculos = historicos + ofertas + planejamentoOfertas + filas + equivalenciasManuais > 0;
  if (temVinculos && !opcoes.forcar) {
    throw new Error(
      `Reset abortado: há dados apontando para disciplinas do escopo: ` +
        `${historicos} registro(s) de histórico, ${ofertas} oferta(s), ` +
        `${planejamentoOfertas} vínculo(s) de planejamento, ` +
        `${filas} entrada(s) na fila de espera, ` +
        `${equivalenciasManuais} equivalência(s) de fora do dataset (manuais ou de outra importação). ` +
        `Rode com --forcar para remover também esses vínculos (irreversível).`,
    );
  }

  await prisma.$transaction(
    async (tx) => {
      if (temVinculos && opcoes.forcar) {
        const r1 = await tx.planejamentoAlunoOferta.deleteMany({
          where: { oferta: { disciplina: filtroDisciplina } },
        });
        const rFila = await tx.filaEspera.deleteMany({
          where: { oferta: { disciplina: filtroDisciplina } },
        });
        const r2 = await tx.historicoAlunoDisciplina.deleteMany({
          where: { disciplina: filtroDisciplina },
        });
        const r3 = await tx.ofertaDisciplina.deleteMany({ where: { disciplina: filtroDisciplina } });
        const r4 = await tx.equivalencia.deleteMany({ where: foraDoDataset });
        relatorio.vinculosForcados = {
          planejamentoOfertas: r1.count,
          filas: rFila.count,
          historicos: r2.count,
          ofertas: r3.count,
          equivalenciasManuais: r4.count,
        };
      }

      const eq = await tx.equivalencia.deleteMany({
        where: { chaveImportacao: { startsWith: `${NOME_DATASET}:` } },
      });
      relatorio.equivalenciasRemovidas = eq.count;

      for (const alvo of matrizesAlvo) {
        const disciplinas = await tx.disciplina.count({
          where: { matrizCurricularId: alvo.matrizId },
        });
        await tx.matrizCurricular.delete({ where: { id: alvo.matrizId } });
        relatorio.matrizesRemovidas.push({ ...alvo, disciplinas });
      }
    },
    { timeout: 60_000, maxWait: 10_000 },
  );

  return relatorio;
}
