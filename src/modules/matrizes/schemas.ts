import { z } from "zod";

const ANO_MIN = 1990;
const ANO_MAX = new Date().getFullYear() + 10;

const horasDoPpc = z.preprocess(
  (v) => (v === "" || v === undefined ? null : v),
  z.coerce
    .number({ invalid_type_error: "Informe as horas em número." })
    .int("Use horas inteiras.")
    .min(0, "As horas não podem ser negativas.")
    .max(20000, "Confira as horas: passam de 20.000.")
    .nullable(),
);

export const matrizSchema = z.object({
  cursoId: z.string().uuid("Selecione um curso."),
  nome: z
    .string()
    .trim()
    .min(2, "O nome precisa ter ao menos 2 caracteres.")
    .max(255, "O nome não pode passar de 255 caracteres."),
  anoInicio: z.coerce
    .number({ invalid_type_error: "Informe o ano de início." })
    .int("Informe um ano válido.")
    .min(ANO_MIN, `Ano não pode ser anterior a ${ANO_MIN}.`)
    .max(ANO_MAX, `Ano não pode ser maior que ${ANO_MAX}.`),
  qtdePeriodos: z.coerce
    .number({ invalid_type_error: "Informe a quantidade de períodos." })
    .int("Períodos deve ser inteiro.")
    .min(1, "A grade precisa ter ao menos 1 período.")
    .max(20, "A grade não pode ter mais que 20 períodos."),
  chExigida: horasDoPpc,
  chOptativas: horasDoPpc,
  chComplementares: horasDoPpc,
});

export type MatrizInput = z.infer<typeof matrizSchema>;

export const matrizEdicaoSchema = matrizSchema.omit({ cursoId: true });
export type MatrizEdicaoInput = z.infer<typeof matrizEdicaoSchema>;

export const matrizDuplicacaoSchema = z.object({
  novoNome: z
    .string()
    .trim()
    .min(2, "O nome precisa ter ao menos 2 caracteres.")
    .max(255, "O nome não pode passar de 255 caracteres."),
  novoAnoInicio: z.coerce
    .number({ invalid_type_error: "Informe o ano de início." })
    .int("Informe um ano válido.")
    .min(ANO_MIN, `Ano não pode ser anterior a ${ANO_MIN}.`)
    .max(ANO_MAX, `Ano não pode ser maior que ${ANO_MAX}.`),
});
export type MatrizDuplicacaoInput = z.infer<typeof matrizDuplicacaoSchema>;
