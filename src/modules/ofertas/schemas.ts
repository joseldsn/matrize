import { z } from "zod";
import { DiaSemana, Modalidade } from "@prisma/client";

const horaRegex = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

export const horarioSchema = z
  .object({
    diaSemana: z.nativeEnum(DiaSemana, { errorMap: () => ({ message: "Escolha o dia." }) }),
    horaInicio: z.string().min(1, "Informe o início.").regex(horaRegex, "Hora no formato HH:MM."),
    horaFim: z.string().min(1, "Informe o fim.").regex(horaRegex, "Hora no formato HH:MM."),
  })
  .refine((h) => h.horaInicio < h.horaFim, {
    message: "Hora de fim precisa ser depois de hora de início.",
    path: ["horaFim"],
  });

export const ofertaSchema = z.object({
  disciplinaId: z.string().uuid("Selecione a disciplina."),
  turma: z
    .string()
    .trim()
    .min(1, "Informe o código da turma.")
    .max(20, "Código da turma muito longo.")
    .transform((s) => s.toUpperCase()),
  professor: z.string().trim().max(255, "Use até 255 caracteres.").optional().transform((v) => (v ? v : null)),
  sala: z.string().trim().max(60, "Use até 60 caracteres.").optional().transform((v) => (v ? v : null)),
  campus: z.string().trim().max(120, "Use até 120 caracteres.").optional().transform((v) => (v ? v : null)),
  modalidade: z.nativeEnum(Modalidade, { errorMap: () => ({ message: "Escolha a modalidade." }) }).optional(),
  observacoes: z.string().trim().max(1000, "Use até 1.000 caracteres.").optional().transform((v) => (v ? v : null)),
  horarios: z.array(horarioSchema).min(1, "Adicione ao menos um horário."),
});

export type OfertaInput = z.infer<typeof ofertaSchema>;
