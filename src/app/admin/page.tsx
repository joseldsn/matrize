import { Role } from "@prisma/client";

import { LinhaLista, Lista } from "@/components/ds/listas";
import { LinhaTempo } from "@/components/ds/linha-tempo";
import { AcessoRapido, CabecalhoPagina, TituloSecao } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";
import { carregarResumoAdmin } from "@/modules/admin/consultas";
import { metasDosTotais } from "@/modules/admin/resumo";
import { carregarLinhaTempo } from "@/modules/auditoria/consulta";
import { situacaoDaConta } from "@/modules/primeiros-passos/consultas";

import { PrimeirosPassosAdmin } from "./primeiros-passos/tela";

export const dynamic = "force-dynamic";
export const metadata = { title: "Início" };

export default async function AdminInicioPage() {
  const sessao = await exigirRole(Role.ADMIN_GERAL);
  const conta = await situacaoDaConta(sessao.user.id);
  const nome = sessao.user.nome.split(" ")[0]!;
  if (!conta?.primeirosPassosEm) return <PrimeirosPassosAdmin modo="inicio" nome={nome} aberto />;

  const [{ totais, pendencias }, atividade] = await Promise.all([
    carregarResumoAdmin(),
    carregarLinhaTempo({ tipo: "tudo" }, {}, { perfil: Role.ADMIN_GERAL, voce: sessao.user.id, limite: 5 }),
  ]);
  const metas = metasDosTotais(totais);
  const titulo = `Olá, ${nome}`;

  return (
    <>
      <BarraSuperior raiz marca titulo={titulo} />
      <CabecalhoPagina className="mz-so-desktop" titulo={titulo} />
      <div className="mz-conteudo mz-inicio-colunas">
        <div className="mz-inicio-lateral">
          <AcessoRapido
            rotulo="Cadastros, importação e auditoria"
            colunas={2}
            itens={[
              { rotulo: "Universidades", icone: "building-columns", href: "/admin/universidades", meta: metas.universidades },
              { rotulo: "Cursos", icone: "graduation-cap", href: "/admin/cursos", meta: metas.cursos },
              { rotulo: "Coordenações", icone: "users", href: "/admin/coordenacoes", meta: metas.coordenacoes },
              { rotulo: "Importar relatórios", icone: "file-arrow-up", href: "/admin/importar", meta: "Matriz e horários" },
              { rotulo: "Auditoria geral", icone: "clock-rotate-left", href: "/admin/auditoria" },
            ]}
          />
        </div>
        <section className="mz-secao" aria-labelledby="secao-pendencias">
          <TituloSecao titulo="Pendências" id="secao-pendencias" />
          {pendencias.length ? (
            <Lista rotulo="Pendências">
              {pendencias.map((p) => (
                <LinhaLista
                  key={p.chave}
                  icone={p.chave === "sem-coordenacao" ? "triangle-exclamation" : "ban"}
                  tom={p.chave === "sem-coordenacao" ? "atencao" : undefined}
                  titulo={p.texto}
                  chevron
                  href={p.href}
                />
              ))}
            </Lista>
          ) : (
            <p className="mz-texto-secundario">Nenhuma pendência. Todo curso ativo tem coordenação ativa.</p>
          )}
        </section>
        <section className="mz-secao" aria-labelledby="secao-atividade">
          <TituloSecao titulo="Atividade recente" acao={{ rotulo: "Ver tudo", href: "/admin/auditoria" }} id="secao-atividade" />
          {atividade.grupos.length ? (
            <LinhaTempo grupos={atividade.grupos} />
          ) : (
            <p className="mz-texto-secundario">Nenhuma ação registrada ainda.</p>
          )}
        </section>
      </div>
    </>
  );
}
