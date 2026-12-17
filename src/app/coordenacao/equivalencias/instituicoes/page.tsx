import { Role } from "@prisma/client";

import { Selo } from "@/components/ds/base";
import { BotaoLink } from "@/components/ds/botao";
import { BotaoFlutuante } from "@/components/ds/botao-flutuante";
import { BuscaUrl } from "@/components/ds/filtros-url";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { CelulaAcoes, LinhaLista, Lista, Tabela } from "@/components/ds/listas";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { listarInstituicoesDoCatalogo, type LinhaInstituicao } from "@/modules/catalogo-externo/consultas";
import { localDaInstituicao, nomeCurtoDaInstituicao, resumoDaInstituicao } from "@/modules/catalogo-externo/visao";

import { AbasEquivalencias } from "../abas";
import { AcoesInstituicao } from "./acoes-instituicao";

export const dynamic = "force-dynamic";
export const metadata = { title: "Instituições externas" };

const CAMINHO = "/coordenacao/equivalencias/instituicoes";
const NOVA = `${CAMINHO}/nova`;

const menu = (i: LinhaInstituicao) => <AcoesInstituicao id={i.id} nome={nomeCurtoDaInstituicao(i)} ativa={i.ativa} />;

export default async function InstituicoesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await exigirRole(Role.COORDENACAO);
  const q = (await searchParams).q?.trim() ?? "";
  const instituicoes = await listarInstituicoesDoCatalogo(q);

  const nova = (
    <BotaoLink href={NOVA} icone="plus">
      Nova instituição
    </BotaoLink>
  );

  let corpo;
  if (instituicoes.length === 0) {
    corpo = q ? (
      <Vazio
        texto={`Nenhuma instituição com "${q}".`}
        acoes={
          <BotaoLink variante="secundario" href={CAMINHO}>
            Limpar busca
          </BotaoLink>
        }
      />
    ) : (
      <Vazio
        texto="O catálogo externo ainda está vazio."
        detalhe="Cadastre a instituição, o curso e as disciplinas antes de registrar a análise externa."
        acoes={nova}
      />
    );
  } else {
    corpo = (
      <>
        <div className="mz-so-celular">
          <Lista rotulo="Instituições">
            {instituicoes.map((i) => (
              <LinhaLista
                key={i.id}
                titulo={nomeCurtoDaInstituicao(i)}
                meta={i.sigla ? i.nome : undefined}
                meta2={localDaInstituicao(i.cidade, i.estado) ?? undefined}
                href={`${CAMINHO}/${i.id}`}
                inativa={!i.ativa}
                menu={menu(i)}
              >
                <span className="mz-fila mz-fila--entre">
                  <span className="mz-linha-meta">{resumoDaInstituicao(i.cursos, i.disciplinas)}</span>
                  <Selo status={i.ativa ? "ativa" : "inativa"} />
                </span>
              </LinhaLista>
            ))}
          </Lista>
        </div>
        <div className="mz-so-desktop">
          <Tabela
            rotulo="Instituições"
            colunas={[
              { rotulo: "Sigla", largura: 112 },
              { rotulo: "Nome" },
              { rotulo: "Cidade e UF", largura: 200 },
              { rotulo: "Cursos", largura: 88, alinhar: "right" },
              { rotulo: "Disciplinas", largura: 104, alinhar: "right" },
              { rotulo: "Status", largura: 120 },
              { rotulo: "Ações", oculto: true, largura: 64, alinhar: "right" },
            ]}
            linhas={instituicoes.map((i) => ({
              chave: i.id,
              inativa: !i.ativa,
              celulas: [
                i.sigla ?? "",
                <Link key="nome" href={`${CAMINHO}/${i.id}`} className="mz-link mz-forte">
                  {i.nome}
                </Link>,
                localDaInstituicao(i.cidade, i.estado) ?? "",
                i.cursos,
                i.disciplinas,
                <Selo key="status" status={i.ativa ? "ativa" : "inativa"} />,
                <CelulaAcoes key="acoes">{menu(i)}</CelulaAcoes>,
              ],
            }))}
          />
        </div>
      </>
    );
  }

  return (
    <>
      <BarraSuperior raiz titulo="Equivalências" />
      <AbasEquivalencias ativo="instituicoes" />
      <CabecalhoPagina className="mz-so-desktop" titulo="Instituições externas" acoes={nova} />
      <div className="mz-conteudo mz-conteudo--filtros">
        <div className="mz-filtros">
          <BuscaUrl rotulo="Buscar por nome, sigla, cidade, curso ou código de disciplina externa" placeholder="Buscar instituição" />
        </div>
      </div>
      <div className="mz-conteudo">{corpo}</div>
      <BotaoFlutuante rotulo="Nova instituição" href={NOVA} />
    </>
  );
}
