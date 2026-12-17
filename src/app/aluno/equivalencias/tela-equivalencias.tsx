"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";

import { BotaoLink, Botao } from "@/components/ds/botao";
import { Folha, PainelLateral, useFaixa } from "@/components/ds/camadas";
import { CampoSelecao, Segmentado } from "@/components/ds/campos";
import { ComparacaoEquivalencia, type DisciplinaComparada } from "@/components/ds/equivalencia";
import { BuscaUrl, FiltrosEmFolha } from "@/components/ds/filtros-url";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { LinhaChips, LinhaLista, Lista, SecaoRecolhivel, Tabela } from "@/components/ds/listas";
import { CabecalhoPagina, TituloSecao } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Aviso, Vazio } from "@/components/ds/retorno";
import { horas } from "@/components/ds/util";
import { plural } from "@/lib/contagem";
import { useFiltroUrl, type FiltrosUrl } from "@/lib/use-filtro-url";
import {
  cargaQueSobra,
  coberturaDeCarga,
  combinadas,
  cursosDoLado,
  descreverLado,
  type DisciplinaNaEquivalencia,
  type EquivalenciaDoAluno,
  type OutraEquivalencia,
} from "@/modules/aluno/equivalencias";
import { ORIENTACAO_SEM_HORARIO } from "@/modules/aluno/onde-mais-cursar";

import { hrefCom, trocarParametros } from "../status-aluno";
import { detalheEquivalenciaAction, type DetalheEquivalencia } from "./actions";

export interface OpcaoFiltro {
  valor: string;
  rotulo: string;
}

interface Filtros {
  q: string;
  equiv: string;
  curso: string;
  matriz: string;
}

const SUBTITULO = "O que você pode cursar para aproveitar disciplinas da sua matriz.";
const SENTIDO_UNICO =
  "A equivalência vale só nesse sentido: cursar a disciplina da sua matriz não aproveita a do outro curso. Cada disciplina cursada aproveita uma só.";
const ESCOPOS = [
  { valor: "meu", rotulo: "Da minha matriz" },
  { valor: "todos", rotulo: "Todos" },
];

