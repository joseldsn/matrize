"use client";

import { useActionState } from "react";

import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoSenha } from "@/components/ds/campo-senha";
import { CampoTexto } from "@/components/ds/campos";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { Aviso } from "@/components/ds/retorno";
import { useEnvioValidado } from "@/lib/use-envio-validado";
import { CAMPOS_CADASTRO, validarCadastro } from "@/modules/registro/schemas";

import { cadastroAction, type CadastroEstado } from "./actions";

const ESTADO_INICIAL: CadastroEstado = {};

export function CadastroForm({ confirmacaoEmail }: { confirmacaoEmail: boolean }) {
  const [estado, enviar, pendente] = useActionState(cadastroAction, ESTADO_INICIAL);
  const { erros, aoEnviar } = useEnvioValidado({ enviar, campos: CAMPOS_CADASTRO, validar: validarCadastro, estado });

  return (
    <form action={enviar} onSubmit={aoEnviar} noValidate className="mz-pilha mz-pub-form">
      <p className="mz-texto-secundario">
        {confirmacaoEmail
          ? "Depois, você confirma o email pelo link que vamos enviar e escolhe o curso e a matriz."
          : "Depois, você escolhe o curso e a matriz e já pode montar a semana."}
      </p>
      <CampoTexto id="nome" name="nome" rotulo="Nome completo" autoComplete="name" required maxLength={120} erro={erros.nome} />
      <CampoTexto
        id="email"
        name="email"
        rotulo="Email institucional"
        tipo="email"
        autoComplete="email"
        required
        maxLength={255}
        ajuda={erros.email ? undefined : "Use o email @ufu.br."}
        erro={erros.email}
      />
      <CampoSenha
        id="senha"
        name="senha"
        rotulo="Senha"
        autoComplete="new-password"
        required
        maxLength={255}
        ajuda={erros.senha ? undefined : "Pelo menos 8 caracteres."}
        erro={erros.senha}
      />
      {estado.erro ? <Aviso tom="perigo" texto={estado.erro} /> : null}
      <div className="mz-pilha mz-pilha--justa">
        <BotaoEnviar larguraTotal carregando={pendente}>
          Criar conta
        </BotaoEnviar>
        <p className="mz-texto-secundario mz-pub-pergunta">
          Já tem conta?{" "}
          <Link href="/login" className="mz-link mz-link--alvo">
            Entrar
          </Link>
        </p>
      </div>
    </form>
  );
}
