"use client";

import { useSearchParams } from "next/navigation";

import { CampoSelecao } from "@/components/ds/campos";
import { FiltrosEmFolha, SelecaoUrl } from "@/components/ds/filtros-url";

export function FiltroCurso({ opcoes, modo }: { opcoes: Array<{ valor: string; rotulo: string }>; modo: "folha" | "linha" }) {
  const atual = useSearchParams().get("curso") ?? "";
  if (modo === "linha") return <SelecaoUrl rotulo="Curso" parametro="curso" opcoes={opcoes} placeholder="Todos" />;
  return (
    <FiltrosEmFolha parametros={["curso"]}>
      <CampoSelecao name="curso" rotulo="Curso" opcoes={opcoes} placeholder="Todos" valorInicial={atual} />
    </FiltrosEmFolha>
  );
}
