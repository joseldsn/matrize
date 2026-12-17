import type { Role } from "@prisma/client";
import type { Metadata } from "next";

import { auth } from "@/auth";
import { loginDevAction } from "@/app/login/actions";
import { LoginForm } from "@/app/login/login-form";
import { logoutAction } from "@/app/logout/actions";
import { Botao, BotaoLink } from "@/components/ds/botao";
import { LinkPular } from "@/components/ds/navegacao";
import { NAVEGACAO } from "@/components/shell/destinos";
import { FaixaInstitucional } from "@/components/shell/faixa-institucional";
import { ApresentacaoPublica, CabecalhoPublico, TITULO_APRESENTACAO } from "@/components/shell/publico";
import { verificacaoEmailAtiva } from "@/modules/registro/service";

export const metadata: Metadata = { title: { absolute: "Matrizes curriculares e horários da UFU | MATRIZE" } };

const ehDev = process.env.NODE_ENV !== "production";

const PERFIS_DEV: Array<[Role, string]> = [
  ["ALUNO", "Aluno"],
  ["COORDENACAO", "Coordenação"],
  ["ADMIN_GERAL", "Administração"],
];

function EntrarDev() {
  return (
    <div className="mz-secao mz-pub-dev">
      <p className="mz-legenda">Só em desenvolvimento: entrar com as contas do seed.</p>
      <div className="mz-fila">
        {PERFIS_DEV.map(([perfil, rotulo]) => (
          <form key={perfil} action={loginDevAction.bind(null, perfil)}>
            <Botao tipo="submit" variante="secundario" tamanho="compacto">
              {`Entrar (dev): ${rotulo}`}
            </Botao>
          </form>
        ))}
      </div>
    </div>
  );
}

function ContinuarComo({ nome, inicio }: { nome: string; inicio: string }) {
  return (
    <div className="mz-pilha mz-pub-botoes">
      <BotaoLink href={inicio} larguraTotal>
        {`Continuar como ${nome}`}
      </BotaoLink>
      <form action={logoutAction}>
        <Botao tipo="submit" variante="secundario" larguraTotal>
          Sair
        </Botao>
      </form>
    </div>
  );
}

export default async function ApresentacaoPage() {
  const sessao = await auth();
  const usuario = sessao?.user;
  const inicio = usuario ? NAVEGACAO[usuario.role].inicio : null;

  return (
    <div className="mz-pub">
      <LinkPular />
      <FaixaInstitucional />
      <CabecalhoPublico inicio />
      <main id="conteudo" tabIndex={-1} className="mz-pub-corpo">
        <div className="mz-pub-inicio mz-so-celular">
          <div className="mz-pilha">
            <h1 className="mz-titulo-display">{TITULO_APRESENTACAO}</h1>
            <p className="mz-texto mz-pub-frase">
              Veja o que falta no seu curso, monte a semana sem choque de horário e consulte equivalências.
            </p>
          </div>
          {usuario && inicio ? (
            <ContinuarComo nome={usuario.nome} inicio={inicio} />
          ) : (
            <>
              <div className="mz-pilha mz-pub-botoes">
                <BotaoLink href="/login" larguraTotal>
                  Entrar
                </BotaoLink>
                <BotaoLink href="/cadastro" variante="secundario" larguraTotal>
                  Criar conta de aluno
                </BotaoLink>
              </div>
              <p className="mz-texto-secundario">Coordenações e administração entram com a conta recebida da UFU.</p>
            </>
          )}
          {ehDev && !usuario ? <EntrarDev /> : null}
        </div>

        <ApresentacaoPublica principal />
        <section className="mz-pub-cartao mz-so-desktop" aria-labelledby="pub-titulo">
          <h2 id="pub-titulo" className="mz-titulo-pagina">
            {usuario ? "Você já entrou" : "Entrar"}
          </h2>
          {usuario && inicio ? (
            <>
              <p className="mz-texto">
                Sua conta: <strong className="mz-forte">{usuario.nome}</strong>, {NAVEGACAO[usuario.role].rotuloPerfil}.
              </p>
              <ContinuarComo nome={usuario.nome} inicio={inicio} />
            </>
          ) : (
            <LoginForm confirmacaoEmail={verificacaoEmailAtiva()} />
          )}
          {ehDev && !usuario ? <EntrarDev /> : null}
        </section>
      </main>
    </div>
  );
}
