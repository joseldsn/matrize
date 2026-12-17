// A coordenação vê o que a coordenação e a administração fizeram nos cursos dela, mas nunca o que os
// alunos fazem. Por isso o filtro usa o perfil de quem fez, e não a ação.
import type { Prisma } from "@prisma/client";

export type EscopoAuditoria =
  | { tipo: "tudo" }
  | { tipo: "cursos"; cursoIds: string[] }
  | { tipo: "objetos"; objetos: Array<{ entidade: string; ids: string[] }> };

export function whereDoEscopo(escopo: EscopoAuditoria): Prisma.AuditoriaLogWhereInput {
  if (escopo.tipo === "cursos") return { cursoId: { in: escopo.cursoIds }, role: { not: "ALUNO" } };
  if (escopo.tipo === "objetos") {
    return { OR: escopo.objetos.filter((o) => o.ids.length).map((o) => ({ entidade: o.entidade, entidadeId: { in: o.ids } })) };
  }
  return {};
}

export function escopoVazio(escopo: EscopoAuditoria): boolean {
  if (escopo.tipo === "cursos") return escopo.cursoIds.length === 0;
  if (escopo.tipo === "objetos") return !escopo.objetos.some((o) => o.ids.length);
  return false;
}
