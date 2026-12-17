import { z } from "zod";

const ANO_MIN = 2000;
const ANO_MAX = new Date().getFullYear() + 5;

export const periodoSchema = z.object({
  cursoId: z.string().uuid("Selecione um curso."),
  nome: z
    .string()
    .trim()
    .min(1, "Informe o nome da oferta.")
    .max(120, "Nome muito longo."),
  ano: z.coerce
    .number()
    .int("Informe um ano válido.")
    .min(ANO_MIN, `Ano não pode ser anterior a ${ANO_MIN}.`)
    .max(ANO_MAX, `Ano não pode ser maior que ${ANO_MAX}.`),
  semestre: z.coerce.number().int().refine((s) => s === 1 || s === 2, {
    message: "Semestre precisa ser 1 ou 2.",
  }),
});

export type PeriodoInput = z.infer<typeof periodoSchema>;

export const periodoEdicaoSchema = periodoSchema.omit({ cursoId: true });
export type PeriodoEdicaoInput = z.infer<typeof periodoEdicaoSchema>;

export const periodoDuplicacaoSchema = z.object({
  novoNome: z
    .string()
    .trim()
    .min(1, "Informe o nome da nova oferta.")
    .max(120, "Nome muito longo."),
  novoAno: z.coerce
    .number()
    .int()
    .min(ANO_MIN)
    .max(ANO_MAX, `Ano não pode ser maior que ${ANO_MAX}.`),
  novoSemestre: z.coerce.number().int().refine((s) => s === 1 || s === 2, {
    message: "Semestre precisa ser 1 ou 2.",
  }),
});
export type PeriodoDuplicacaoInput = z.infer<typeof periodoDuplicacaoSchema>;
