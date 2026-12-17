import { AppShell } from "@/components/shell/app-shell";
import { NAVEGACAO } from "@/components/shell/destinos";
import { PaginaErro } from "@/components/shell/paginas-sistema";
import { obterSessao } from "@/lib/auth/session";

export const metadata = { title: "Erro inesperado" };

export default async function ErroPage() {
  const sessao = await obterSessao();
  if (!sessao?.user) {
    return (
      <main id="conteudo">
        <PaginaErro />
      </main>
    );
  }
  const papel = sessao.user.role;
  return (
    <AppShell usuarioId={sessao.user.id} role={papel} nome={sessao.user.nome}>
      <PaginaErro voltar={{ rotulo: "Ir para o meu início", href: NAVEGACAO[papel].inicio }} />
    </AppShell>
  );
}
