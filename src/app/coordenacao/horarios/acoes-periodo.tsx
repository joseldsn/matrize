"use client";

import { useState } from "react";

import { MenuAcoes } from "@/components/ds/menu";

import { DialogosPeriodo, itensDoPeriodo, type AcaoPeriodo, type PeriodoDoCiclo } from "./ciclo-periodo";

export function AcoesPeriodo({ periodo, contexto }: { periodo: PeriodoDoCiclo; contexto?: string }) {
  const [acao, setAcao] = useState<AcaoPeriodo | null>(null);
  const nome = contexto ? `${periodo.nome} (${contexto})` : periodo.nome;
  return (
    <>
      <MenuAcoes titulo={nome} rotulo={`Ações de ${nome}`} itens={itensDoPeriodo(periodo, setAcao, "lista")} />
      <DialogosPeriodo periodo={periodo} acao={acao} aoMudar={setAcao} />
    </>
  );
}
