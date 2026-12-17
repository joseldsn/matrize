import { z } from "zod";
import { DiaSemana } from "@prisma/client";

const ANO_MIN = 2000;
const ANO_MAX = new Date().getFullYear() + 5;

const horaRegex = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

/** Igual ao horarioSchema de ofertas, mas aceita lista vazia, porque TCC e estágio vêm sem horário no relatório. */
export const horarioImportSchema = z
  .object({
    diaSemana: z.nativeEnum(DiaSemana),
    horaInicio: z.string().regex(horaRegex, "Hora no formato HH:MM."),
    horaFim: z.string().regex(horaRegex, "Hora no formato HH:MM."),
    sala: textoOpcional(60),
  })
  .refine((h) => h.horaInicio < h.horaFim, {
    message: "Hora de fim precisa ser depois de hora de início.",
    path: ["horaFim"],
  });

export const itemOfertaImportSchema = z.object({
  disciplinaId: z.string().uuid("Disciplina inválida."),
  turma: z
    .string()
    .trim()
    .min(1, "Informe o código da turma.")
    .max(20, "Código da turma muito longo.")
    .transform((s) => s.toUpperCase()),
  professor: z
    .string()
    .trim()
    .max(255)
    .nullish()
    .transform((v) => (v ? v : null)),
  sala: z
    .string()
    .trim()
    .max(60)
    .nullish()
    .transform((v) => (v ? v : null)),
  vagas: z.number().int().min(0).max(9999).nullish().transform((v) => v ?? null),
  vagasOcupadas: z.number().int().min(0).max(9999).nullish().transform((v) => v ?? null),
  escopo: textoOpcional(255),
  horarios: z.array(horarioImportSchema).max(20, "Horários demais numa turma."),
});

export const aplicarOfertasSchema = z.object({
  cursoId: z.string().uuid("Selecione um curso."),
  ano: z.coerce
    .number()
    .int("Informe um ano válido.")
    .min(ANO_MIN, `Ano não pode ser anterior a ${ANO_MIN}.`)
    .max(ANO_MAX, `Ano não pode ser maior que ${ANO_MAX}.`),
  semestre: z.coerce.number().int().refine((s) => s === 1 || s === 2, {
    message: "Semestre precisa ser 1 ou 2.",
  }),
  nome: z
    .string()
    .trim()
    .min(1, "Informe o nome da oferta.")
    .max(120, "Nome muito longo."),
  modo: z.enum(["criar", "complementar"]),
  atualizarExistentes: z.boolean(),
  campus: z
    .string()
    .trim()
    .max(120)
    .nullish()
    .transform((v) => (v ? v : null)),
  dataRelatorio: z
    .string()
    .trim()
    .max(20)
    .nullish()
    .transform((v) => (v ? v : null)),
  nomeArquivo: z
    .string()
    .trim()
    .max(255)
    .nullish()
    .transform((v) => (v ? v : null)),
  itens: z.array(itemOfertaImportSchema).max(300, "Turmas demais num único PDF."),
});

export const envioDeOfertasSchema = aplicarOfertasSchema.refine(
  (d) => d.itens.length > 0 || (d.modo === "complementar" && d.atualizarExistentes),
  { message: "Nenhuma turma selecionada para importar.", path: ["itens"] },
);

export type AplicarOfertasInput = z.infer<typeof aplicarOfertasSchema>;
