"use client";

import dynamic from "next/dynamic";
import { useMemo, useState, type ReactNode } from "react";

import { Botao } from "@/components/ds/botao";
import { Folha } from "@/components/ds/camadas";
import { CaixaMarcacao, CampoSelecao, Segmentado, type OpcaoSelecao } from "@/components/ds/campos";
import { CaminhoCritico, GrafoFoco, type ItemRelacao } from "@/components/ds/curso";
import type { ArestaGrafo, NoGrafo } from "@/components/ds/grafo-canvas";
import { BotaoFiltros } from "@/components/ds/listas";
import { TituloSecao } from "@/components/ds/navegacao";
import { Esqueleto } from "@/components/ds/retorno";
import { horas, numero, type Relacao, type Status } from "@/components/ds/util";
import { plural } from "@/lib/contagem";
import {
  cadeiasCriticas,
  focoComRelacao,
  posicionarGrafo,
  relacoesEntreObrigatorias,
  vizinhancaTransitiva,
} from "@/modules/matrizes/relacoes";
import {
  agruparPorPeriodo,
  relacoesDaDisciplina,
  rotuloPeriodo,
  type DisciplinaMatriz,
  type FiltroRelacao,
  type RelacaoMatriz,
} from "@/modules/matrizes/visao";

const GrafoCanvas = dynamic(
  () => import("@/components/ds/grafo-canvas").then((m) => m.GrafoCanvas),
  {
    ssr: false,
    loading: () => <Esqueleto forma="quadro" />,
  },
);

const RELACAO_DO_TIPO: Record<RelacaoMatriz["tipo"], Relacao> = {
  OBRIGATORIO: "obrigatorio",
  RECOMENDADO: "recomendado",
  CO_REQUISITO: "corequisito",
};

type Forma = "foco" | "caminho" | "grafo";
type NumeroCadeia = 1 | 2 | 3;

