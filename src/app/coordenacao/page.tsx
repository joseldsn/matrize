import { Role } from "@prisma/client";

import { Botao, BotaoLink } from "@/components/ds/botao";
import { LinhaLista, Lista } from "@/components/ds/listas";
import { LinhaTempo } from "@/components/ds/linha-tempo";
import { AcessoRapido, CabecalhoPagina, TituloSecao } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { logoutAction } from "@/app/logout/actions";
import { exigirRole } from "@/lib/auth/session";
import { carregarLinhaTempo } from "@/modules/auditoria/consulta";
import { carregarInicioCoordenacao, cursosDaConta } from "@/modules/coordenacao/consultas";
import {
  metasAcessoRapido,
  pendenciasCoordenacao,
  resumoPorCurso,
  textoCursosCoordenados,
} from "@/modules/coordenacao/inicio";
import { situacaoDaConta } from "@/modules/primeiros-passos/consultas";

import { CriarCoordenacao } from "./criar";
import { DefinirSenha } from "./primeiros-passos/definir-senha";
import { PrimeirosPassosCoordenacao } from "./primeiros-passos/tela";

export const dynamic = "force-dynamic";
export const metadata = { title: "Início" };

export default async function InicioCoordenacaoPage() {
  const sessao = await exigirRole(Role.COORDENACAO);
  const [conta, cursos] = await Promise.all([situacaoDaConta(sessao.user.id), cursosDaConta(sessao.user.id)]);

  if (cursos.length === 0) {
    const titulo = "Sua conta não tem curso ativo";
    return (
      <>
        <BarraSuperior raiz marca titulo={titulo} />
        <CabecalhoPagina className="mz-so-desktop" titulo={titulo} />
        <div className="mz-conteudo mz-conteudo--estreito mz-pilha">
          <p className="mz-paragrafo">
            A conta tem perfil de coordenação, mas nenhum vínculo ativo. Peça ao administrador do sistema para vincular sua
            conta a um curso. Enquanto isso, o catálogo de instituições continua aberto.
          </p>
          {conta?.senhaProvisoria ? (
            <section className="mz-secao" aria-labelledby="secao-senha">
              <TituloSecao titulo="Defina sua senha" id="secao-senha" />
              <p className="mz-texto-secundario">A senha atual foi criada pela administração.</p>
              <DefinirSenha email={conta.email} />
            </section>
          ) : null}
          <div className="mz-fila mz-fila--folgada">
            <BotaoLink href="/coordenacao/equivalencias/instituicoes" variante="secundario" icone="building-columns">
              Ver instituições
            </BotaoLink>
            <form action={logoutAction}>
              <Botao tipo="submit" variante="terciario" icone="arrow-right-from-bracket">
                Sair
              </Botao>
            </form>
          </div>
        </div>
      </>
    );
  }

  if (!conta?.primeirosPassosEm || conta.senhaProvisoria) {
    return <PrimeirosPassosCoordenacao modo="inicio" usuarioId={sessao.user.id} nome={sessao.user.nome} email={conta?.email ?? ""} />;
  }

  const dados = await carregarInicioCoordenacao(sessao.user.id);
  const atividade = await carregarLinhaTempo(
    { tipo: "cursos", cursoIds: dados.cursos.map((c) => c.id) },
    {},
    { perfil: Role.COORDENACAO, voce: sessao.user.id, limite: 5 },
  );
  const pendencias = pendenciasCoordenacao(dados);
  const resumo = resumoPorCurso(dados);
  const metas = metasAcessoRapido(dados);
  const titulo = `Olá, ${sessao.user.nome}`;
  const subtitulo = textoCursosCoordenados(dados.cursos.length);

  return (
    <>
      <BarraSuperior raiz marca titulo={titulo} subtitulo={subtitulo} />
      <CabecalhoPagina className="mz-so-desktop" titulo={titulo} contexto={subtitulo} />
      <div className="mz-conteudo mz-inicio-colunas">
        <AcessoRapido
          rotulo="Acesso rápido"
          itens={[
            { rotulo: "Matrizes", icone: "table-cells-large", href: "/coordenacao/matriz", meta: metas.matrizes },
            { rotulo: "Ofertas", icone: "calendar-days", href: "/coordenacao/horarios", meta: metas.periodos },
            { rotulo: "Importar oferta de PDF", icone: "file-arrow-up", href: "/coordenacao/horarios/importar" },
            {
              rotulo: "Análises externas",
              icone: "arrow-right-arrow-left",
              href: "/coordenacao/equivalencias/externas",
              meta: metas.analises,
            },
          ]}
        />
        <section className="mz-secao" aria-labelledby="secao-pendencias">
          <TituloSecao titulo="Pendências" id="secao-pendencias" />
          {pendencias.length ? (
            <Lista rotulo="Pendências">
              {pendencias.map((p) => (
                <LinhaLista key={p.chave} icone={p.icone} tom={p.tom} titulo={p.texto} chevron href={p.href} />
              ))}
            </Lista>
          ) : (
            <p className="mz-texto-secundario">Nada pendente nos cursos que você coordena.</p>
          )}
        </section>
        <div className="mz-inicio-lateral mz-pilha" style={{ gap: "var(--espaco-6)" }}>
          <section className="mz-secao" aria-labelledby="secao-criar">
            <TituloSecao titulo="Criar" id="secao-criar" />
            <CriarCoordenacao />
          </section>
          <section className="mz-secao" aria-labelledby="secao-cursos">
            <TituloSecao titulo="Resumo por curso" id="secao-cursos" />
            <Lista rotulo="Resumo por curso">
              {resumo.map((c) => (
                <LinhaLista
                  key={c.cursoId}
                  titulo={c.nome}
                  meta={c.matrizes}
                  meta2={c.periodoAtual ?? "Sem oferta publicada"}
                  chevron
                  href={`/coordenacao/matriz?curso=${c.cursoId}`}
                />
              ))}
            </Lista>
          </section>
        </div>
        <section className="mz-secao" aria-labelledby="secao-atividade">
          <TituloSecao titulo="Atividade recente" acao={{ rotulo: "Ver tudo", href: "/coordenacao/auditoria" }} id="secao-atividade" />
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
