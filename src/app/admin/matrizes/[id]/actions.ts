"use server";

import { Role } from "@prisma/client";

import { exigirRole } from "@/lib/auth/session";
import { ementaDaDisciplinaAdmin } from "@/modules/matrizes/consultas";

export async function ementaDaDisciplinaAdminAction(disciplinaId: string): Promise<string | null> {
  await exigirRole(Role.ADMIN_GERAL);
  return ementaDaDisciplinaAdmin(disciplinaId);
}
