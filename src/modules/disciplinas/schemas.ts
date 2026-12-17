import { z } from "zod";
import { CorDisciplina, TipoDisciplina } from "@prisma/client";

const parteDaCarga = (parte: "teórica" | "prática") =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.coerce
      .number({ invalid_type_error: `Informe a carga ${parte} em horas inteiras.` })
      .int(`Informe a carga ${parte} em horas inteiras.`)
      .min(0, `A carga ${parte} não pode ser negativa.`)
      .max(999, `Carga ${parte} excessivamente alta.`)
      .nullish(),
  );

export const disciplinaSchema = z.object({
  codigo: z
    .string()
    .trim()
    .min(1, "Informe o código.")
    .max(50, "Código muito longo (máx. 50 caracteres).")
    .transform((s) => s.toUpperCase()),
  nome: z
    .string()
    .trim()
    .min(2, "O nome precisa ter ao menos 2 caracteres.")
    .max(255),
  periodoRecomendado: z.coerce
    .number()
    .int("Informe um período inteiro.")
    .min(1, "Período mínimo é 1.")
    .max(20, "Período máximo é 20."),
  cargaHoraria: z.coerce
    .number()
    .int("Informe a carga horária em horas inteiras.")
    .min(1, "Carga horária precisa ser maior que zero.")
    .max(999, "Carga horária excessivamente alta."),
  chTeorica: parteDaCarga("teórica"),
  chPratica: parteDaCarga("prática"),
  tipo: z.nativeEnum(TipoDisciplina),
  cor: z
    .union([z.nativeEnum(CorDisciplina), z.literal("")])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  /**
   * A ementa tem três estados: ausente não mexe no que existe (o campo desabilitado não vai no envio),
   * "" apaga e texto grava.
   */
  ementa: z
    .string()
    .max(20000, "Ementa muito longa (máx. 20000 caracteres).")
    .nullish()
    .transform((v) => {
      if (v === null || v === undefined) return undefined;
      const texto = v.trim();
      return texto ? texto : null;
    }),
});

export type DisciplinaInput = z.infer<typeof disciplinaSchema>;
