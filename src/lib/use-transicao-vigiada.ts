"use client";

// O React 19.2 canary que vem com o Next 15.5 às vezes perde o aviso de que a resposta do servidor
// chegou, quando outra atualização entra no meio da transição (digitar, um toast). A tela fica com o
// conteúdo antigo, e nenhum erro aparece. Se a resposta já chegou e a tela não mudou, uma atualização
// qualquer faz o React tentar de novo. Por isso links e router passam por aqui (LinkVigiado e
// useNavegar), e o lint barra o next/link e o useRouter diretos.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useReducer, useRef, useTransition, type TransitionStartFunction } from "react";

import { INTERVALO_MS, navegacaoVigiada, RITMO_INICIAL, voltaDaVigia, type Resposta, type Ritmo } from "./vigia-cutucada";

// A vigia só cutuca depois que a resposta chega, porque antes disso cada cutucada faz o React
// redesenhar a tela nova do zero. A chegada aparece no Resource Timing, já que o Next marca a busca da
// página com ?_rsc=.
const respostas: Resposta[] = [];
if (typeof window !== "undefined" && typeof PerformanceObserver !== "undefined") {
  try {
    new PerformanceObserver((lista) => {
      for (const e of lista.getEntries() as PerformanceResourceTiming[]) {
        if (!e.name.includes("_rsc=")) continue;
        respostas.push([e.startTime, e.responseEnd]);
        if (respostas.length > 20) respostas.shift();
      }
    }).observe({ type: "resource", buffered: true });
  } catch {
  }
}

// O Cutucador, montado uma vez no layout raiz, recebe as cutucadas para que elas não redesenhem a
// tela de quem navega. Onde ele não existe, como no global-error.tsx, que tem o próprio html, quem
// recebe é o componente que vigia.
const cutucadores = new Set<() => void>();

export function Cutucador() {
  const [, cutucar] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    cutucadores.add(cutucar);
    return () => {
      cutucadores.delete(cutucar);
    };
  }, []);
  return null;
}

let pendentes = 0;

function contarNavegacao(delta: 1 | -1) {
  pendentes = Math.max(0, pendentes + delta);
  const navegando = pendentes > 0;
  document.documentElement.toggleAttribute("data-navegando", navegando);
  const principal = document.querySelector("main");
  if (navegando) principal?.setAttribute("aria-busy", "true");
  else principal?.removeAttribute("aria-busy");
}

export function useCutucarEnquanto(
  ativo: boolean,
  { marcar = true, inicio }: { marcar?: boolean; inicio?: { readonly current: number } } = {},
) {
  const [, cutucarAqui] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!ativo) return;
    const ligou = performance.now();
    let ritmo: Ritmo = RITMO_INICIAL;
    let vigiada = 0;
    const id = window.setInterval(() => {
      const navegacao = navegacaoVigiada(inicio?.current ?? 0, ligou);
      if (navegacao.inicio !== vigiada) {
        vigiada = navegacao.inicio;
        ritmo = RITMO_INICIAL;
      }
      const volta = voltaDaVigia(performance.now(), navegacao, respostas, ritmo);
      ritmo = volta.ritmo;
      if (!volta.cutucar) return;
      const [cutucar = cutucarAqui] = cutucadores;
      cutucar();
    }, INTERVALO_MS);
    if (marcar) contarNavegacao(1);
    return () => {
      window.clearInterval(id);
      if (marcar) contarNavegacao(-1);
    };
  }, [ativo, marcar, inicio]);
}

export function useTransicaoVigiada(opcoes?: { marcar?: boolean }): [boolean, TransitionStartFunction] {
  const [pendente, iniciarTransicao] = useTransition();
  const inicio = useRef(0);
  const iniciar = useCallback<TransitionStartFunction>(
    (acao) => {
      inicio.current = performance.now();
      iniciarTransicao(acao);
    },
    [iniciarTransicao],
  );
  useCutucarEnquanto(pendente, { ...opcoes, inicio });
  return [pendente, iniciar];
}

type OpcoesNavegacao = { scroll?: boolean };

export function useNavegar(opcoes?: { marcar?: boolean }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransicaoVigiada(opcoes);
  const acoes = useMemo(
    () => ({
      push: (href: string, o?: OpcoesNavegacao) => iniciar(() => router.push(href, o)),
      replace: (href: string, o?: OpcoesNavegacao) => iniciar(() => router.replace(href, o)),
      refresh: () => iniciar(() => router.refresh()),
      back: () => router.back(),
    }),
    [router, iniciar],
  );
  return { ...acoes, iniciar, pendente };
}
