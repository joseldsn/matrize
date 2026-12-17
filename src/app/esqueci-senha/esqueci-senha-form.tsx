"use client";

import { useActionState, useEffect, useRef } from "react";

import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoTexto } from "@/components/ds/campos";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { Aviso } from "@/components/ds/retorno";
import { useContagem } from "@/components/shell/publico-cliente";
import { useEnvioValidado } from "@/lib/use-envio-validado";
import { INTERVALO_LINK_SEGUNDOS } from "@/lib/auth/intervalo-links";
import { errosPorCampo } from "@/lib/formularios";
import { solicitarResetSchema } from "@/modules/recuperar-senha/schemas";

import { esqueciSenhaAction, type EsqueciSenhaEstado } from "./actions";

const CAMPOS = ["email"] as const;

function validar(v: Record<"email", string>) {
  const r = solicitarResetSchema.safeParse(v);
  return r.success ? {} : errosPorCampo<"email">(r.error);
}

export function EsqueciSenhaForm({ emailInicial, enviadoPara }: { emailInicial?: string; enviadoPara?: string }) {
  const [estado, enviar, pendente] = useActionState<EsqueciSenhaEstado, FormData>(
    esqueciSenhaAction,
    enviadoPara ? { enviadoPara } : {},
  );
  const { erros, aoEnviar } = useEnvioValidado({ enviar, campos: CAMPOS, validar, estado });
  const { restantes, iniciar } = useContagem(enviadoPara ? INTERVALO_LINK_SEGUNDOS : 0);
  const estadoInicial = useRef(estado);

  useEffect(() => {
    if (estado !== estadoInicial.current && estado.enviadoPara) iniciar(INTERVALO_LINK_SEGUNDOS);
  }, [estado, iniciar]);

  const aguardando = restantes > 0;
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
        valorInicial={emailInicial ?? enviadoPara}
        erro={erros.email}
      />
      {estado.enviadoPara ? (
        <Aviso tom="info">
          Se <strong className="mz-forte">{estado.enviadoPara}</strong> tem conta, enviamos um link que vale por 1 hora.
        </Aviso>
      ) : null}
      {estado.erro ? <Aviso tom="perigo" texto={estado.erro} /> : null}
      <div className="mz-pilha mz-pilha--justa">
        <BotaoEnviar larguraTotal carregando={pendente} desabilitado={aguardando}>
          Enviar link
        </BotaoEnviar>
        {aguardando ? <p className="mz-legenda">Você pode pedir outro link em {restantes} s.</p> : null}
        <Link href="/login" className="mz-link mz-link--alvo">
          Voltar para o login
        </Link>
      </div>
    </form>
  );
}
