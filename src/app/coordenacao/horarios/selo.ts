// Fica fora de ciclo-periodo.tsx porque uma página de servidor não consegue ler objetos exportados
// de um módulo "use client".
import type { StatusPeriodo } from "@prisma/client";

import type { Status } from "@/components/ds/util";

export const SELO_DO_PERIODO: Record<StatusPeriodo, Status> = {
  RASCUNHO: "rascunho",
  PUBLICADO: "publicada",
  ARQUIVADO: "arquivada",
};
