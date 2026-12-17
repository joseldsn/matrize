// Toda escrita em matriz, disciplina, pré-requisito, oferta ou horário de um curso passa por
// exigirCoordenacaoDoCurso. O middleware barra pelo caminho, e as listas ainda filtram o curso na
// própria consulta.

import { db } from "@/lib/db";
import { AcessoNegado } from "@/lib/erros";

export async function listarCursosCoordenadosPor(usuarioId: string): Promise<string[]> {
  const vinculos = await db.coordenacaoCurso.findMany({
    where: { usuarioId, ativa: true },
    select: { cursoId: true },
  });
  return vinculos.map((v) => v.cursoId);
}

export function filtroDeCurso(
  visiveis: readonly string[] | "todos",
  cursoId?: string,
): string | { in: string[] } | undefined {
  if (visiveis === "todos") return cursoId || undefined;
  if (!cursoId) return { in: [...visiveis] };
  return visiveis.includes(cursoId) ? cursoId : "__sem_acesso__";
}

export type ExigirCurso = ((cursoId: string) => Promise<void>) | null;

export async function cursoTemCoordenacaoAtiva(cursoId: string): Promise<boolean> {
  const vinculos = await db.coordenacaoCurso.count({
    where: { cursoId, ativa: true, usuario: { ativo: true } },
  });
  return vinculos > 0;
}

/**
 * Lança AcessoNegado quando a conta não tem vínculo ativo de coordenação com o curso. A administração
 * lê matriz e período sem esta checagem, pelas consultas *Admin, porque a página dela já exige
 * ADMIN_GERAL.
 */
export async function exigirCoordenacaoDoCurso(
  usuarioId: string,
  cursoId: string,
): Promise<void> {
  const vinculo = await db.coordenacaoCurso.findFirst({
    where: { usuarioId, cursoId, ativa: true },
  });
  if (!vinculo) {
    throw new AcessoNegado();
  }
}
