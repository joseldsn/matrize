import { z } from "zod";

const disciplinaIdsSchema = z
  .array(z.string().uuid("Disciplina inválida."))
  .min(1, "Adicione ao menos uma disciplina.")
  .max(20, "No máximo 20 disciplinas por lado.");

const camposComuns = z.object({
  observacoes: z
    .string()
    .trim()
    .max(2000, "As observações não podem passar de 2000 caracteres.")
    .optional()
    .transform((v) => (v ? v : null)),
});

const camposEquivalencia = camposComuns.extend({
  origemDisciplinaIds: disciplinaIdsSchema,
  equivalenteDisciplinaIds: disciplinaIdsSchema,
});

const semDisciplinaNosDoisLados = (d: {
  origemDisciplinaIds: string[];
  equivalenteDisciplinaIds: string[];
}) =>
  new Set([...d.origemDisciplinaIds, ...d.equivalenteDisciplinaIds]).size ===
  d.origemDisciplinaIds.length + d.equivalenteDisciplinaIds.length;

const OPTS_DOIS_LADOS = {
  message: "Uma mesma disciplina não pode estar nos dois lados da equivalência.",
  path: ["equivalenteDisciplinaIds"],
};

export const equivalenciaSchema = camposEquivalencia
  .extend({
    // O status inicial pode ser escolhido no cadastro. REJEITADA não nasce no formulário, porque um
    // precedente negativo passa pelo fluxo de decisão, que exige parecer.
    statusInicial: z.enum(["EM_ANALISE", "APROVADA"], {
      errorMap: () => ({ message: "Selecione o status inicial da análise." }),
    }),
  })
  .refine(semDisciplinaNosDoisLados, OPTS_DOIS_LADOS);

export type EquivalenciaInput = z.infer<typeof equivalenciaSchema>;

export const equivalenciaEdicaoSchema = camposEquivalencia.refine(
  semDisciplinaNosDoisLados,
  OPTS_DOIS_LADOS,
);
export type EquivalenciaEdicaoInput = z.infer<typeof equivalenciaEdicaoSchema>;

const camposEquivalenciaExterna = camposComuns.extend({
  origemDisciplinaIds: disciplinaIdsSchema,
  disciplinaExternaIds: disciplinaIdsSchema,
});

export const equivalenciaExternaSchema = camposEquivalenciaExterna.extend({
  statusInicial: z.enum(["EM_ANALISE", "APROVADA"], {
    errorMap: () => ({ message: "Selecione o status inicial da análise." }),
  }),
});

export type EquivalenciaExternaInput = z.infer<typeof equivalenciaExternaSchema>;

export const equivalenciaExternaEdicaoSchema = camposEquivalenciaExterna;

export type EquivalenciaExternaEdicaoInput = z.infer<
  typeof equivalenciaExternaEdicaoSchema
>;

export const decisaoEquivalenciaSchema = z
  .object({
    intencao: z.enum(["aprovar", "rejeitar"], {
      errorMap: () => ({ message: "Ação de decisão inválida." }),
    }),
    parecer: z
      .string()
      .trim()
      .max(4000, "O parecer não pode passar de 4000 caracteres.")
      .optional()
      .transform((v) => (v ? v : null)),
  })
  .refine((d) => d.intencao !== "rejeitar" || d.parecer !== null, {
    message: "Obrigatório para rejeitar. Escreva o parecer.",
    path: ["parecer"],
  });

