import { z } from "zod";

export const ESTADOS_BR = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
  "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
  "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export const universidadeSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, "O nome precisa ter ao menos 2 caracteres.")
    .max(255, "O nome não pode passar de 255 caracteres."),
  sigla: z
    .string()
    .trim()
    .min(2, "A sigla precisa ter ao menos 2 caracteres.")
    .max(20, "A sigla não pode passar de 20 caracteres.")
    .transform((s) => s.toUpperCase()),
  cidade: z
    .string()
    .trim()
    .max(120, "Cidade muito longa.")
    .optional()
    .transform((v) => (v === "" ? undefined : v)),
  estado: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.enum(ESTADOS_BR, { message: "UF inválida." }))
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export type UniversidadeInput = z.infer<typeof universidadeSchema>;
