"use client";

import { useState } from "react";

import { MenuAcoes } from "@/components/ds/menu";

import { DialogosCiclo, itensDoCiclo, type AcaoCiclo, type MatrizDoCiclo } from "./ciclo-matriz";

export function AcoesMatriz({ matriz }: { matriz: MatrizDoCiclo }) {
  const [acao, setAcao] = useState<AcaoCiclo | null>(null);
  return (
    <>
      <MenuAcoes titulo={matriz.nome} rotulo={`Ações de ${matriz.nome}`} itens={itensDoCiclo(matriz, setAcao, "lista")} />
      <DialogosCiclo matriz={matriz} acao={acao} aoMudar={setAcao} />
    </>
  );
}
