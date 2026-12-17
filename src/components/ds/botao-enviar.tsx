"use client";

import { useFormStatus } from "react-dom";

import { Botao, type BotaoProps } from "./botao";

export function BotaoEnviar({ carregando, desabilitado, ...props }: Omit<BotaoProps, "tipo">) {
  const { pending } = useFormStatus();
  return <Botao {...props} tipo="submit" carregando={carregando || pending} desabilitado={desabilitado || pending} />;
}
