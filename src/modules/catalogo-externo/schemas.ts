import { z } from "zod";

const textoOpcional = (max: number, mensagem: string) =>
  z
    .string()
    .trim()
    .max(max, mensagem)
    .optional()
    .transform((v) => (v ? v : null));

export const instituicaoExternaSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, "Informe o nome da instituição.")
    .max(255, "O nome não pode passar de 255 caracteres."),
  sigla: z
    .string()
    .trim()
    .max(20, "A sigla não pode passar de 20 caracteres.")
    .optional()
    .transform((v) => (v ? v.toUpperCase() : null)),
  cidade: textoOpcional(120, "A cidade não pode passar de 120 caracteres."),
  estado: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toUpperCase() : null))
    .refine((v) => v === null || /^[A-Z]{2}$/.test(v), "UF inválida."),
  observacoes: textoOpcional(
    2000,
    "As observações não podem passar de 2000 caracteres.",
  ),
});

export type InstituicaoExternaInput = z.infer<typeof instituicaoExternaSchema>;

export const cursoExternoSchema = z.object({
  instituicaoExternaId: z.string().uuid("Instituição inválida."),
  nome: z
    .string()
    .trim()
    .min(2, "Informe o nome do curso.")
    .max(255, "O nome não pode passar de 255 caracteres."),
  grau: textoOpcional(60, "O grau não pode passar de 60 caracteres."),
});

export type CursoExternoInput = z.infer<typeof cursoExternoSchema>;

export const cursoExternoEdicaoSchema = cursoExternoSchema.omit({
  instituicaoExternaId: true,
});

export type CursoExternoEdicaoInput = z.infer<typeof cursoExternoEdicaoSchema>;

const camposDisciplinaExterna = z.object({
  codigo: z
    .string()
    .trim()
    .min(1, "Informe o código da disciplina.")
    .max(30, "O código não pode passar de 30 caracteres.")
    .transform((v) => v.toUpperCase()),
  nome: z
    .string()
    .trim()
    .min(2, "Informe o nome da disciplina.")
    .max(255, "O nome não pode passar de 255 caracteres."),
  cargaHoraria: z.coerce
    .number({ invalid_type_error: "Carga horária inválida." })
    .int("Carga horária deve ser um número inteiro.")
    .min(1, "Carga horária deve ser ao menos 1.")
    .max(10000, "Carga horária muito alta."),
  ementa: z
    .string()
    .trim()
    .max(20000, "A ementa não pode passar de 20000 caracteres.")
    .optional()
    .transform((v) => (v ? v : null)),
  periodoRecomendado: z.coerce
    .number({ invalid_type_error: "Período inválido." })
    .int("Período deve ser um número inteiro.")
    .min(1, "Período deve ser ao menos 1.")
    .max(30, "Período muito alto.")
    .nullable(),
  anoReferencia: z.coerce
    .number({ invalid_type_error: "Ano inválido." })
    .int("Ano deve ser um número inteiro.")
    .min(1950, "Ano de referência muito antigo.")
    .max(2100, "Ano de referência inválido.")
    .nullable(),
});

export const disciplinaExternaSchema = camposDisciplinaExterna.extend({
  cursoExternoId: z.string().uuid("Curso externo inválido."),
});

export type DisciplinaExternaInput = z.infer<typeof disciplinaExternaSchema>;

// A edição não muda o curso externo, porque a disciplina fica no contexto em que foi analisada e
// mudar o curso quebraria os precedentes.
export const disciplinaExternaEdicaoSchema = camposDisciplinaExterna;

export type DisciplinaExternaEdicaoInput = z.infer<
  typeof disciplinaExternaEdicaoSchema
>;
