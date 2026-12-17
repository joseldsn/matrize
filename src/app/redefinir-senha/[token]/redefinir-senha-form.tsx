"use client";

import { useActionState, useTransition, type MouseEvent } from "react";

import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoSenha } from "@/components/ds/campo-senha";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { Aviso } from "@/components/ds/retorno";
import { useEnvioValidado } from "@/lib/use-envio-validado";
import { CAMPOS_NOVA_SENHA, validarNovaSenha } from "@/modules/recuperar-senha/schemas";
import type { MotivoLinkInvalido } from "@/modules/recuperar-senha/service";

import { pedirNovoLinkRedefinicaoAction, redefinirSenhaAction, type RedefinirSenhaEstado } from "./actions";

const ESTADO_INICIAL: RedefinirSenhaEstado = {};

const MENSAGENS_TOKEN: Record<MotivoLinkInvalido, string> = {
  token_expirado: "Este link venceu enquanto você preenchia. Peça um novo para salvar a senha.",
  token_usado: "Este link já foi usado ou substituído por um mais novo.",
  token_invalido: "Este link não vale mais.",
};

export function RedefinirSenhaForm({ token, email }: { token: string; email: string }) {
  const [estado, enviar, pendente] = useActionState(redefinirSenhaAction, ESTADO_INICIAL);
  const { erros, aoEnviar } = useEnvioValidado({ enviar, campos: CAMPOS_NOVA_SENHA, validar: validarNovaSenha, estado });
  const [pedindo, iniciarPedido] = useTransition();

  function pedirNovoLink(e: MouseEvent<HTMLButtonElement>) {
    const form = e.currentTarget.form;
    if (!form) return;
    const dados = new FormData(form);
    iniciarPedido(() => pedirNovoLinkRedefinicaoAction(dados));
  }

  return (
    <form action={enviar} onSubmit={aoEnviar} noValidate className="mz-pilha mz-pub-form">
      <input type="hidden" name="token" value={token} />
      <input type="email" name="conta" autoComplete="username" defaultValue={email} readOnly hidden />
      <CampoSenha
        id="senha"
        name="senha"
        rotulo="Nova senha"
        autoComplete="new-password"
        required
        maxLength={255}
        ajuda={erros.senha ? undefined : "Pelo menos 8 caracteres."}
        erro={erros.senha}
      />
      <CampoSenha
        id="confirmarSenha"
        name="confirmarSenha"
        rotulo="Confirmar nova senha"
        autoComplete="new-password"
        required
        maxLength={255}
        erro={erros.confirmarSenha}
      />
      {estado.motivoToken ? (
        <Aviso
          tom="perigo"
          texto={MENSAGENS_TOKEN[estado.motivoToken]}
          acao={
            <button type="button" className="mz-link-botao" onClick={pedirNovoLink} disabled={pedindo}>
              Pedir novo link
            </button>
          }
        />
      ) : null}
      {estado.erro ? <Aviso tom="perigo" texto={estado.erro} /> : null}
      <div className="mz-pilha mz-pilha--justa">
        <BotaoEnviar larguraTotal carregando={pendente}>
          Salvar nova senha
        </BotaoEnviar>
        <Link href="/login" className="mz-link mz-link--alvo">
          Voltar para o login
        </Link>
      </div>
    </form>
  );
}
