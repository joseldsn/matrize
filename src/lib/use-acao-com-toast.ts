"use client";

import { useToast } from "@/components/ds/toast";
import type { ResultadoAcao } from "@/components/ds/camadas";
import { MENSAGENS, type CodigoMensagem } from "@/lib/mensagens";
import { useRecarregar } from "@/lib/use-recarregar";

export function useAcaoComToast() {
  const recarregar = useRecarregar();
  const { mostrar } = useToast();
  return async (acao: () => Promise<{ ok?: boolean; erro?: string }>, mensagem: CodigoMensagem): Promise<ResultadoAcao> => {
    const r = await acao();
    if (r.ok) {
      mostrar({ texto: MENSAGENS[mensagem] });
      recarregar();
    }
    return r;
  };
}
