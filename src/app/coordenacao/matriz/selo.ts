// Fica fora de ciclo-matriz.tsx porque uma página de servidor não consegue ler objetos exportados
// de um módulo "use client".
import type { StatusMatriz } from "@prisma/client";

import type { Status } from "@/components/ds/util";

export const SELO_DA_MATRIZ: Record<StatusMatriz, Status> = {
  RASCUNHO: "rascunho",
  PUBLICADA: "publicada",
  ARQUIVADA: "arquivada",
};
