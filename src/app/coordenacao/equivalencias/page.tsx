import { Role } from "@prisma/client";

import { Selo } from "@/components/ds/base";
import { BotaoLink } from "@/components/ds/botao";
import { BotaoFlutuante } from "@/components/ds/botao-flutuante";
import { BuscaUrl } from "@/components/ds/filtros-url";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import {
  CabecalhoGrupo,
  CelulaAcoes,
  CelulaSelos,
  Chip,
  LinhaChips,
  LinhaLista,
  Lista,
  Tabela,
  type GrupoTabela,
} from "@/components/ds/listas";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { horas } from "@/components/ds/util";
import { exigirRole } from "@/lib/auth/session";
import { enderecoCom } from "@/lib/endereco";
import { montarLista, type GrupoDaLista } from "@/modules/equivalencias/agrupar";
import {
  listarEquivalenciasInternas,
  listarInformativasDaCoordenacao,
  type InformativaDaLista,
  type LinhaEquivalencia,
} from "@/modules/equivalencias/consultas";
import {
  chipsDaLista,
  contagemDaLista,
  contextoDaOrigem,
  cursoECurriculo,
  descreverInformativa,
  descreverLado,
  lerFiltroDaLista,
  motivoDaInformativa,
  precisaCumprir,
  ROTULO_FILTRO_DA_LISTA,
  ROTULO_PRECISA_CUMPRIR,
  rotuloDasInformativas,
  semEquivalenciaNaBusca,
  somaDaOrigem,
  textoDaListaVazia,
  textoJuntoCom,
} from "@/modules/equivalencias/visao";
import { cursosDaCoordenacao } from "@/modules/matrizes/consultas";

import { AbasEquivalencias } from "./abas";
import { AcoesDaAnalise } from "./acoes-analise";
import { FiltrosEquivalencias } from "./filtros-equivalencias";
import { InformativasRecolhidas, type LinhaInformativa } from "./informativas-recolhidas";
import { formaDoSelo, SELO_DA_ANALISE } from "./selo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Equivalências internas" };

const CAMINHO = "/coordenacao/equivalencias";
const NOVA = `${CAMINHO}/nova`;

type Busca = { q?: string; status?: string; curso?: string; inativas?: string };
type Grupo = GrupoDaLista<LinhaEquivalencia, InformativaDaLista>;

const semDado = <span className="mz-texto-secundario">sem dado</span>;

const doMenu = (e: LinhaEquivalencia) => ({
  id: e.id,
  escopo: e.escopo,
  status: e.status,
  ativa: e.ativa,
  importada: e.importada,
  precisa: e.precisa.map((d) => ({ codigo: d.codigo, nome: d.nome, horas: d.horas })),
  aproveitado: e.aproveitado,
});

const href = (e: LinhaEquivalencia) => `${CAMINHO}/${e.id}`;
const carga = (e: LinhaEquivalencia) => horas(e.cargaHoraria ?? somaDaOrigem(e.precisa));
const tituloDoGrupo = (g: Grupo) => descreverLado([g.origem]);

const linhasInformativas = (g: Grupo, celular = false): LinhaInformativa[] =>
  g.informativas.map((i) => {
    const texto = descreverInformativa(i.itens);
    return { chave: i.id, texto: celular ? precisaCumprir(texto) : texto, motivo: motivoDaInformativa(i.motivo, i.campus) };
  });

function Informativas({ grupo: g, fraseDaBusca, celular = false }: { grupo: Grupo; fraseDaBusca: string; celular?: boolean }) {
  if (!g.informativas.length) return null;
  const recolhidas = (
    <InformativasRecolhidas
      key={g.informativasAbertas ? "abertas" : "recolhidas"}
      rotulo={rotuloDasInformativas(g.informativas.length)}
      contexto={g.origem.codigo}
      abertaDeInicio={g.informativasAbertas}
      linhas={linhasInformativas(g, celular)}
    />
  );
  if (g.linhas.length) return recolhidas;
  return (
    <>
      <p className="mz-texto-secundario">{fraseDaBusca}</p>
      {recolhidas}
    </>
  );
}

