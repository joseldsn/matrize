// Fica fora de components/ para que a lib não dependa de componentes de interface.
import type { DiaSemana, Modalidade } from "@prisma/client";

export const DIA_SEMANA_ROTULOS: Record<DiaSemana, string> = {
  SEGUNDA: "Segunda",
  TERCA: "Terça",
  QUARTA: "Quarta",
  QUINTA: "Quinta",
  SEXTA: "Sexta",
  SABADO: "Sábado",
};

export const DIA_SEMANA_CURTO: Record<DiaSemana, string> = {
  SEGUNDA: "Seg",
  TERCA: "Ter",
  QUARTA: "Qua",
  QUINTA: "Qui",
  SEXTA: "Sex",
  SABADO: "Sáb",
};

export const MODALIDADE_ROTULOS: Record<Modalidade, string> = {
  PRESENCIAL: "Presencial",
  REMOTA: "Remota",
  HIBRIDA: "Híbrida",
};
