import { z } from "zod";
import { StatusHistorico } from "@prisma/client";

export const linhasImportacaoSchema = z
  .array(
    z.object({
      disciplinaId: z.string().uuid(),
      status: z.nativeEnum(StatusHistorico),
      nota: z.number().min(0).max(100).nullable(),
      frequencia: z.number().int().min(0).max(100).nullable(),
      periodoCursado: z.string().trim().max(20).nullable(),
    }),
  )
  .max(500, "Importação grande demais.");

export type LinhaAplicarImportacao = z.infer<typeof linhasImportacaoSchema>[number];
