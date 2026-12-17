"use client";

// O campo responde na hora, e o filtro recebe o texto numa transição que o React interrompe a cada
// nova tecla. Assim, digitar não redesenha a matriz inteira antes de mostrar a letra.
import { useState, useTransition, type ComponentProps } from "react";

import { Busca } from "./campos";

type PropsBusca = Omit<ComponentProps<typeof Busca>, "name" | "valorInicial" | "valor" | "aoMudar">;

export function BuscaAdiada({ valor, aoMudar, ...props }: PropsBusca & { valor: string; aoMudar: (valor: string) => void }) {
  const [texto, setTexto] = useState(valor);
  const [pendente, iniciar] = useTransition();
  // Quando o valor muda por fora ("Limpar busca" ou a outra busca da tela), o campo acompanha. Isso só
  // acontece depois da própria transição, para o campo não voltar a um texto antigo enquanto a pessoa
  // digita.
  if (!pendente && valor !== texto) setTexto(valor);
  return (
    <Busca
      {...props}
      valor={texto}
      aoMudar={(v) => {
        setTexto(v);
        iniciar(() => aoMudar(v));
      }}
    />
  );
}
