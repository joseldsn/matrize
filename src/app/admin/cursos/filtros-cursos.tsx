"use client";

import { useSearchParams } from "next/navigation";

import { CampoSelecao } from "@/components/ds/campos";
import { FiltrosEmFolha, SelecaoUrl } from "@/components/ds/filtros-url";

export function FiltroUniversidade({ opcoes, modo }: { opcoes: Array<{ valor: string; rotulo: string }>; modo: "folha" | "linha" }) {
  const atual = useSearchParams().get("universidade") ?? "";
  if (modo === "linha") return <SelecaoUrl rotulo="Universidade" parametro="universidade" opcoes={opcoes} placeholder="Todas" />;
  return (
    <FiltrosEmFolha parametros={["universidade"]}>
      <CampoSelecao name="universidade" rotulo="Universidade" opcoes={opcoes} placeholder="Todas" valorInicial={atual} />
    </FiltrosEmFolha>
  );
}