export function RelacoesMatriz<T extends DisciplinaMatriz>({
  disciplinas,
  relacoes,
  focoCodigo,
  aoMudarFoco,
  aoAbrir,
  hrefDe,
  desktop,
  seletorVisao,
  statusDe,
  metaDe,
  focoPadrao,
}: {
  disciplinas: T[];
  relacoes: RelacaoMatriz[];
  focoCodigo: string | null;
  aoMudarFoco: (codigo: string | null) => void;
  aoAbrir: (codigo: string) => void;
  hrefDe: (codigo: string) => string;
  desktop: boolean;
  seletorVisao: ReactNode;
  statusDe?: (d: T) => Status | undefined;
  metaDe?: (d: T) => ReactNode;
  focoPadrao?: (disciplinas: T[]) => T | undefined;
}) {
  const [forma, setForma] = useState<Forma>("foco");
  const [filtro, setFiltro] = useState<FiltroRelacao>("todas");
  const [soComRelacao, setSoComRelacao] = useState(false);
  const [destacarCaminho, setDestacarCaminho] = useState(false);
  const [porCima, setPorCima] = useState<"foco" | "caminho">("foco");
  const [cadeiaAtiva, setCadeiaAtiva] = useState(0);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [grafoAberto, setGrafoAberto] = useState(false);

  const porId = useMemo(() => new Map(disciplinas.map((d) => [d.id, d])), [disciplinas]);
  const escolhido = focoCodigo
    ? disciplinas.find((d) => d.codigo.toUpperCase() === focoCodigo.toUpperCase())
    : undefined;
  const foco = escolhido ?? focoComRelacao(disciplinas, relacoes, focoPadrao);
  const cadeias = useMemo(
    () => cadeiasCriticas(disciplinas, relacoes, filtro),
    [disciplinas, relacoes, filtro],
  );
  const cadeia = cadeias[Math.min(cadeiaAtiva, cadeias.length - 1)] ?? null;

  if (!foco) return null;

  const escolherFoco = (codigo: string | null) => {
    setPorCima("foco");
    aoMudarFoco(codigo);
  };
  const mudarCaminho = (ligar: boolean) => {
    setDestacarCaminho(ligar);
    if (ligar) setPorCima("caminho");
  };

  const item = (x: T, tipo?: RelacaoMatriz["tipo"]): ItemRelacao => ({
    chave: x.id,
    codigo: x.codigo,
    nome: x.nome,
    cor: x.cor,
    status: statusDe?.(x),
    relacao: tipo ? RELACAO_DO_TIPO[tipo] : undefined,
    horas: x.cargaHoraria,
    meta: metaDe?.(x),
    href: hrefDe(x.codigo),
    aoClicar: () => escolherFoco(x.codigo),
  });
  const vizinhos = relacoesDaDisciplina(foco.id, disciplinas, relacoes, filtro);

  const opcoesFoco: Array<{ rotulo: string; opcoes: OpcaoSelecao[] }> = agruparPorPeriodo(
    disciplinas,
  ).map((g) => ({
    rotulo: g.rotulo,
    opcoes: g.disciplinas.map((d) => ({ valor: d.codigo, rotulo: `${d.codigo} ${d.nome}` })),
  }));
  const seletorFoco = (
    <CampoSelecao
      rotulo="Disciplina em foco"
      grupos={opcoesFoco}
      valor={foco.codigo}
      aoMudar={escolherFoco}
      placeholder={null}
      largura={desktop ? 320 : undefined}
    />
  );
  const seletorRelacao = (
    <Segmentado
      rotulo="Relação"
      name="relacao"
      valor={filtro}
      aoMudar={(x) => setFiltro(x as FiltroRelacao)}
      opcoes={[
        { valor: "todas", rotulo: "Todas" },
        { valor: "obrigatorias", rotulo: "Só obrigatórias" },
      ]}
    />
  );

  const blocoFoco = (
    <GrafoFoco
      antes={vizinhos.antes.map((x) => item(x.disciplina, x.tipo))}
      foco={{
        ...item(foco),
        meta: metaDe?.(foco) ?? rotuloPeriodo(foco),
        aoClicar: () => aoAbrir(foco.codigo),
      }}
      depois={vizinhos.depois.map((x) => item(x.disciplina, x.tipo))}
    />
  );

  const layout = posicionarGrafo(disciplinas, relacoes, { filtro, soComRelacao });
  const relacoesDoGrafo = relacoesEntreObrigatorias(disciplinas, relacoes, filtro);
  const escolhidoNoGrafo = Boolean(escolhido && layout.nos.some((n) => n.id === escolhido.id));
  const caminhoNoGrafo =
    destacarCaminho && cadeias.length > 0 && (!escolhidoNoGrafo || porCima === "caminho");
  const vizinhanca =
    escolhido && escolhidoNoGrafo && !caminhoNoGrafo
      ? vizinhancaTransitiva(escolhido.id, relacoesDoGrafo)
      : null;
  const naCadeiaDoFoco = (id: string) =>
    Boolean(
      vizinhanca && (id === foco.id || vizinhanca.antes.has(id) || vizinhanca.depois.has(id)),
    );
  const setaDoFoco = (r: RelacaoMatriz) =>
    Boolean(
      vizinhanca &&
        ((vizinhanca.antes.has(r.origemId) &&
          (r.destinoId === foco.id || vizinhanca.antes.has(r.destinoId))) ||
          (vizinhanca.depois.has(r.destinoId) &&
            (r.origemId === foco.id || vizinhanca.depois.has(r.origemId)))),
    );
  const cadeiaDoNo = new Map<string, NumeroCadeia>();
  const cadeiaDaSeta = new Map<string, NumeroCadeia>();
  if (caminhoNoGrafo)
    cadeias.forEach((c, i) =>
      c.ids.forEach((id, j) => {
        const n = (i + 1) as NumeroCadeia;
        if (!cadeiaDoNo.has(id)) cadeiaDoNo.set(id, n);
        const chave = j > 0 ? `${c.ids[j - 1]}>${id}` : null;
        if (chave && !cadeiaDaSeta.has(chave)) cadeiaDaSeta.set(chave, n);
      }),
    );
  const nos: NoGrafo[] = layout.nos.flatMap((n) => {
    const d = porId.get(n.id);
    if (!d) return [];
    const naCadeia = naCadeiaDoFoco(d.id);
    return [
      {
        id: d.id,
        codigo: d.codigo,
        nome: d.nome,
        cor: d.cor,
        status: statusDe?.(d),
        x: n.x,
        y: n.y,
        foco: d.id === foco.id && !caminhoNoGrafo,
        realce: vizinhanca
          ? naCadeia && d.id !== foco.id
            ? "cadeia"
            : undefined
          : cadeiaDoNo.get(d.id),
        fora: vizinhanca ? !naCadeia : caminhoNoGrafo && !cadeiaDoNo.has(d.id),
      },
    ];
  });
  const arestas: ArestaGrafo[] = relacoesDoGrafo.map((r) => {
    const chave = `${r.origemId}>${r.destinoId}`;
    const naCadeia = setaDoFoco(r);
    return {
      chave,
      de: r.origemId,
      para: r.destinoId,
      tipo: RELACAO_DO_TIPO[r.tipo],
      realce: vizinhanca ? (naCadeia ? "cadeia" : undefined) : cadeiaDaSeta.get(chave),
      fora: vizinhanca ? !naCadeia : caminhoNoGrafo && !cadeiaDaSeta.has(chave),
    };
  });
  const limparFoco = vizinhanca ? () => escolherFoco(null) : undefined;
  const atalho = (t: "c" | "o") => {
    if (t === "c") mudarCaminho(!destacarCaminho);
    else setFiltro((f) => (f === "todas" ? "obrigatorias" : "todas"));
  };
  const grafo = (altura: number | string) => (
    <GrafoCanvas
      nos={nos}
      arestas={arestas}
      colunas={layout.colunas}
      largura={layout.largura}
      altura={layout.altura}
      alturaVisivel={altura}
      cadeias={caminhoNoGrafo ? cadeias.length : 0}
      aoAbrirNo={(id) => {
        const d = porId.get(id);
        if (!d) return;
        if (!desktop) aoAbrir(d.codigo);
        else if (vizinhanca && d.id === foco.id) escolherFoco(null);
        else escolherFoco(d.codigo);
      }}
      aoAtalho={atalho}
      aoLimparFoco={limparFoco}
      rotulo="Grafo de pré-requisitos"
    />
  );
  const caixaCaminho = (descricao?: string) =>
    cadeias.length ? (
      <CaixaMarcacao
        rotulo="Caminho crítico no grafo"
        descricao={descricao}
        marcada={destacarCaminho}
        aoMudar={mudarCaminho}
      />
    ) : null;
  const botaoLimpar = limparFoco ? (
    <Botao variante="terciario" tamanho="compacto" icone="xmark" onClick={limparFoco}>
      Limpar foco
    </Botao>
  ) : null;

  const resumoCadeia = cadeia
    ? `${plural(cadeia.ids.length, "disciplina", "disciplinas")} · ${horas(cadeia.horas)}`
    : null;
  const blocoCaminho = cadeia ? (
    <CaminhoCritico
      cadeias={cadeias.map((c, i) => ({
        rotulo: `${i + 1}ª`,
        total: `${numero(c.horas)} h`,
        cor: caminhoNoGrafo ? ((i + 1) as NumeroCadeia) : undefined,
      }))}
      ativa={Math.min(cadeiaAtiva, cadeias.length - 1)}
      aoTrocar={setCadeiaAtiva}
      itens={cadeia.ids
        .map((id) => porId.get(id))
        .filter((d): d is T => Boolean(d))
        .map((d) => ({
          ...item(d),
          href: undefined,
          relacao: undefined,
          aoClicar: () => aoAbrir(d.codigo),
        }))}
      resumo={desktop ? undefined : resumoCadeia}
    />
  ) : null;
  const textoCaminho = (
    <p className="mz-texto-secundario">
      As 3 cadeias mais longas de pré-requisitos, pela soma da carga horária.
    </p>
  );

  if (desktop) {
    return (
      <>
        <div
          className="mz-fila"
          style={{ gap: "12px 24px", alignItems: "flex-end", flexWrap: "wrap" }}
        >
          {seletorVisao}
          {seletorFoco}
          {seletorRelacao}
        </div>
        <div className="mz-relacoes-colunas">
          <div className="mz-pilha" style={{ gap: 24 }}>
            {blocoFoco}
            {cadeia ? (
              <section className="mz-secao" aria-label="Caminho crítico">
                <TituloSecao titulo="Caminho crítico" />
                {textoCaminho}
                <p className="mz-texto" style={{ fontWeight: 600 }}>
                  {resumoCadeia}
                </p>
                {blocoCaminho}
              </section>
            ) : null}
          </div>
          <div className="mz-pilha" style={{ gap: 12, minWidth: 0 }}>
            <div className="mz-fila" style={{ gap: "8px 24px" }}>
              <CaixaMarcacao
                rotulo="Só disciplinas com relação"
                marcada={soComRelacao}
                aoMudar={setSoComRelacao}
              />
              {caixaCaminho()}
              {botaoLimpar}
            </div>
            {grafo(560)}
          </div>
        </div>
      </>
    );
  }

  const contagemFiltros =
    (filtro !== "todas" ? 1 : 0) +
    (soComRelacao ? 1 : 0) +
    (destacarCaminho && cadeias.length ? 1 : 0);
  const formas = [
    { valor: "foco", rotulo: "Foco" },
    ...(cadeias.length ? [{ valor: "caminho", rotulo: "Caminho crítico" }] : []),
    { valor: "grafo", rotulo: "Grafo" },
  ];
  return (
    <>
      <div className="mz-pilha" style={{ gap: 12 }}>
        {seletorVisao}
        <Segmentado
          rotulo="Forma de ver as relações"
          name="forma-relacoes"
          valor={forma}
          aoMudar={(x) => {
            setForma(x as Forma);
            if (x === "grafo") setGrafoAberto(true);
          }}
          opcoes={formas}
        />
        <div>
          <BotaoFiltros contagem={contagemFiltros} aoClicar={() => setFiltrosAbertos(true)} />
        </div>
      </div>
      {forma === "foco" ? (
        <>
          {seletorFoco}
          {blocoFoco}
        </>
      ) : null}
      {forma === "caminho" && cadeia ? (
        <>
          {textoCaminho}
          {blocoCaminho}
        </>
      ) : null}
      {forma === "grafo" ? (
        <div className="mz-pilha" style={{ gap: 12 }}>
          <p className="mz-texto-secundario">
            O grafo abre em tela cheia. Gire o aparelho para ver mais períodos de uma vez.
          </p>
          <Botao variante="secundario" icone="diagram-project" onClick={() => setGrafoAberto(true)}>
            Abrir o grafo
          </Botao>
        </div>
      ) : null}
      <Folha
        aberta={filtrosAbertos}
        aoFechar={() => setFiltrosAbertos(false)}
        titulo="Filtros"
        altura="auto"
      >
        {seletorRelacao}
        <CaixaMarcacao
          rotulo="Só disciplinas com relação"
          descricao="Vale para o grafo completo."
          marcada={soComRelacao}
          aoMudar={setSoComRelacao}
        />
        {caixaCaminho("Pinta as 3 cadeias mais longas no grafo completo.")}
        <Botao variante="primario" larguraTotal onClick={() => setFiltrosAbertos(false)}>
          Ver resultado
        </Botao>
      </Folha>
      <Folha
        aberta={grafoAberto}
        aoFechar={() => setGrafoAberto(false)}
        titulo="Grafo de pré-requisitos"
        subtitulo={filtro === "obrigatorias" ? "Só obrigatórias" : "Todas as relações"}
        altura="cheia"
        semPreenchimento
      >
        <div className="mz-pilha" style={{ gap: 12, padding: 16 }}>
          {botaoLimpar ? <div>{botaoLimpar}</div> : null}
          {grafo(botaoLimpar ? "calc(100dvh - 308px)" : "calc(100dvh - 260px)")}
        </div>
      </Folha>
    </>
  );
}
