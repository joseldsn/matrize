"use client";

import { useSearchParams } from "next/navigation";

import { CaixaMarcacao, CampoSelecao, type OpcaoSelecao } from "@/components/ds/campos";
import { FiltrosEmFolha, SelecaoUrl } from "@/components/ds/filtros-url";
import { useFiltroUrl, type FiltrosUrl } from "@/lib/use-filtro-url";

export function FiltrosEquivalencias({
  parametro,
  rotulo,
  opcoes,
  todos,
  modo,
}: {
  parametro: "curso" | "instituicao";
  rotulo: string;
  opcoes: OpcaoSelecao[];
  todos: string;
  modo: "folha" | "linha";
}) {
  const busca = useSearchParams();
  const [filtros, setFiltros] = useFiltroUrl<FiltrosUrl>({ inativas: "" });
  const comSelecao = opcoes.length > 1;
  const inativas = filtros.inativas === "1";

  if (modo === "linha") {
    return (
      <>
        {comSelecao ? (
          <div className="mz-filtros-campo">
            <SelecaoUrl rotulo={rotulo} parametro={parametro} opcoes={opcoes} placeholder={todos} />
          </div>
        ) : null}
        <CaixaMarcacao rotulo="Inativas" marcada={inativas} aoMudar={(m) => setFiltros({ inativas: m ? "1" : null })} />
      </>
    );
  }
  return (
    <FiltrosEmFolha parametros={comSelecao ? [parametro, "inativas"] : ["inativas"]}>
      {comSelecao ? (
        <CampoSelecao name={parametro} rotulo={rotulo} opcoes={opcoes} placeholder={todos} valorInicial={busca.get(parametro) ?? ""} />
      ) : null}
      <CaixaMarcacao name="inativas" value="1" rotulo="Mostrar inativas" marcadaInicial={inativas} />
    </FiltrosEmFolha>
  );
}
