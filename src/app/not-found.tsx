import { BotaoLink } from "@/components/ds/botao";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { AppShell } from "@/components/shell/app-shell";
import { NAVEGACAO } from "@/components/shell/destinos";
import { TituloDaAba, VoltarParaSecao } from "@/components/shell/paginas-sistema";
import { obterSessao } from "@/lib/auth/session";

export const metadata = { title: "Página não encontrada" };

export default async function NaoEncontradaPage() {
  const sessao = await obterSessao();
  const corpo = (inicio: string, rotulo: string, voltar?: React.ReactNode) => (
    <>
      <TituloDaAba titulo="Página não encontrada" />
      <BarraSuperior raiz titulo="Página não encontrada" />
      <CabecalhoPagina titulo="Página não encontrada" className="mz-so-desktop" />
      <div className="mz-conteudo mz-conteudo--estreito">
        <p className="mz-texto">Não encontramos esta página. O endereço pode estar errado ou o item foi excluído.</p>
        <div className="mz-pilha mz-pilha--justa">
          <BotaoLink href={inicio} larguraTotal>
            {rotulo}
          </BotaoLink>
          {voltar}
        </div>
      </div>
    </>
  );

  if (!sessao?.user) {
    return <main id="conteudo">{corpo("/", "Ir para o início")}</main>;
  }
  const papel = sessao.user.role;
  return (
    <AppShell usuarioId={sessao.user.id} role={papel} nome={sessao.user.nome}>
      {corpo(NAVEGACAO[papel].inicio, "Ir para o meu início", <VoltarParaSecao papel={papel} />)}
    </AppShell>
  );
}
