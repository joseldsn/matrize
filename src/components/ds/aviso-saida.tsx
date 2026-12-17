"use client";

import { useEffect, useRef, useState } from "react";

import { useNavegar } from "@/lib/use-transicao-vigiada";

import { DialogoDescartar, useDepoisDeFechar } from "./camadas";

export function AvisoSaida({ sujo }: { sujo: boolean }) {
  const { push } = useNavegar();
  const [destino, setDestino] = useState<string | null>(null);
  const liberado = useRef(false);
  const depois = useDepoisDeFechar(destino !== null);

  useEffect(() => {
    if (!sujo) return;
    liberado.current = false;
    const antesDeSair = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const aoClicar = (e: MouseEvent) => {
      if (liberado.current || e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setDestino(`${url.pathname}${url.search}${url.hash}`);
    };
    window.addEventListener("beforeunload", antesDeSair);
    document.addEventListener("click", aoClicar, true);
    return () => {
      window.removeEventListener("beforeunload", antesDeSair);
      document.removeEventListener("click", aoClicar, true);
    };
  }, [sujo]);

  return (
    <DialogoDescartar
      aberta={destino !== null}
      aoContinuar={() => setDestino(null)}
      aoDescartar={() => {
        const d = destino;
        liberado.current = true;
        if (d) depois(() => push(d));
        setDestino(null);
      }}
    />
  );
}
