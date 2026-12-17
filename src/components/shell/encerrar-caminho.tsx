"use client";

import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { useToast } from "@/components/ds/toast";
import { MENSAGENS, type CodigoMensagem } from "@/lib/mensagens";
import { useRecarregar } from "@/lib/use-recarregar";
import { useNavegar } from "@/lib/use-transicao-vigiada";

export function EncerrarCaminho({
  fecho,
  variante = "primario",
  encerrar,
  inicio,
  voltar,
}: {
  fecho: "concluir" | "pular";
  variante?: "primario" | "secundario";
  encerrar: () => Promise<CodigoMensagem>;
  inicio: string;
  voltar: boolean;
}) {
  const recarregar = useRecarregar();
  const { push } = useNavegar();
  const { mostrar } = useToast();
  return (
    <form
      action={async () => {
        mostrar({ texto: MENSAGENS[await encerrar()] });
        if (voltar) push(inicio);
        else recarregar();
      }}
    >
      {fecho === "concluir" ? (
        <BotaoEnviar variante={variante}>Concluir</BotaoEnviar>
      ) : (
        <BotaoEnviar variante="terciario">Pular primeiros passos</BotaoEnviar>
      )}
    </form>
  );
}
