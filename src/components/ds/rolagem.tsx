"use client";

import { useEffect, useRef } from "react";

const SELETOR_ATIVO = '[aria-current="page"], [aria-current="true"], [aria-pressed="true"], [aria-selected="true"]';

export function levarAVista(caixa: HTMLElement, ativo: HTMLElement, comportamento: ScrollBehavior = "auto") {
  if (caixa.scrollWidth <= caixa.clientWidth) return;
  const deslocamento = ativo.getBoundingClientRect().left - caixa.getBoundingClientRect().left + caixa.scrollLeft;
  const alvo = deslocamento - (caixa.clientWidth - ativo.offsetWidth) / 2;
  caixa.scrollTo({ left: Math.max(alvo, 0), behavior: comportamento });
}

export function RolarAtivoAVista({ chave, seletor = SELETOR_ATIVO }: { chave?: string | number; seletor?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const caixa = ref.current?.parentElement;
    const ativo = caixa?.querySelector<HTMLElement>(seletor);
    if (caixa && ativo) levarAVista(caixa, ativo);
  }, [chave, seletor]);
  return <span ref={ref} hidden />;
}
