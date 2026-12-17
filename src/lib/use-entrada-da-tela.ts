"use client";

/**
 * Faz a tela nova entrar com fade só depois de uma troca de caminho feita no navegador: nunca no
 * carregamento da página nem em filtro e busca, que mudam só a consulta. O movimento reduzido é
 * conferido aqui porque o globals.css não alcança as Web Animations.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

const DURACAO_MS = 150; // --movimento-controle
const CURVA = "cubic-bezier(0.2, 0, 0, 1)"; // --curva-saida
/** Troca que não terminou neste prazo (servidor fora do ar, erro) deixa de animar o que vier. */
const PRAZO_MS = 10_000;

export function useEntradaDaTela(principal: RefObject<HTMLElement | null>, caminho: string) {
  const inicioDaTroca = useRef(0);
  const primeiro = useRef(true);

  // Precisa rodar no mesmo commit em que a tela nova ou o esqueleto entra, antes do aviso do observador.
  useLayoutEffect(() => {
    if (primeiro.current) {
      primeiro.current = false;
      return;
    }
    inicioDaTroca.current = performance.now();
  }, [caminho]);

  useEffect(() => {
    const main = principal.current;
    if (!main || typeof MutationObserver === "undefined") return;
    const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)");
    const observador = new MutationObserver((registros) => {
      if (!inicioDaTroca.current) return;
      if (performance.now() - inicioDaTroca.current > PRAZO_MS) {
        inicioDaTroca.current = 0;
        return;
      }
      let esqueleto = false;
      let entrou = false;
      for (const registro of registros) {
        for (const no of registro.addedNodes) {
          if (!(no instanceof HTMLElement) || no.matches("header, script, style, template")) continue;
          entrou = true;
          if (no.matches(".mz-esq-barra") || no.querySelector(".mz-esq-barra")) esqueleto = true;
          if (!reduzido.matches && typeof no.animate === "function") {
            no.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DURACAO_MS, easing: CURVA });
          }
        }
      }
      // Quando a tela de verdade chega, a troca acaba, e o que mudar depois no <main> não anima.
      if (entrou && !esqueleto) inicioDaTroca.current = 0;
    });
    observador.observe(main, { childList: true });
    return () => observador.disconnect();
  }, [principal]);
}
