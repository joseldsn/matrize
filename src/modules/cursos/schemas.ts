import { z } from "zod";

export const cursoSchema = z.object({
  universidadeId: z.string().uuid("Selecione uma universidade."),
  nome: z
    .string()
    .trim()
    .min(2, "O nome precisa ter ao menos 2 caracteres.")
    .max(255, "O nome não pode passar de 255 caracteres."),
  codigo: z
    .string()
    .trim()
    .max(50)
    .optional()
    .transform((v) => (v === "" ? undefined : v)),
  grau: z
    .string()
    .trim()
    .max(50)
    .optional()
    .transform((v) => (v === "" ? undefined : v)),
  turno: z
    .string()
    .trim()
    .max(50)
    .optional()
    .transform((v) => (v === "" ? undefined : v)),
  campus: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v === "" ? undefined : v)),
});

export type CursoInput = z.infer<typeof cursoSchema>;
