"use client";

import { SelecaoUrl } from "@/components/ds/filtros-url";

export function FiltroCurso({ opcoes }: { opcoes: Array<{ valor: string; rotulo: string }> }) {
  return <SelecaoUrl rotulo="Curso" parametro="curso" opcoes={opcoes} placeholder="Todos" />;
}
