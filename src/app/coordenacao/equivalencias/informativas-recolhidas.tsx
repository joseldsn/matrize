"use client";

import { useId, useState } from "react";

import { Icone } from "@/components/ds/base";

export interface LinhaInformativa {
  chave: string;
  texto: string;
  motivo: string;
}

export function InformativasRecolhidas({
  rotulo,
  contexto,
  abertaDeInicio = false,
  linhas,
}: {
  rotulo: string;
  contexto: string;
  abertaDeInicio?: boolean;
  linhas: LinhaInformativa[];
}) {
  const [aberta, setAberta] = useState(abertaDeInicio);
  const id = useId();
  return (
    <div className="mz-eqg-recolhida">
      <button
        type="button"
        className="mz-eqg-recolhida-botao"
        aria-expanded={aberta}
        aria-controls={id}
        onClick={() => setAberta((a) => !a)}
      >
        <Icone nome={aberta ? "chevron-down" : "chevron-right"} tamanho={16} />
        <span>{rotulo}</span>
        <span className="mz-vh"> de {contexto}</span>
      </button>
      <ul id={id} className="mz-eqg-informativas" hidden={!aberta}>
        {linhas.map((l) => (
          <li key={l.chave} className="mz-eqg-informativa">
            <span className="mz-eqg-informativa-texto">{l.texto}</span>
            <span className="mz-linha-meta">{l.motivo}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