function GruposCelular({ grupos, soInformativas, fraseDaBusca }: { grupos: Grupo[]; soInformativas: boolean; fraseDaBusca: string }) {
  return (
    <div className="mz-grupos mz-so-celular">
      {grupos.map((g) => (
        <div key={g.chave}>
          <CabecalhoGrupo titulo={tituloDoGrupo(g)} totais={contextoDaOrigem(g.origem, g.matriz)} />
          <div className="mz-grupo-corpo">
            {soInformativas ? (
              <Lista rotulo={`Só informativas, para aproveitar ${g.origem.codigo}`}>
                {linhasInformativas(g, true).map((l) => (
                  <LinhaLista key={l.chave} titulo={l.texto} meta={l.motivo} />
                ))}
              </Lista>
            ) : g.linhas.length ? (
              <Lista rotulo={`${ROTULO_PRECISA_CUMPRIR}, para aproveitar ${g.origem.codigo}`}>
                {g.linhas.map(({ equivalencia: e, juntoCom }) => (
                  <LinhaLista
                    key={e.id}
                    titulo={precisaCumprir(descreverLado(e.aproveitado))}
                    meta={cursoECurriculo(e.curriculoAproveitado)}
                    meta2={textoJuntoCom(juntoCom)}
                    href={href(e)}
                    inativa={!e.ativa}
                    menu={<AcoesDaAnalise analise={doMenu(e)} />}
                  >
                    <span className="mz-fila mz-fila--entre">
                      <span className="mz-linha-meta">{carga(e)}</span>
                      <Selo status={SELO_DA_ANALISE[e.status]} forma={formaDoSelo(e.status)} />
                    </span>
                    {e.observacoes ? <span className="mz-linha-obs">{e.observacoes}</span> : null}
                  </LinhaLista>
                ))}
              </Lista>
            ) : null}
            {soInformativas ? null : <Informativas grupo={g} fraseDaBusca={fraseDaBusca} celular />}
          </div>
        </div>
      ))}
    </div>
  );
}

function gruposDaTabela(grupos: Grupo[], fraseDaBusca: string): GrupoTabela[] {
  return grupos.map((g) => ({
    chave: g.chave,
    titulo: tituloDoGrupo(g),
    totais: contextoDaOrigem(g.origem, g.matriz),
    linhas: [
      ...g.linhas.map(({ equivalencia: e, juntoCom }) => ({
        chave: e.id,
        inativa: !e.ativa,
        nota: e.observacoes,
        celulas: [
          <span key="cumprir">
            <Link href={href(e)} className="mz-link mz-forte">
              {descreverLado(e.aproveitado)}
            </Link>
            {juntoCom.length ? <span className="mz-celula-sub">{textoJuntoCom(juntoCom)}</span> : null}
          </span>,
          cursoECurriculo(e.curriculoAproveitado) ?? semDado,
          carga(e),
          <CelulaSelos key="status">
            <Selo status={SELO_DA_ANALISE[e.status]} />
            {e.ativa ? null : <Selo status="inativa" />}
          </CelulaSelos>,
          <CelulaAcoes key="acoes">
            <AcoesDaAnalise analise={doMenu(e)} />
          </CelulaAcoes>,
        ],
      })),
      ...(g.informativas.length
        ? [
            {
              chave: `${g.chave}-informativas`,
              celulas: [<Informativas key="informativas" grupo={g} fraseDaBusca={fraseDaBusca} />, null, null, null, null],
            },
          ]
        : []),
    ],
  }));
}

function gruposSoDeInformativas(grupos: Grupo[]): GrupoTabela[] {
  return grupos.map((g) => ({
    chave: g.chave,
    titulo: tituloDoGrupo(g),
    totais: contextoDaOrigem(g.origem, g.matriz),
    linhas: linhasInformativas(g).map((l) => ({ chave: l.chave, celulas: [l.texto, l.motivo] })),
  }));
}

