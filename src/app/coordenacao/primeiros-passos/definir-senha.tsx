"use client";

import { useActionState } from "react";

import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoSenha } from "@/components/ds/campo-senha";
import { Aviso } from "@/components/ds/retorno";
import { useToast } from "@/components/ds/toast";
import { MENSAGENS } from "@/lib/mensagens";
import { useEnvioValidado } from "@/lib/use-envio-validado";
import { useRecarregar } from "@/lib/use-recarregar";
import { CAMPOS_TROCAR_SENHA, validarTrocaSenha } from "@/modules/recuperar-senha/schemas";

import { definirSenhaAction, type DefinirSenhaEstado } from "./actions";

const ESTADO_INICIAL: DefinirSenhaEstado = {};

export function DefinirSenha({ email }: { email: string }) {
  const recarregar = useRecarregar();
  const { mostrar } = useToast();
  const [estado, enviar, pendente] = useActionState(async (anterior: DefinirSenhaEstado, dados: FormData) => {
    const r = await definirSenhaAction(anterior, dados);
    if (r.ok) {
      mostrar({ texto: MENSAGENS["senha.definida"] });
      recarregar();
    }
    return r;
  }, ESTADO_INICIAL);
  const { erros, aoEnviar } = useEnvioValidado({ enviar, campos: CAMPOS_TROCAR_SENHA, validar: validarTrocaSenha, estado });

  return (
    <form action={enviar} onSubmit={aoEnviar} noValidate className="mz-pilha">
      <input type="email" name="conta" autoComplete="username" defaultValue={email} readOnly hidden />
      <CampoSenha
        id="senhaAtual"
        name="senhaAtual"
        rotulo="Senha atual"
        autoComplete="current-password"
        required
        maxLength={255}
        erro={erros.senhaAtual}
      />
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
      {estado.erro ? <Aviso tom="perigo" texto={estado.erro} /> : null}
      <div>
        <BotaoEnviar carregando={pendente}>Salvar senha</BotaoEnviar>
      </div>
    </form>
  );
}
