"use client";

import { useSearchParams } from "next/navigation";

import { CampoSelecao, CampoTexto } from "@/components/ds/campos";
import { DataUrl, FiltrosEmFolha, SelecaoUrl } from "@/components/ds/filtros-url";

type Opcao = { valor: string; rotulo: string };

export interface OpcoesFiltrosAuditoria {
  tipos: Array<{ grupo: string; opcoes: Opcao[] }>;
  pessoas?: Opcao[];
  cursos?: Opcao[];
}

export function FiltrosAuditoria({ opcoes, modo }: { opcoes: OpcoesFiltrosAuditoria; modo: "folha" | "linha" }) {
  const atual = useSearchParams();
  const grupos = opcoes.tipos.map((g) => ({ rotulo: g.grupo, opcoes: g.opcoes }));
  const parametros = ["tipo", "de", "ate", ...(opcoes.pessoas ? ["pessoa"] : []), ...(opcoes.cursos ? ["curso"] : [])];
  const aplicados = [
    atual.get("tipo"),
    atual.get("de") || atual.get("ate"),
    opcoes.pessoas ? atual.get("pessoa") : null,
    opcoes.cursos ? atual.get("curso") : null,
  ].filter(Boolean).length;

  if (modo === "linha") {
    return (
      <>
        <div className="mz-filtros-campo">
          <SelecaoUrl rotulo="Tipo de ação" parametro="tipo" grupos={grupos} placeholder="Todos" />
        </div>
        <div className="mz-filtros-campo mz-filtros-campo--data">
          <DataUrl rotulo="De" parametro="de" />
        </div>
        <div className="mz-filtros-campo mz-filtros-campo--data">
          <DataUrl rotulo="Até" parametro="ate" />
        </div>
        {opcoes.pessoas ? (
          <div className="mz-filtros-campo">
            <SelecaoUrl rotulo="Pessoa" parametro="pessoa" opcoes={opcoes.pessoas} placeholder="Todas" />
          </div>
        ) : null}
        {opcoes.cursos ? (
          <div className="mz-filtros-campo">
            <SelecaoUrl rotulo="Curso" parametro="curso" opcoes={opcoes.cursos} placeholder="Todos" />
          </div>
        ) : null}
      </>
    );
  }

  return (
    <FiltrosEmFolha parametros={parametros} contagem={aplicados}>
      <CampoSelecao name="tipo" rotulo="Tipo de ação" grupos={grupos} placeholder="Todos" valorInicial={atual.get("tipo") ?? ""} />
      {opcoes.pessoas ? (
        <CampoSelecao name="pessoa" rotulo="Pessoa" opcoes={opcoes.pessoas} placeholder="Todas" valorInicial={atual.get("pessoa") ?? ""} />
      ) : null}
      {opcoes.cursos ? (
        <CampoSelecao name="curso" rotulo="Curso" opcoes={opcoes.cursos} placeholder="Todos" valorInicial={atual.get("curso") ?? ""} />
      ) : null}
      <div className="mz-campos-par">
        <CampoTexto tipo="data" name="de" rotulo="De" valorInicial={atual.get("de") ?? ""} />
        <CampoTexto tipo="data" name="ate" rotulo="Até" valorInicial={atual.get("ate") ?? ""} />
      </div>
    </FiltrosEmFolha>
  );
}
