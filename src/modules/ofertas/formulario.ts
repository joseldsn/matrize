import type { ZodError } from "zod";

import { ofertaSchema } from "./schemas";

export type CampoOferta = "disciplinaId" | "turma" | "horarios" | "professor" | "sala" | "campus" | "modalidade" | "observacoes";
export type CampoHorario = "diaSemana" | "horaInicio" | "horaFim";

export interface ErrosOferta {
  campos: Partial<Record<CampoOferta, string>>;
  horarios: Record<number, Partial<Record<CampoHorario, string>>>;
}

export interface LinhaHorarioForm {
  diaSemana: string;
  horaInicio: string;
  horaFim: string;
}

export interface ValoresOferta {
  disciplinaId: string;
  turma: string;
  professor: string;
  sala: string;
  campus: string;
  modalidade: string;
  observacoes: string;
  horarios: LinhaHorarioForm[];
}

export function errosDaOferta(erro: ZodError): ErrosOferta {
  const r: ErrosOferta = { campos: {}, horarios: {} };
  for (const p of erro.errors) {
    const [campo, indice, sub] = p.path;
    if (campo === "horarios" && typeof indice === "number") {
      const linha = (r.horarios[indice] ??= {});
      const c = (typeof sub === "string" ? sub : "horaFim") as CampoHorario;
      linha[c] ??= p.message;
    } else if (typeof campo === "string") {
      r.campos[campo as CampoOferta] ??= p.message;
    }
  }
  return r;
}

export function temErrosOferta(e: ErrosOferta): boolean {
  return Object.values(e.campos).some(Boolean) || Object.keys(e.horarios).length > 0;
}

export function validarOferta(v: ValoresOferta) {
  return ofertaSchema.safeParse({
    ...v,
    modalidade: v.modalidade || undefined,
  });
}

export function valoresDoFormularioOferta(dados: FormData): ValoresOferta {
  const texto = (k: string) => {
    const v = dados.get(k);
    return typeof v === "string" ? v : "";
  };
  let horarios: LinhaHorarioForm[] = [];
  try {
    const bruto: unknown = JSON.parse(texto("horarios") || "[]");
    if (Array.isArray(bruto)) {
      horarios = bruto.map((h) => ({
        diaSemana: String((h as LinhaHorarioForm)?.diaSemana ?? ""),
        horaInicio: String((h as LinhaHorarioForm)?.horaInicio ?? ""),
        horaFim: String((h as LinhaHorarioForm)?.horaFim ?? ""),
      }));
    }
  } catch {
    horarios = [];
  }
  return {
    disciplinaId: texto("disciplinaId"),
    turma: texto("turma"),
    professor: texto("professor"),
    sala: texto("sala"),
    campus: texto("campus"),
    modalidade: texto("modalidade"),
    observacoes: texto("observacoes"),
    horarios,
  };
}