function linhaFinal(eq: EquivalenciaDoAluno, comMatriz: boolean): string {
  const n = combinadas(eq);
  return [
    horas(eq.horas),
    comMatriz ? `Matriz ${eq.origem[0]?.matriz ?? ""}`.trim() : null,
    n ? `${n} disciplinas combinadas` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function CamposOrigemNaFolha({
  cursos,
  matrizesPorCurso,
  inicial,
}: {
  cursos: OpcaoFiltro[];
  matrizesPorCurso: Record<string, OpcaoFiltro[]>;
  inicial: { curso: string; matriz: string };
}) {
  const [curso, setCurso] = useState(inicial.curso);
  const [matriz, setMatriz] = useState(inicial.matriz);
  return (
    <>
      <CampoSelecao
        name="curso"
        rotulo="Curso de origem"
        opcoes={cursos}
        placeholder="Todos"
        valor={curso}
        aoMudar={(v) => {
          setCurso(v);
          setMatriz("");
        }}
      />
      <CampoSelecao
        name="matriz"
        rotulo="Matriz de origem"
        opcoes={curso ? (matrizesPorCurso[curso] ?? []) : []}
        placeholder="Todas"
        valor={matriz}
        aoMudar={setMatriz}
        bloqueado={curso ? undefined : "Escolha o curso antes."}
      />
    </>
  );
}

function FiltrosEquivalencias({
  escopo,
  filtros,
  cursosOrigem,
  matrizesPorCurso,
  cursosEquivalentes,
}: {
  escopo: "meu" | "todos";
  filtros: Filtros;
  cursosOrigem: OpcaoFiltro[];
  matrizesPorCurso: Record<string, OpcaoFiltro[]>;
  cursosEquivalentes: OpcaoFiltro[];
}) {
  const [, setUrl] = useFiltroUrl<FiltrosUrl>({ escopo: "", curso: "", matriz: "", equiv: "", q: "" });
  const filtrado = Boolean(filtros.q || filtros.equiv || filtros.curso || filtros.matriz);
  const limpar = () => setUrl({ q: null, equiv: null, curso: null, matriz: null });
  const todos = escopo === "todos";
  return (
    <div className="mz-filtros mz-filtros--equivalencias" role="group" aria-label="Filtros">
      <Segmentado
        rotulo="Escopo das equivalências"
        name="escopo"
        opcoes={ESCOPOS}
        valor={escopo}
        aoMudar={(v) => setUrl({ escopo: v === "todos" ? "todos" : null, curso: null, matriz: null })}
      />
      <BuscaUrl rotulo="Buscar por código ou nome" placeholder="Buscar por código ou nome" />
      <div className="mz-so-celular">
        <LinhaChips rotulo="Mais filtros">
          <FiltrosEmFolha parametros={todos ? ["equiv", "curso", "matriz"] : ["equiv"]}>
            <CampoSelecao name="equiv" rotulo="Curso equivalente" opcoes={cursosEquivalentes} placeholder="Todos" valorInicial={filtros.equiv} />
            {todos ? (
              <CamposOrigemNaFolha
                cursos={cursosOrigem}
                matrizesPorCurso={matrizesPorCurso}
                inicial={{ curso: filtros.curso, matriz: filtros.matriz }}
              />
            ) : null}
          </FiltrosEmFolha>
          {filtrado ? (
            <Botao variante="terciario" tamanho="compacto" onClick={limpar}>
              Limpar filtros
            </Botao>
          ) : null}
        </LinhaChips>
      </div>
      {todos ? (
        <>
          <div className="mz-filtros-campo mz-so-desktop">
            <CampoSelecao
              rotulo="Curso de origem"
              opcoes={cursosOrigem}
              placeholder="Todos"
              valor={filtros.curso}
              aoMudar={(v) => setUrl({ curso: v || null, matriz: null })}
            />
          </div>
          <div className="mz-filtros-campo mz-so-desktop">
            <CampoSelecao
              rotulo="Matriz de origem"
              opcoes={filtros.curso ? (matrizesPorCurso[filtros.curso] ?? []) : []}
              placeholder="Todas"
              valor={filtros.matriz}
              aoMudar={(v) => setUrl({ matriz: v || null })}
              bloqueado={filtros.curso ? undefined : "Escolha o curso antes."}
            />
          </div>
        </>
      ) : null}
      <div className="mz-filtros-campo mz-so-desktop">
        <CampoSelecao
          rotulo="Curso equivalente"
          opcoes={cursosEquivalentes}
          placeholder="Todos"
          valor={filtros.equiv}
          aoMudar={(v) => setUrl({ equiv: v || null })}
        />
      </div>
      {filtrado ? (
        <div className="mz-so-desktop mz-filtros-limpar">
          <Botao variante="terciario" onClick={limpar}>
            Limpar filtros
          </Botao>
        </div>
      ) : null}
    </div>
  );
}

function comparada(d: DisciplinaNaEquivalencia, ementas: Record<string, string | null> | null): DisciplinaComparada {
  return {
    chave: d.id,
    codigo: d.codigo,
    nome: d.nome,
    horas: d.horas,
    cor: d.cor,
    carater: d.optativa ? "Optativa" : "Obrigatória",
    periodo: d.periodo ? `${d.periodo}º período` : null,
    ementa: ementas ? (ementas[d.id] ?? null) : undefined,
  };
}

function contextoDoLado(ds: readonly DisciplinaNaEquivalencia[]): string | undefined {
  const primeiro = ds[0];
  return primeiro ? primeiro.cursoCurriculo : undefined;
}

function DetalheEquivalenciaAluno({
  eq,
  ementas,
  hrefMatriz,
}: {
  eq: EquivalenciaDoAluno;
  ementas: Record<string, string | null> | null;
  hrefMatriz: string | null;
}) {
  const n = combinadas(eq);
  const sobra = cargaQueSobra(eq);
  return (
    <div className="mz-pilha mz-equiv-detalhe">
      <ComparacaoEquivalencia
        origem={{ contexto: contextoDoLado(eq.origem), disciplinas: eq.origem.map((d) => comparada(d, ementas)) }}
        equivalente={{ contexto: contextoDoLado(eq.equivalentes), disciplinas: eq.equivalentes.map((d) => comparada(d, ementas)) }}
        cobertura={coberturaDeCarga(eq)}
        rotuloOrigem="Para aproveitar"
        rotuloEquivalente="Precisa cumprir"
      />
      <dl className="mz-turma-folha-dados">
        <div>
          <dt>Carga</dt>
          <dd>
            {horas(eq.horas)} aproveitadas.{sobra ? " A carga que sobra não é aproveitada." : ""}
          </dd>
        </div>
        {n ? (
          <div>
            <dt>Disciplinas</dt>
            <dd>{n} combinadas</dd>
          </div>
        ) : null}
      </dl>
      <section className="mz-secao" aria-labelledby="equiv-obs">
        <TituloSecao titulo="Observações da coordenação" nivel={3} id="equiv-obs" />
        <p className={eq.observacoes ? "mz-paragrafo" : "mz-texto-secundario"}>{eq.observacoes ?? "Nenhuma observação."}</p>
      </section>
      {hrefMatriz ? (
        <div>
          <BotaoLink variante="secundario" tamanho="compacto" icone="book-open" href={hrefMatriz}>
            Ver na sua matriz
          </BotaoLink>
        </div>
      ) : null}
    </div>
  );
}

export function TelaEquivalencias({
  escopo,
  semCurso,
  matrizNome,
  linhas,
  outras,
  filtros,
  cursosOrigem,
  matrizesPorCurso,
  cursosEquivalentes,
  inicial,
}: {
  escopo: "meu" | "todos";
  semCurso: boolean;
  matrizNome: string | null;
  linhas: EquivalenciaDoAluno[];
  outras: OutraEquivalencia[];
  filtros: Filtros;
  cursosOrigem: OpcaoFiltro[];
  matrizesPorCurso: Record<string, OpcaoFiltro[]>;
  cursosEquivalentes: OpcaoFiltro[];
  inicial: DetalheEquivalencia | null;
}) {
  const params = useSearchParams();
  const faixa = useFaixa();
  const abertaId = params.get("equivalencia");
  const [escolhaOutras, setEscolhaOutras] = useState<boolean | null>(null);
  const outrasAbertas = escolhaOutras ?? (Boolean(filtros.q) || !linhas.length);

  const [detalhes, setDetalhes] = useState<Record<string, DetalheEquivalencia | null>>(() =>
    inicial ? { [inicial.linha.id]: inicial } : {},
  );
  const pedidos = useRef(new Set<string>(inicial ? [inicial.linha.id] : []));
  useEffect(() => {
    if (!abertaId || pedidos.current.has(abertaId)) return;
    pedidos.current.add(abertaId);
    detalheEquivalenciaAction(abertaId)
      .then((d) => setDetalhes((atual) => ({ ...atual, [abertaId]: d })))
      .catch(() => pedidos.current.delete(abertaId));
  }, [abertaId]);

  const daLista = abertaId ? linhas.find((l) => l.id === abertaId) : undefined;
  const detalhe = abertaId ? detalhes[abertaId] : undefined;
  const aberta = daLista ?? detalhe?.linha ?? null;
  const indisponivel = Boolean(abertaId && !daLista && detalhe === null);

  const abertaPorNos = useRef(false);
  useEffect(() => {
    if (!abertaId) abertaPorNos.current = false;
  }, [abertaId]);
  const abrir = useCallback((id: string) => {
    const atual = new URLSearchParams(window.location.search).get("equivalencia");
    if (atual === id) return;
    if (atual) trocarParametros({ equivalencia: id });
    else {
      abertaPorNos.current = true;
      trocarParametros({ equivalencia: id }, "push");
    }
  }, []);
  const fechar = () => {
    if (abertaPorNos.current) {
      abertaPorNos.current = false;
      window.history.back();
    } else trocarParametros({ equivalencia: null });
  };
  const hrefDe = (id: string) => hrefCom("/aluno/equivalencias", params, { equivalencia: id });
  const abrirPeloLink = (id: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    abrir(id);
  };

  const filtrado = Boolean(filtros.q || filtros.equiv || filtros.curso || filtros.matriz);
  const todos = escopo === "todos";
  const ementas = abertaId ? (detalhe?.ementas ?? null) : null;
  const hrefMatriz =
    aberta && !todos && matrizNome && aberta.origem.length === 1
      ? `/aluno/matriz?disciplina=${encodeURIComponent(aberta.origem[0]!.codigo)}`
      : null;
  const tituloAberta = aberta ? aberta.origem.map((d) => d.nome).join(" + ") : indisponivel ? "Equivalência" : "";
  const sobreAberta = aberta
    ? `Para aproveitar ${aberta.origem.map((d) => d.codigo).join(" + ")}, cumprir ${aberta.equivalentes.map((d) => d.codigo).join(" + ")}`
    : undefined;
  const conteudoAberta = aberta ? (
    <DetalheEquivalenciaAluno eq={aberta} ementas={ementas} hrefMatriz={hrefMatriz} />
  ) : indisponivel ? (
    <Vazio texto="Esta equivalência não está mais disponível." detalhe="Ela pode ter sido inativada ou reaberta pela coordenação." />
  ) : null;

  // Guarda o último conteúdo da folha para ela não aparecer vazia durante a animação de fechar.
  const ultima = useRef<{ titulo: string; sobre?: string; conteudo: ReactNode } | null>(null);
  if (abertaId && conteudoAberta) ultima.current = { titulo: tituloAberta, sobre: sobreAberta, conteudo: conteudoAberta };
  const naFolha = ultima.current;

  let corpo;
  if (semCurso && !todos) {
    corpo = (
      <Vazio
        texto="Vincule seu curso para ver as equivalências da sua matriz."
        acoes={
          <>
            <BotaoLink href="/aluno">Escolher curso</BotaoLink>
            <BotaoLink variante="secundario" href="/aluno/equivalencias?escopo=todos">
              Ver de todos os cursos
            </BotaoLink>
          </>
        }
      />
    );
  } else if (!linhas.length) {
    corpo = outras.length ? null : filtrado ? (
      <Vazio
        texto="Nenhuma equivalência com esses filtros."
        acoes={
          <BotaoLink variante="secundario" href={todos ? "/aluno/equivalencias?escopo=todos" : "/aluno/equivalencias"}>
            Limpar filtros
          </BotaoLink>
        }
      />
    ) : todos ? (
      <Vazio texto="Nenhuma equivalência aprovada ainda." />
    ) : (
      <Vazio
        texto="Nenhuma equivalência aprovada para a sua matriz até agora."
        acoes={
          <BotaoLink variante="secundario" href="/aluno/equivalencias?escopo=todos">
            Ver de todos os cursos
          </BotaoLink>
        }
      />
    );
  } else {
    corpo = (
      <>
        <div className="mz-so-celular">
          <Lista rotulo={todos ? "Equivalências aprovadas" : "Equivalências aprovadas da sua matriz"}>
            {linhas.map((eq) => (
              <LinhaLista
                key={eq.id}
                marcador={eq.origem[0]?.cor}
                codigo={eq.origem.map((d) => d.codigo).join(" + ")}
                titulo={eq.origem.map((d) => d.nome).join(" + ")}
                meta={`Precisa cumprir ${descreverLado(eq.equivalentes)}`}
                meta2={cursosDoLado(eq.equivalentes)}
                href={hrefDe(eq.id)}
                scroll={false}
                aoClicar={() => abrir(eq.id)}
                atual={abertaId === eq.id}
                chevron
              >
                <span className="mz-linha-meta">{linhaFinal(eq, todos)}</span>
              </LinhaLista>
            ))}
          </Lista>
        </div>
        <div className="mz-so-desktop">
          <Tabela
            rotulo={todos ? "Equivalências aprovadas" : "Equivalências aprovadas da sua matriz"}
            colunas={[
              { rotulo: "Para aproveitar" },
              { rotulo: "Precisa cumprir" },
              { rotulo: "Curso", largura: 200 },
              { rotulo: "Carga", alinhar: "right", largura: 80 },
            ]}
            linhas={linhas.map((eq) => ({
              chave: eq.id,
              selecionada: abertaId === eq.id,
              celulas: [
                <Link key="o" href={hrefDe(eq.id)} scroll={false} className="mz-link mz-forte" onClick={abrirPeloLink(eq.id)}>
                  {descreverLado(eq.origem)}
                </Link>,
                descreverLado(eq.equivalentes),
                cursosDoLado(eq.equivalentes),
                horas(eq.horas),
              ],
            }))}
          />
        </div>
      </>
    );
  }

  return (
    <>
      <BarraSuperior raiz titulo="Equivalências" subtitulo={SUBTITULO} />
      <div className="mz-com-painel">
        <div className="mz-com-painel-principal">
          <CabecalhoPagina className="mz-so-desktop" titulo="Equivalências" contexto={SUBTITULO} />
          <div className="mz-conteudo mz-conteudo--filtros">
            <FiltrosEquivalencias
              escopo={escopo}
              filtros={filtros}
              cursosOrigem={cursosOrigem}
              matrizesPorCurso={matrizesPorCurso}
              cursosEquivalentes={cursosEquivalentes}
            />
          </div>
          <div className="mz-conteudo">
            {linhas.length || outras.length ? <Aviso texto={SENTIDO_UNICO} anunciar={false} /> : null}
            {corpo}
            {outras.length ? (
              <SecaoRecolhivel
                id="outras-equivalencias"
                titulo="Outras equivalências do currículo"
                contagem={plural(outras.length, "disciplina", "disciplinas")}
                aberta={outrasAbertas}
                aoAlternar={() => setEscolhaOutras(!outrasAbertas)}
              >
                <div className="mz-pilha">
                  <p className="mz-texto-secundario">Horário não identificado. {ORIENTACAO_SEM_HORARIO}</p>
                  <Lista rotulo="Outras equivalências do currículo">
                    {outras.map((o) => (
                      <LinhaLista
                        key={o.chave}
                        codigo={o.codigo}
                        titulo={o.nome}
                        meta={`Precisa cumprir ${o.alternativas.join(", ou ")}`}
                        meta2={todos ? `Matriz ${o.matriz}` : undefined}
                      />
                    ))}
                  </Lista>
                </div>
              </SecaoRecolhivel>
            ) : null}
          </div>
        </div>
        {abertaId && faixa === "largo" && conteudoAberta ? (
          <PainelLateral titulo={tituloAberta} sobre={sobreAberta} aoFechar={fechar} chave={abertaId}>
            {conteudoAberta}
          </PainelLateral>
        ) : null}
      </div>
      <Folha
        aberta={Boolean(abertaId && conteudoAberta && faixa !== null && faixa !== "largo")}
        aoFechar={fechar}
        titulo={naFolha?.titulo ?? ""}
        subtitulo={naFolha?.sobre}
        altura="cheia"
        historico={false}
      >
        {naFolha?.conteudo}
      </Folha>
    </>
  );
}
