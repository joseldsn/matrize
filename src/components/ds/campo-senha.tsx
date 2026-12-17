"use client";

import { useState } from "react";

import { CampoTexto, type CampoTextoProps } from "./campos";

export function CampoSenha({
  visivel: visivelControlado,
  aoAlternarVisivel,
  ...props
}: Omit<CampoTextoProps, "tipo" | "botao"> & { visivel?: boolean; aoAlternarVisivel?: (visivel: boolean) => void }) {
  const [visivelLocal, setVisivelLocal] = useState(false);
  const visivel = visivelControlado ?? visivelLocal;
  return (
    <CampoTexto
      {...props}
      tipo={visivel ? "texto" : "senha"}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      botao={
        <button
          type="button"
          className="mz-campo-botao"
          aria-pressed={visivel}
          onClick={() => (aoAlternarVisivel ? aoAlternarVisivel(!visivel) : setVisivelLocal(!visivel))}
        >
          {visivel ? "Ocultar" : "Mostrar"}
        </button>
      }
    />
  );
}
