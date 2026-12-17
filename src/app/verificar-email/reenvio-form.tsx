"use client";

import { useActionState, useEffect } from "react";

import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoTexto } from "@/components/ds/campos";
import { Aviso } from "@/components/ds/retorno";
import { useContagem } from "@/components/shell/publico-cliente";
import { useEnvioValidado } from "@/lib/use-envio-validado";
import { INTERVALO_LINK_SEGUNDOS } from "@/lib/auth/intervalo-links";
import { errosPorCampo } from "@/lib/formularios";
import { reenvioVerificacaoSchema } from "@/modules/registro/schemas";

import { reenviarVerificacaoAction, type ReenvioEstado } from "./actions";

const ESTADO_INICIAL: ReenvioEstado = {};
const CAMPOS = ["email"] as const;

function validar(v: Record<"email", string>) {
  const r = reenvioVerificacaoSchema.safeParse(v);
  return r.success ? {} : errosPorCampo<"email">(r.error);
}

/** O reenvio responde sempre a mesma coisa, exista ou não a conta. */
export function ReenvioForm({ email }: { email?: string }) {
  const [estado, enviar, pendente] = useActionState(reenviarVerificacaoAction, ESTADO_INICIAL);
  const { erros, aoEnviar } = useEnvioValidado({ enviar, campos: CAMPOS, validar, estado });
  const { restantes, iniciar } = useContagem(email ? INTERVALO_LINK_SEGUNDOS : 0);

  useEffect(() => {
    if (estado.ok) iniciar(INTERVALO_LINK_SEGUNDOS);
  }, [estado, iniciar]);

  const aguardando = restantes > 0;
  const retorno = estado.ok ? (
    <Aviso tom="info" texto="Se este email tem conta pendente de verificação, enviamos um novo link." />
  ) : estado.erro ? (
    <Aviso tom="perigo" texto={estado.erro} />
  ) : null;

  if (email) {
    return (
      <form action={enviar} onSubmit={aoEnviar} noValidate className="mz-secao">
        <input type="hidden" name="email" value={email} />
        <p className="mz-texto">Não chegou? Confira o spam ou peça outro.</p>
        {retorno}
        <div className="mz-pilha mz-pilha--justa">
          <div className="mz-fila mz-pub-reenvio">
            <BotaoEnviar variante="secundario" carregando={pendente} desabilitado={aguardando}>
              Reenviar link
            </BotaoEnviar>
            {aguardando ? <span className="mz-legenda">em {restantes} s</span> : null}
          </div>
          <p className="mz-legenda">Pedir outro link invalida o anterior.</p>
        </div>
      </form>
    );
  }

  return (
    <form action={enviar} onSubmit={aoEnviar} noValidate className="mz-pilha mz-pub-form">
      <CampoTexto
        id="email"
        name="email"
        rotulo="Email institucional"
        tipo="email"
        autoComplete="email"
        required
        maxLength={255}
        erro={erros.email}
      />
      {retorno}
      <div className="mz-pilha mz-pilha--justa">
        <BotaoEnviar larguraTotal carregando={pendente} desabilitado={aguardando}>
          Enviar link
        </BotaoEnviar>
        {aguardando ? <p className="mz-legenda">Você pode pedir outro link em {restantes} s.</p> : null}
        <p className="mz-legenda">Pedir outro link invalida o anterior.</p>
      </div>
    </form>
  );
}
