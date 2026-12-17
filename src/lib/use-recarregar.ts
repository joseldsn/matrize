"use client";

// Faz o router.refresh() com a vigia, para ações que ficam na mesma tela. Não conta como navegação,
// então a tela não esmaece.
import { useNavegar } from "./use-transicao-vigiada";

export function useRecarregar(): () => void {
  return useNavegar({ marcar: false }).refresh;
}
