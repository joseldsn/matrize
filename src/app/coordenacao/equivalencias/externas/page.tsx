import { Role, type StatusEquivalencia } from "@prisma/client";

import { Selo } from "@/components/ds/base";
import { BotaoLink } from "@/components/ds/botao";
import { BotaoFlutuante } from "@/components/ds/botao-flutuante";
import { BuscaUrl } from "@/components/ds/filtros-url";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { CelulaAcoes, CelulaSelos, Chip, LinhaChips, LinhaLista, Lista, Tabela } from "@/components/ds/listas";
import { CabecalhoPagina, TituloSecao } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Aviso, Vazio } from "@/components/ds/retorno";
import { listarCursosCoordenadosPor } from "@/lib/auth/permissoes";
import { exigirRole } from "@/lib/auth/session";
import { enderecoCom } from "@/lib/endereco";
import { codigoDaExterna } from "@/modules/catalogo-externo/codigo-externa";
import {
  catalogoTemDisciplinas,
  consultarCatalogo,
  listarAnalisesExternas,
  type DisciplinaNoCatalogo,
  type LinhaEquivalencia,
} from "@/modules/equivalencias/consultas";
import { linhasDosPrecedentes } from "@/modules/equivalencias/precedentes";
import { listarInstituicoesDasAnalises } from "@/modules/equivalencias/service";
import {
  chipsDeStatus,
  contarEquivalenciasPorStatus,
  dataDaAnalise,
  descreverLado,
  lerFiltroEquivalencia,
  ROTULO_FILTRO_EQUIVALENCIA,
  statusDoFiltroEquivalencia,
  textoDoOutroLado,
} from "@/modules/equivalencias/visao";

import { AbasEquivalencias } from "../abas";
import { AcoesDaAnalise } from "../acoes-analise";
import { FiltrosEquivalencias } from "../filtros-equivalencias";
import { formaDoSelo, SELO_DA_ANALISE } from "../selo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Equivalências externas" };

const CAMINHO = "/coordenacao/equivalencias/externas";
const NOVA = `${CAMINHO}/nova`;
const INSTITUICOES = "/coordenacao/equivalencias/instituicoes";

const VAZIO_DO_STATUS: Record<StatusEquivalencia, string> = {
  APROVADA: "aprovada",
  EM_ANALISE: "em análise",
  REJEITADA: "rejeitada",
};

type Busca = { q?: string; status?: string; instituicao?: string; inativas?: string };

const doMenu = (e: LinhaEquivalencia) => ({
  id: e.id,
  escopo: e.escopo,
  status: e.status,
  ativa: e.ativa,
  importada: e.importada,
  precisa: e.precisa.map((d) => ({ codigo: d.codigo, nome: d.nome, horas: d.horas })),
  aproveitado: e.aproveitado,
});

const cursadoFora = (e: LinhaEquivalencia) => `${descreverLado(e.aproveitado)}${e.instituicao ? ` (${e.instituicao})` : ""}`;

function NoCatalogo({ disciplinas, cursosDaConta }: { disciplinas: DisciplinaNoCatalogo[]; cursosDaConta: number }) {
  return (
    <section className="mz-secao" aria-labelledby="no-catalogo">
      <TituloSecao id="no-catalogo" titulo="No catálogo de instituições" />
      <Lista rotulo="Disciplinas do catálogo">
        {disciplinas.map((d) => (
          <LinhaLista
            key={d.id}
            titulo={`${d.nome} (${d.instituicao})`}
            codigo={codigoDaExterna(d.codigo)}
            inativa={false}
            marcador="slate"
            meta={d.curso}
          >
            {linhasDosPrecedentes(d.precedentes, cursosDaConta).map((l) => (
              <span key={l} className="mz-linha-meta">
                {l}
              </span>
            ))}
            {d.precedentes.podeRegistrar ? (
              <span>
                <BotaoLink variante="secundario" tamanho="compacto" href={`${NOVA}?disciplinaExterna=${d.id}`}>
                  Registrar análise
                </BotaoLink>
              </span>
            ) : null}
          </LinhaLista>
        ))}
      </Lista>
    </section>
  );
}