export default async function EquivalenciasPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const sp = await searchParams;
  const filtro = lerFiltroDaLista(sp.status);
  const busca = sp.q?.trim() || undefined;
  const inativas = sp.inativas === "1";
  const [todas, informativas, cursos] = await Promise.all([
    listarEquivalenciasInternas(sessao.user.id, { busca, cursoId: sp.curso, inativas }),
    listarInformativasDaCoordenacao(sessao.user.id, { cursoId: sp.curso }),
    cursosDaCoordenacao(sessao.user.id),
  ]);
  const { grupos, soInformativas } = montarLista(todas, informativas, { filtro, busca });
  const contagem = contagemDaLista(todas, soInformativas);
  const fraseDaBusca = semEquivalenciaNaBusca(inativas);
  const atuais = { q: sp.q, status: sp.status, curso: sp.curso, inativas: sp.inativas };
  const opcoesCurso = cursos.map((c) => ({ valor: c.id, rotulo: c.ativo ? c.nome : `${c.nome} (inativo)` }));
  const cursoFiltrado = cursos.find((c) => c.id === sp.curso);
  const filtrado = Boolean(busca || sp.curso || filtro !== "todas");

  return (
    <>
      <BarraSuperior raiz titulo="Equivalências" />
      <AbasEquivalencias ativo="internas" />
      <CabecalhoPagina
        className="mz-so-desktop"
        titulo="Equivalências internas"
        acoes={
          <BotaoLink href={NOVA} icone="plus">
            Nova equivalência
          </BotaoLink>
        }
      />
      <div className="mz-conteudo mz-conteudo--filtros">
        <div className="mz-filtros">
          <BuscaUrl rotulo="Buscar equivalência por código ou nome" placeholder="Buscar por código ou nome" />
          <LinhaChips rolagem rotulo="Filtrar por status" chaveAtivo={filtro}>
            {chipsDaLista(contagem, filtro).map((f) => (
              <Chip
                key={f}
                rotulo={ROTULO_FILTRO_DA_LISTA[f]}
                contagem={contagem[f]}
                selecionado={f === filtro}
                href={enderecoCom(CAMINHO, atuais, { status: f === "todas" ? null : f })}
              />
            ))}
          </LinhaChips>
          <div className="mz-so-celular">
            <FiltrosEquivalencias parametro="curso" rotulo="Curso" todos="Todos" opcoes={opcoesCurso} modo="folha" />
          </div>
          <div className="mz-so-desktop mz-filtros-linha">
            <FiltrosEquivalencias parametro="curso" rotulo="Curso" todos="Todos" opcoes={opcoesCurso} modo="linha" />
          </div>
        </div>
      </div>
      {grupos.length === 0 ? (
        <div className="mz-conteudo">
          <Vazio
            texto={textoDaListaVazia({ busca, filtro, curso: cursoFiltrado?.nome })}
            acoes={
              busca ? (
                <BotaoLink variante="secundario" href={enderecoCom(CAMINHO, atuais, { q: null })}>
                  Limpar busca
                </BotaoLink>
              ) : filtrado ? (
                <BotaoLink variante="secundario" href={enderecoCom(CAMINHO, atuais, { status: null, curso: null })}>
                  Ver todas
                </BotaoLink>
              ) : (
                <BotaoLink href={NOVA} icone="plus">
                  Nova equivalência
                </BotaoLink>
              )
            }
          />
        </div>
      ) : (
        <>
          <GruposCelular grupos={grupos} soInformativas={filtro === "so-informativas"} fraseDaBusca={fraseDaBusca} />
          <div className="mz-conteudo mz-so-desktop">
            {filtro === "so-informativas" ? (
              <Tabela
                rotulo="Disciplinas só com informativas"
                colunas={[{ rotulo: ROTULO_PRECISA_CUMPRIR }, { rotulo: "Motivo", largura: 320 }]}
                grupos={gruposSoDeInformativas(grupos)}
              />
            ) : (
              <Tabela
                rotulo="Equivalências internas por disciplina a aproveitar"
                colunas={[
                  { rotulo: ROTULO_PRECISA_CUMPRIR },
                  { rotulo: "Curso e currículo" },
                  { rotulo: "Carga", largura: 88, alinhar: "right", visivelDesde: 1280 },
                  { rotulo: "Status", largura: 144 },
                  { rotulo: "Ações", oculto: true, largura: 64, alinhar: "right" },
                ]}
                grupos={gruposDaTabela(grupos, fraseDaBusca)}
              />
            )}
          </div>
        </>
      )}
      <BotaoFlutuante rotulo="Nova equivalência" href={NOVA} />
    </>
  );
}
