import { Role } from "@prisma/client";

import { Selo } from "@/components/ds/base";
import { BotaoLink } from "@/components/ds/botao";
import { BotaoFlutuante } from "@/components/ds/botao-flutuante";
import { BuscaUrl } from "@/components/ds/filtros-url";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { CabecalhoGrupo, CelulaAcoes, Chip, LinhaChips, LinhaLista, Lista, Tabela } from "@/components/ds/listas";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Aviso, Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { plural } from "@/lib/contagem";
import { dataCurta } from "@/lib/datas";
import { enderecoCom } from "@/lib/endereco";
import { carregarCoordenacoesAdmin, type GrupoCoordenacao, type StatusVinculo } from "@/modules/admin/consultas";

import { AcoesVinculo } from "./acoes-vinculo";
import { FiltroCurso } from "./filtros-coordenacoes";

export const metadata = { title: "Coordenações" };

const CAMINHO = "/admin/coordenacoes";
const STATUS: StatusVinculo[] = ["todas", "ativas", "inativas"];

type Busca = { q?: string; status?: string; curso?: string };

function lerStatus(v: string | undefined): StatusVinculo {
  return STATUS.includes(v as StatusVinculo) ? (v as StatusVinculo) : "todas";
}

const nomeDoGrupo = (g: GrupoCoordenacao) => `${g.curso.nome} · ${g.curso.universidade}`;
const linkVincular = (cursoId: string) => `${CAMINHO}/nova?curso=${cursoId}`;

function BotaoVincular({ cursoId }: { cursoId: string }) {
  return (
    <BotaoLink variante="secundario" tamanho="compacto" icone="user-plus" href={linkVincular(cursoId)}>
      Vincular coordenação
    </BotaoLink>
  );
}

export default async function CoordenacoesPage({ searchParams }: { searchParams: Promise<Busca> }) {
  await exigirRole(Role.ADMIN_GERAL);
  const sp = await searchParams;
  const status = lerStatus(sp.status);
  const { grupos, contagem, opcoesCurso, haCursoAtivo } = await carregarCoordenacoesAdmin({ busca: sp.q, status, cursoId: sp.curso });
  const atuais = { q: sp.q, status: sp.status, curso: sp.curso };

  const chip = (valor: StatusVinculo, rotulo: string) => (
    <Chip
      rotulo={rotulo}
      contagem={contagem[valor]}
      selecionado={status === valor}
      href={enderecoCom(CAMINHO, atuais, { status: valor === "todas" ? null : valor })}
    />
  );

  const filtrado = Boolean(sp.q || sp.curso);
  const vazio = sp.q
    ? `Nenhuma coordenação com "${sp.q}".`
    : status === "ativas"
      ? "Nenhum vínculo ativo."
      : status === "inativas"
        ? "Nenhum vínculo inativo."
        : "Nenhuma coordenação vinculada.";

  return (
    <>
      <BarraSuperior raiz titulo="Coordenações" />
      <CabecalhoPagina
        className="mz-so-desktop"
        titulo="Coordenações"
        acoes={
          haCursoAtivo ? (
            <BotaoLink href={`${CAMINHO}/nova`} icone="plus">
              Vincular coordenação
            </BotaoLink>
          ) : null
        }
      />
      <div className="mz-conteudo mz-conteudo--filtros">
        {!haCursoAtivo ? (
          <Aviso
            tom="atencao"
            texto="Cadastre um curso antes de vincular coordenações."
            acao={
              <Link href="/admin/cursos" className="mz-link-botao">
                Ir para Cursos
              </Link>
            }
          />
        ) : null}
        <div className="mz-filtros">
          <BuscaUrl rotulo="Buscar coordenação por pessoa, email ou curso" placeholder="Pessoa, email ou curso" />
          <LinhaChips rotulo="Filtrar por status">
            {chip("todas", "Todas")}
            {chip("ativas", "Ativas")}
            {chip("inativas", "Inativas")}
          </LinhaChips>
          <div className="mz-so-desktop mz-filtros-campo">
            <FiltroCurso opcoes={opcoesCurso} />
          </div>
        </div>
      </div>
      {grupos.length === 0 ? (
        <div className="mz-conteudo">
          <Vazio
            texto={vazio}
            acoes={
              filtrado ? (
                <BotaoLink variante="secundario" href={enderecoCom(CAMINHO, atuais, { q: null, curso: null })}>
                  Limpar filtros
                </BotaoLink>
              ) : null
            }
          />
        </div>
      ) : (
        <>
          <div className="mz-grupos mz-so-celular">
            {grupos.map((g) => (
              <section key={g.curso.id} aria-labelledby={`grupo-${g.curso.id}`}>
                <CabecalhoGrupo titulo={nomeDoGrupo(g)} id={`grupo-${g.curso.id}`} />
                <div className="mz-grupo-corpo">
                  {g.vinculos.length ? (
                    <Lista rotulo={nomeDoGrupo(g)}>
                      {g.vinculos.map((v) => (
                        <LinhaLista
                          key={v.id}
                          titulo={v.pessoa}
                          meta={v.email}
                          selo={v.ativa ? "ativa" : "inativa"}
                          inativa={!v.ativa}
                          menu={<AcoesVinculo id={v.id} email={v.email} curso={g.curso.nome} ativa={v.ativa} />}
                        />
                      ))}
                    </Lista>
                  ) : null}
                  {g.semCoordenacaoAtiva ? (
                    <>
                      <Aviso tom="atencao" titulo="Sem coordenação ativa" />
                      <BotaoVincular cursoId={g.curso.id} />
                    </>
                  ) : null}
                </div>
              </section>
            ))}
          </div>
          <div className="mz-conteudo mz-so-desktop">
            <Tabela
              rotulo="Coordenações agrupadas por curso"
              colunas={[
                { rotulo: "Pessoa" },
                { rotulo: "Email", largura: 240 },
                { rotulo: "Status", largura: 208 },
                { rotulo: "Vinculada em", largura: 140 },
                { rotulo: "Ações", oculto: true, largura: 232, alinhar: "right" },
              ]}
              grupos={grupos.map((g) => ({
                chave: g.curso.id,
                titulo: nomeDoGrupo(g),
                totais: g.vinculos.length ? plural(g.vinculos.length, "vínculo", "vínculos") : undefined,
                celulas: g.semCoordenacaoAtiva
                  ? [
                      "",
                      <Selo key="selo" status="conflito" rotulo="Sem coordenação ativa" forma="preenchido" />,
                      "",
                      <CelulaAcoes key="acoes">
                        <BotaoVincular cursoId={g.curso.id} />
                      </CelulaAcoes>,
                    ]
                  : undefined,
                linhas: g.vinculos.map((v) => ({
                  chave: v.id,
                  inativa: !v.ativa,
                  celulas: [
                    v.pessoa,
                    v.email,
                    <Selo key="status" status={v.ativa ? "ativa" : "inativa"} />,
                    <span key="data" className="mz-mono">
                      {dataCurta(v.criadoEm)}
                    </span>,
                    <CelulaAcoes key="acoes">
                      <AcoesVinculo id={v.id} email={v.email} curso={g.curso.nome} ativa={v.ativa} />
                    </CelulaAcoes>,
                  ],
                })),
              }))}
            />
          </div>
        </>
      )}
      {haCursoAtivo ? <BotaoFlutuante rotulo="Vincular coordenação" href={`${CAMINHO}/nova`} /> : null}
    </>
  );
}
