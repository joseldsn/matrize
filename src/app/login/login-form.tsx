"use client";

import { useActionState, useTransition, type MouseEvent } from "react";

import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoSenha } from "@/components/ds/campo-senha";
import { CampoTexto } from "@/components/ds/campos";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { Aviso } from "@/components/ds/retorno";
import { useEnvioValidado } from "@/lib/use-envio-validado";
import { CAMPOS_ENTRAR, validarEntrada } from "@/lib/auth/entrar";
import { reenviarLinkDoLoginAction } from "@/app/verificar-email/actions";

import { loginAction, type LoginEstado } from "./actions";

const ESTADO_INICIAL: LoginEstado = {};

export function LoginForm({
  redirecionar,
  emailInicial,
  senhaInicial,
  aviso,
  tomAviso = "sucesso",
  confirmacaoEmail,
}: {
  redirecionar?: string;
  emailInicial?: string;
  senhaInicial?: string;
  aviso?: string;
  tomAviso?: "sucesso" | "info";
  confirmacaoEmail: boolean;
}) {
  const [estado, enviar, pendente] = useActionState(loginAction, ESTADO_INICIAL);
  const { erros, aoEnviar } = useEnvioValidado({ enviar, campos: CAMPOS_ENTRAR, validar: validarEntrada, estado });
  const [reenviando, iniciarReenvio] = useTransition();

  function reenviarLink(e: MouseEvent<HTMLButtonElement>) {
    const form = e.currentTarget.form;
    if (!form) return;
    const dados = new FormData(form);
    iniciarReenvio(() => reenviarLinkDoLoginAction(dados));
  }

  return (
    <form action={enviar} onSubmit={aoEnviar} noValidate className="mz-pilha mz-pub-form">
      {redirecionar ? <input type="hidden" name="redirecionar" value={redirecionar} /> : null}
      {aviso && !estado.recusado && !estado.erro ? <Aviso tom={tomAviso} texto={aviso} /> : null}
      <CampoTexto
        id="email"
        name="email"
        rotulo="Email institucional"
        tipo="email"
        autoComplete="email"
        required
        maxLength={255}
        valorInicial={emailInicial}
        erro={erros.email}
      />
      <CampoSenha
        id="senha"
        name="senha"
        rotulo="Senha"
        autoComplete="current-password"
        required
        maxLength={255}
        valorInicial={senhaInicial}
        erro={erros.senha}
      />
      {estado.erro ? <Aviso tom="perigo" texto={estado.erro} /> : null}
      {estado.recusado ? (
        confirmacaoEmail ? (
          <Aviso
            tom="perigo"
            texto="Email ou senha inválidos. Se acabou de criar a conta, confirme o email."
            acao={
              <button type="button" className="mz-link-botao" onClick={reenviarLink} disabled={reenviando}>
                Reenviar link
              </button>
            }
          />
        ) : (
          <Aviso tom="perigo" texto="Email ou senha inválidos." />
        )
      ) : null}
      <div className="mz-pilha mz-pilha--justa">
        <BotaoEnviar larguraTotal carregando={pendente}>
          Entrar
        </BotaoEnviar>
        <div className="mz-pub-links">
          <Link href="/esqueci-senha" className="mz-link mz-link--alvo">
            Esqueci minha senha
          </Link>
          <p className="mz-texto-secundario mz-pub-pergunta">
            Não tem conta?{" "}
            <Link href="/cadastro" className="mz-link mz-link--alvo">
              Criar conta de aluno
            </Link>
          </p>
        </div>
      </div>
    </form>
  );
}
