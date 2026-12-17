"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Contagem dos 60 s entre pedidos de link. A regra vale no servidor, e a contagem só mostra por que o
 * botão está desligado. Ela começa na montagem, porque o servidor não sabe a hora do navegador.
 */
export function useContagem(inicial: number) {
  const [restantes, setRestantes] = useState(inicial);
  const [fim, setFim] = useState<number | null>(null);

  useEffect(() => {
    if (inicial > 0) setFim(Date.now() + inicial * 1000);
  }, [inicial]);

  useEffect(() => {
    if (fim === null) return;
    const atualizar = () => {
      const r = Math.max(0, Math.ceil((fim - Date.now()) / 1000));
      setRestantes(r);
      if (r === 0) window.clearInterval(id);
    };
    const id = window.setInterval(atualizar, 500);
    atualizar();
    return () => window.clearInterval(id);
  }, [fim]);

  const iniciar = useCallback((segundos: number) => {
    setRestantes(segundos);
    setFim(Date.now() + segundos * 1000);
  }, []);

  return { restantes, iniciar };
}
