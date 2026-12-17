"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useOptimistic, useRef } from "react";

import { buscaCom, destinoPendente, guardarDestino, segurarDestinos, valoresDaBusca, type FiltrosUrl } from "./filtro-url";
import { useNavegar } from "./use-transicao-vigiada";

export type { FiltrosUrl };

export function useEnderecoDosFiltros(pendente: boolean) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (pendente) return segurarDestinos();
  }, [pendente]);

  return useCallback(
    (troca: Partial<FiltrosUrl>, padrao?: FiltrosUrl) => {
      const busca = buscaCom(destinoPendente(pathname) ?? searchParams.toString(), troca, padrao);
      guardarDestino(pathname, busca);
      return busca ? `${pathname}?${busca}` : pathname;
    },
    [pathname, searchParams],
  );
}

/**
 * Mantém os filtros na query string. Uma chave com null ou igual ao padrão sai da URL, e a troca usa
 * `replace` para não empilhar histórico a cada tecla. `padrao` fica num ref porque costuma vir como
 * objeto literal, e espelhá-lo em estado entraria em loop. Até a tela nova chegar, `useOptimistic`
 * mantém a escolha à vista.
 */
export function useFiltroUrl<T extends FiltrosUrl>(padrao: T): [T, (patch: Partial<T>) => void, boolean] {
  const { replace, iniciar, pendente } = useNavegar();
  const searchParams = useSearchParams();
  const enderecoCom = useEnderecoDosFiltros(pendente);

  const padraoRef = useRef(padrao);
  padraoRef.current = padrao;

  const confirmados = useMemo(() => valoresDaBusca(searchParams, padraoRef.current), [searchParams]);
  const [valores, mostrar] = useOptimistic(confirmados, (atuais: T, patch: Partial<T>) => ({ ...atuais, ...patch }));

  const setValores = useCallback(
    (patch: Partial<T>) => {
      if (Object.keys(patch).length === 0) return;
      const url = enderecoCom(patch, padraoRef.current);
      iniciar(() => {
        mostrar(patch);
        replace(url, { scroll: false });
      });
    },
    [enderecoCom, iniciar, mostrar, replace],
  );

  return [valores, setValores, pendente];
}
