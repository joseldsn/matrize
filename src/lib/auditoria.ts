// Chame `auditar()` depois de mudar uma entidade sensível; uma falha no registro não derruba a
// operação. A `acao` segue o formato "<entidade>.<verbo>", como "matriz.publicar". Senhas, tokens e
// hashes nunca entram nos valores, e `sanitizar()` ainda apaga os CAMPOS_PROIBIDOS.

import type { Prisma } from "@prisma/client";

import { db } from "@/lib/db";

export interface ParamsAuditoria {
  usuarioId: string;
  acao: string;
  entidade: string;
  entidadeId: string;
  cursoId?: string | null;
  antes?: unknown;
  depois?: unknown;
}

const CAMPOS_PROIBIDOS = new Set([
  "senha",
  "senhaHash",
  "token",
  "password",
  "passwordHash",
  "secret",
]);

function sanitizar(obj: unknown): Prisma.JsonValue | null {
  if (obj === null || obj === undefined) return null;
  if (typeof obj === "string" || typeof obj === "number" || typeof obj === "boolean") {
    return obj;
  }
  if (obj instanceof Date) return obj.toISOString();
  if (Array.isArray(obj)) {
    return obj.map((x) => sanitizar(x) as Prisma.JsonValue) as Prisma.JsonArray;
  }
  if (typeof obj === "object") {
    const out: Record<string, Prisma.JsonValue> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (CAMPOS_PROIBIDOS.has(k)) continue;
      const valor = sanitizar(v);
      if (valor !== null && valor !== undefined) {
        out[k] = valor;
      } else if (valor === null) {
        out[k] = null;
      }
    }
    return out as Prisma.JsonObject;
  }
  return null;
}

export async function auditar(p: ParamsAuditoria): Promise<void> {
  try {
    const usuario = await db.usuario.findUnique({
      where: { id: p.usuarioId },
      select: { role: true },
    });
    if (!usuario) return;

    await db.auditoriaLog.create({
      data: {
        usuarioId: p.usuarioId,
        role: usuario.role,
        acao: p.acao,
        entidade: p.entidade,
        entidadeId: p.entidadeId,
        cursoId: p.cursoId ?? null,
        valorAnterior: sanitizar(p.antes) ?? undefined,
        valorNovo: sanitizar(p.depois) ?? undefined,
      },
    });
  } catch (e) {
    console.error("[auditoria] falha ao registrar log:", e);
  }
}
