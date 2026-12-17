import { z } from "zod";
import { StatusHistorico } from "@prisma/client";

export const historicoSchema = z.object({
  status: z.nativeEnum(StatusHistorico),
  nota: z
    .union([
      z.literal(""),
      z.coerce.number().min(0, "Nota não pode ser negativa.").max(100, "Nota máxima 100."),
    ])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  frequencia: z
    .union([
      z.literal(""),
      z.coerce.number().int().min(0, "Frequência mínima 0.").max(100, "Frequência máxima 100."),
    ])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  periodoCursado: z
    .string()
    .trim()
    .max(20, "Período muito longo.")
    .optional()
    .transform((v) => (v ? v : null)),
});

export type HistoricoInput = z.infer<typeof historicoSchema>;
