import { BotaoLink } from "@/components/ds/botao";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { AppShell } from "@/components/shell/app-shell";
import { NAVEGACAO } from "@/components/shell/destinos";
import { obterSessao } from "@/lib/auth/session";

import { trocarContaAction } from "../logout/actions";

export const metadata = { title: "Acesso negado" };

const AREAS = ["/admin", "/coordenacao", "/aluno"];

export default async function AcessoNegadoPage({ searchParams }: { searchParams: Promise<{ de?: string }> }) {
  const sessao = await obterSessao();
  const { de } = await searchParams;
  const area = de && AREAS.includes(de) ? de : null;

  const titulo = (
    <>
      <BarraSuperior raiz titulo="Acesso negado" />
      <CabecalhoPagina titulo="Acesso negado" className="mz-so-desktop" />
    </>
  );

  if (!sessao?.user) {
    return (
      <main id="conteudo">
        {titulo}
        <div className="mz-conteudo mz-conteudo--estreito">
          <p className="mz-texto">Entre com uma conta que possa abrir esta página.</p>
          <BotaoLink href="/login" larguraTotal>
            Entrar
          </BotaoLink>
        </div>
      </main>
    );
  }

  const nav = NAVEGACAO[sessao.user.role];
  return (
    <AppShell usuarioId={sessao.user.id} role={sessao.user.role} nome={sessao.user.nome}>
      {titulo}
      <div className="mz-conteudo mz-conteudo--estreito">
        <p className="mz-texto">
          Sua conta ({nav.rotuloPerfil}) não pode abrir {area ? <span className="mz-mono">{area}</span> : "esta página"}.
        </p>
        <div className="mz-pilha mz-pilha--justa">
          <BotaoLink href={nav.inicio} larguraTotal>
            Ir para o meu início
          </BotaoLink>
          <form action={trocarContaAction} className="mz-pilha">
            <button type="submit" className="mz-link-botao mz-link--alvo">
              Entrar com outra conta
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
