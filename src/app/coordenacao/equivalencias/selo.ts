import type { StatusEquivalencia } from "@prisma/client";

import type { Status } from "@/components/ds/util";

export const SELO_DA_ANALISE: Record<StatusEquivalencia, Status> = {
  APROVADA: "aprovada",
  EM_ANALISE: "em-analise",
  REJEITADA: "rejeitada",
};

export const formaDoSelo = (s: StatusEquivalencia) => (s === "EM_ANALISE" ? "preenchido" : "linha");
