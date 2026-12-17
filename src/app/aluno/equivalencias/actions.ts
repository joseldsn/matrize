"use server";

import { Role } from "@prisma/client";

import { exigirRole } from "@/lib/auth/session";
import { equivalenciaDoAluno, type EquivalenciaDoAluno } from "@/modules/aluno/equivalencias";
import { obterEquivalenciaParaAluno } from "@/modules/equivalencias/service";

export interface DetalheEquivalencia {
  linha: EquivalenciaDoAluno;
  ementas: Record<string, string | null>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function detalheEquivalenciaAction(id: string): Promise<DetalheEquivalencia | null> {
  await exigirRole(Role.ALUNO);
  if (!UUID.test(id)) return null;
  const r = await obterEquivalenciaParaAluno(id);
  return r ? { linha: equivalenciaDoAluno(r.linha), ementas: r.ementas } : null;
}