export default async function ExternasPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const sp = await searchParams;
  const filtro = lerFiltroEquivalencia(sp.status);
  const inativas = sp.inativas === "1";
  const q = sp.q?.trim() ?? "";
  const [todas, instituicoes, temCatalogo, catalogo, cursosDaConta] = await Promise.all([
    listarAnalisesExternas(sessao.user.id, { busca: q, instituicaoId: sp.instituicao, inativas }),
    listarInstituicoesDasAnalises(sessao.user.id),
    catalogoTemDisciplinas(),
    q ? consultarCatalogo(sessao.user.id, q) : Promise.resolve([]),
    listarCursosCoordenadosPor(sessao.user.id),
  ]);
  const contagem = contarEquivalenciasPorStatus(todas);
  const status = statusDoFiltroEquivalencia(filtro);
  const lista = status ? todas.filter((e) => e.status === status) : todas;
  const atuais = { q: sp.q, status: sp.status, instituicao: sp.instituicao, inativas: sp.inativas };
  const opcoesInstituicao = instituicoes.map((i) => ({ valor: i.id, rotulo: i.sigla ? `${i.sigla} · ${i.nome}` : i.nome }));
  const instituicaoFiltrada = instituicoes.find((i) => i.id === sp.instituicao);
  const href = (e: LinhaEquivalencia) => `${CAMINHO}/${e.id}`;

  const filtrado = Boolean(q || sp.instituicao || status);
  const vazio = q
    ? `Nenhuma análise com "${q}".`
    : status
      ? `Nenhuma análise ${VAZIO_DO_STATUS[status]}${instituicaoFiltrada ? ` de ${instituicaoFiltrada.sigla ?? instituicaoFiltrada.nome}` : ""}.`
      : instituicaoFiltrada
        ? `Nenhuma análise de ${instituicaoFiltrada.sigla ?? instituicaoFiltrada.nome}.`
        : "Nenhuma análise externa registrada.";
  const nova = temCatalogo ? (
    <BotaoLink href={NOVA} icone="plus">
      Nova análise
    </BotaoLink>
  ) : null;
  const catalogoVazio = (
    <Vazio
      texto="O catálogo externo ainda está vazio."
      detalhe="Cadastre a instituição, o curso e as disciplinas antes de registrar a análise."
      acoes={<BotaoLink href={INSTITUICOES}>Ir para Instituições</BotaoLink>}
    />
  );

  return (
    <>
      <BarraSuperior raiz titulo="Equivalências" />
      <AbasEquivalencias ativo="externas" />
      <CabecalhoPagina className="mz-so-desktop" titulo="Equivalências externas" acoes={nova} />
      <div className="mz-conteudo mz-conteudo--filtros">
        <div className="mz-filtros">
          <BuscaUrl rotulo="Buscar análise ou disciplina do catálogo" placeholder="Buscar por código, nome ou instituição" />
          <LinhaChips rolagem rotulo="Filtrar por status" chaveAtivo={filtro}>
            {chipsDeStatus(contagem, filtro).map((f) => (
              <Chip
                key={f}
                rotulo={ROTULO_FILTRO_EQUIVALENCIA[f]}
                contagem={contagem[f]}
                selecionado={f === filtro}
                href={enderecoCom(CAMINHO, atuais, { status: f === "todas" ? null : f })}
              />
            ))}
          </LinhaChips>
          <div className="mz-so-celular">
            <FiltrosEquivalencias parametro="instituicao" rotulo="Instituição" todos="Todas" opcoes={opcoesInstituicao} modo="folha" />
          </div>
          <div className="mz-so-desktop mz-filtros-linha">
            <FiltrosEquivalencias parametro="instituicao" rotulo="Instituição" todos="Todas" opcoes={opcoesInstituicao} modo="linha" />
          </div>
        </div>
      </div>
      <div className="mz-conteudo">
        {!temCatalogo && todas.length === 0 && !filtrado ? (
          catalogoVazio
        ) : (
          <section className="mz-secao" aria-labelledby={q ? "analises-do-curso" : undefined}>
            {!temCatalogo ? (
              <Aviso
                tom="info"
                titulo="O catálogo externo ainda está vazio."
                acao={
                  <Link href={INSTITUICOES} className="mz-link">
                    Ir para Instituições
                  </Link>
                }
              />
            ) : null}
            {q ? <TituloSecao id="analises-do-curso" titulo="Análises do curso" /> : null}
            {lista.length === 0 ? (
              <Vazio
                texto={vazio}
                acoes={
                  q ? (
                    <BotaoLink variante="secundario" href={enderecoCom(CAMINHO, atuais, { q: null })}>
                      Limpar busca
                    </BotaoLink>
                  ) : filtrado ? (
                    <BotaoLink variante="secundario" href={enderecoCom(CAMINHO, atuais, { status: null, instituicao: null })}>
                      Ver todas
                    </BotaoLink>
                  ) : (
                    nova
                  )
                }
              />
            ) : (
              <>
                <div className="mz-so-celular">
                  <Lista rotulo="Análises externas">
                    {lista.map((e) => (
                      <LinhaLista
                        key={e.id}
                        titulo={cursadoFora(e)}
                        meta={textoDoOutroLado("EXTERNA", e.precisa)}
                        href={href(e)}
                        inativa={!e.ativa}
                        menu={<AcoesDaAnalise analise={doMenu(e)} />}
                      >
                        <span className="mz-fila mz-fila--entre">
                          <span className="mz-linha-meta">{dataDaAnalise(e)}</span>
                          <Selo status={SELO_DA_ANALISE[e.status]} forma={formaDoSelo(e.status)} />
                        </span>
                      </LinhaLista>
                    ))}
                  </Lista>
                </div>
                <div className="mz-so-desktop">
                  <Tabela
                    rotulo="Análises externas"
                    colunas={[
                      { rotulo: "Disciplina externa" },
                      { rotulo: "Instituição", largura: 120 },
                      { rotulo: "Vale como" },
                      { rotulo: "Status", largura: 144 },
                      { rotulo: "Data", largura: 112 },
                      { rotulo: "Ações", oculto: true, largura: 64, alinhar: "right" },
                    ]}
                    linhas={lista.map((e) => ({
                      chave: e.id,
                      inativa: !e.ativa,
                      celulas: [
                        <Link key="externa" href={href(e)} className="mz-link mz-forte">
                          {descreverLado(e.aproveitado)}
                        </Link>,
                        e.instituicao,
                        descreverLado(e.precisa),
                        <CelulaSelos key="status">
                          <Selo status={SELO_DA_ANALISE[e.status]} />
                          {e.ativa ? null : <Selo status="inativa" />}
                        </CelulaSelos>,
                        dataDaAnalise(e),
                        <CelulaAcoes key="acoes">
                          <AcoesDaAnalise analise={doMenu(e)} />
                        </CelulaAcoes>,
                      ],
                    }))}
                  />
                </div>
              </>
            )}
          </section>
        )}
        {catalogo.length ? <NoCatalogo disciplinas={catalogo} cursosDaConta={cursosDaConta.length} /> : null}
      </div>
      {temCatalogo ? <BotaoFlutuante rotulo="Nova análise" href={NOVA} /> : null}
    </>
  );
}
