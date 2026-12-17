"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";

import { Selo } from "@/components/ds/base";
import { Botao, BotaoLink } from "@/components/ds/botao";
import { BuscaAdiada } from "@/components/ds/busca-adiada";
import { depoisDoHistorico, DialogoDescartar, useFaixa } from "@/components/ds/camadas";
import { Segmentado } from "@/components/ds/campos";
import { CartaoLinha } from "@/components/ds/cartoes";
import { CartaoQuadro, type DestaqueQuadro } from "@/components/ds/curso";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { CabecalhoGrupo, CelulaCodigo, Lista, Tabela } from "@/components/ds/listas";
import { MenuAcoes } from "@/components/ds/menu";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior, NavegadorPeriodos } from "@/components/ds/navegacao-cliente";
import { Esqueleto, FaixaEstado, Vazio } from "@/components/ds/retorno";
import { horas } from "@/components/ds/util";
import { RelacoesMatriz } from "@/components/matriz/relacoes-matriz";
import { normalizarBusca } from "@/lib/busca";
import { comPontos, plural } from "@/lib/contagem";
import { dataCurta } from "@/lib/datas";
import { hrefCom, trocarParametros } from "@/lib/parametros-url";
import { useAcaoComToast } from "@/lib/use-acao-com-toast";
import { regrasDaDisciplina, SEM_EDICAO } from "@/modules/disciplinas/regras";
import type { DisciplinaCoordenacao, MatrizDaCoordenacao } from "@/modules/matrizes/consultas";
import {
  agruparPorPeriodo,
  cargaExigida,
  contagemPorTipo,
  relacoesDaDisciplina,
  rotuloPeriodo,
  type GrupoPeriodo,
  type RelacaoMatriz,
} from "@/modules/matrizes/visao";

import { conferirMatrizAction } from "../actions";
import { acoesDoCiclo, DialogosCiclo, itensDoCiclo, lerAcaoCiclo, type AcaoCiclo } from "../ciclo-matriz";
import { SELO_DA_MATRIZ } from "../selo";
import { DisciplinaAberta, type AlvoDisciplina } from "./disciplina-aberta";

type Grupo = GrupoPeriodo<DisciplinaCoordenacao>;

export interface LeituraMatriz {
  lista: string;
  ementa: (disciplinaId: string) => Promise<string | null>;
  faixa?: ReactNode;
}

function metaDaDisciplina(d: DisciplinaCoordenacao) {
  return comPontos([
    d.optativa ? "Optativa" : "Obrigatória",
    d.preRequisitos ? plural(d.preRequisitos, "pré-requisito", "pré-requisitos") : null,
  ]);
}

function totaisDo(lista: DisciplinaCoordenacao[], curto?: boolean, minimoOptativas?: number | null) {
  const ativas = lista.filter((d) => d.ativa);
  const h =
    typeof minimoOptativas === "number"
      ? `mínimo de ${horas(minimoOptativas)}`
      : horas(ativas.reduce((s, d) => s + d.cargaHoraria, 0));
  return curto ? `${ativas.length} · ${h}` : `${plural(ativas.length, "disciplina", "disciplinas")} · ${h}`;
}

export function TelaMatrizCoordenacao({
  matriz,
  disciplinas,
  relacoes,
  leitura,
}: {
  matriz: MatrizDaCoordenacao;
  disciplinas: DisciplinaCoordenacao[];
  relacoes: RelacaoMatriz[];
  leitura?: LeituraMatriz;
}) {
  const params = useSearchParams();
  const faixa = useFaixa();
  const comToast = useAcaoComToast();
  const lista = leitura?.lista ?? "/coordenacao/matriz";
  const base = `${lista}/${matriz.id}`;
  const regras = leitura ? SEM_EDICAO : regrasDaDisciplina(matriz.status);
  const rascunho = matriz.status === "RASCUNHO";
  const ciclo = useMemo(
    () => ({ id: matriz.id, nome: matriz.nome, status: matriz.status, qtdePeriodos: matriz.qtdePeriodos }),
    [matriz.id, matriz.nome, matriz.status, matriz.qtdePeriodos],
  );

  const [acao, setAcao] = useState<AcaoCiclo | null>(null);
  useEffect(() => {
    const busca = new URLSearchParams(window.location.search);
    if (leitura || !busca.has("acao")) return;
    const pedida = lerAcaoCiclo(busca.get("acao"));
    trocarParametros({ acao: null });
    if (!pedida) return;
    const pode = acoesDoCiclo(ciclo, "matriz");
    const permitida =
      pedida === "publicar"
        ? pode.publicar
        : pedida === "arquivar"
          ? pode.arquivar
          : pedida === "periodo"
            ? pode.inserirPeriodo && ciclo.qtdePeriodos < 20
            : true;
    if (permitida) setAcao(pedida);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visaoParam = params.get("visao");
  const visao = visaoParam === "relacoes" || visaoParam === "lista" ? visaoParam : "padrao";
  const param = params.get("disciplina");
  const porId = useMemo(() => new Map(disciplinas.map((d) => [d.id, d])), [disciplinas]);
  const porCodigo = useMemo(() => new Map(disciplinas.map((d) => [d.codigo.toUpperCase(), d])), [disciplinas]);

  let alvo: AlvoDisciplina | null = null;
  if (param === "nova") {
    if (regras.criar) {
      const optativa = params.get("optativa") === "1";
      const p = Number(params.get("periodo"));
      const periodo = optativa ? matriz.qtdePeriodos : Number.isInteger(p) && p >= 1 && p <= matriz.qtdePeriodos ? p : 1;
      alvo = { tipo: "nova", periodo, optativa };
    }
  } else if (param) {
    const d = porId.get(param);
    if (d) alvo = { tipo: "ver", d };
  }
  const aberta = alvo?.tipo === "ver" ? alvo.d : null;

  const hrefDe = useCallback(
    (id: string) => hrefCom(base, params, { disciplina: id, periodo: null, optativa: null }),
    [base, params],
  );

  const abertaPorNos = useRef(false);
  const [pilha, setPilha] = useState<string[]>([]);
  useEffect(() => {
    if (!param) {
      abertaPorNos.current = false;
      setPilha([]);
    }
  }, [param]);

  const sujo = useRef(false);
  const aoMudarSujo = useCallback((s: boolean) => {
    sujo.current = s;
  }, []);
  const [troca, setTroca] = useState<null | (() => void)>(null);
  const guardar = (fn: () => void) => {
    if (sujo.current) setTroca(() => fn);
    else fn();
  };

  const irPara = (mudancas: { disciplina: string; periodo?: string; optativa?: string }) => {
    const atual = new URLSearchParams(window.location.search).get("disciplina");
    const completas = { periodo: null, optativa: null, ...mudancas };
    if (atual) {
      if (atual === mudancas.disciplina && atual !== "nova") return;
      if (atual !== "nova" && mudancas.disciplina !== "nova") setPilha((p) => [...p, atual]);
      else setPilha([]);
      trocarParametros(completas);
    } else {
      abertaPorNos.current = true;
      trocarParametros(completas, "push");
    }
  };
  const abrir = (id: string) => guardar(() => irPara({ disciplina: id }));
  const abrirNova = (g: Grupo) =>
    guardar(() => irPara(g.numero === null ? { disciplina: "nova", optativa: "1" } : { disciplina: "nova", periodo: String(g.numero) }));
  const voltarFolha = () => {
    const anterior = pilha[pilha.length - 1];
    if (!anterior) return;
    setPilha((p) => p.slice(0, -1));
    trocarParametros({ disciplina: anterior });
  };
  const fechar = useCallback((depois?: () => void) => {
    setPilha([]);
    if (abertaPorNos.current) {
      abertaPorNos.current = false;
      if (depois) window.addEventListener("popstate", () => window.setTimeout(depois, 0), { once: true });
      window.history.back();
    } else {
      // A folha veio de um link de fora, e voltar no histórico sairia do app, então só limpa o parâmetro.
      trocarParametros({ disciplina: null, periodo: null, optativa: null });
      depois?.();
    }
  }, []);
  const trocarVisao = (v: string) =>
    guardar(() => trocarParametros({ visao: v === "padrao" ? null : v, disciplina: null, periodo: null, optativa: null }));
  const abrirPeloLink = (id: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    abrir(id);
  };

  const grupos = useMemo(() => {
    const g = agruparPorPeriodo(disciplinas, { ate: matriz.qtdePeriodos });
    if (!g.some((x) => x.chave === "optativas")) {
      g.push({ chave: "optativas", rotulo: "Optativas", curto: "Optativas", numero: null, disciplinas: [], horas: 0 });
    }
    return g;
  }, [disciplinas, matriz.qtdePeriodos]);
  const [busca, setBusca] = useState("");
  const termo = normalizarBusca(busca.trim());
  const passa = (d: DisciplinaCoordenacao) => !termo || normalizarBusca(`${d.codigo} ${d.nome}`).includes(termo);
  const gruposDesktop = grupos
    .map((g) => ({ ...g, visiveis: g.disciplinas.filter(passa) }))
    .filter((g) => !termo || g.visiveis.length > 0);

  const destaques = useMemo(() => {
    const m = new Map<string, DestaqueQuadro>();
    if (!aberta) return m;
    const v = relacoesDaDisciplina(aberta.id, disciplinas, relacoes);
    v.antes.forEach((x) => m.set(x.disciplina.id, "antes"));
    v.depois.forEach((x) => m.set(x.disciplina.id, "depois"));
    m.set(aberta.id, "selecionada");
    return m;
  }, [aberta, disciplinas, relacoes]);

  const ativas = disciplinas.filter((d) => d.ativa);
  const inativas = disciplinas.length - ativas.length;
  const obrigatoriasAtivas = ativas.filter((d) => !d.optativa);
  const exigida = cargaExigida(matriz.campos, obrigatoriasAtivas.reduce((s, d) => s + d.cargaHoraria, 0));
  const totais = comPontos([
    contagemPorTipo(obrigatoriasAtivas.length, ativas.length - obrigatoriasAtivas.length),
    horas(exigida.total),
    inativas ? plural(inativas, "inativa", "inativas") : null,
  ]);
  const totaisDoGrupo = (g: Grupo, curto?: boolean) =>
    totaisDo(g.disciplinas, curto, g.chave === "optativas" ? matriz.campos.chOptativas : null);
  const selo = SELO_DA_MATRIZ[matriz.status];

  const textoEstado = rascunho
    ? "Rascunho: os alunos ainda não veem esta matriz."
    : matriz.status === "PUBLICADA"
      ? `${matriz.publicadaEm ? `Publicada em ${dataCurta(matriz.publicadaEm)}` : "Publicada"}. Os alunos veem esta matriz.${
          leitura ? "" : " Nas disciplinas, só nome, período, cor, ementa e a divisão entre teórica e prática podem mudar."
        }`
      : `${matriz.arquivadaEm ? `Arquivada em ${dataCurta(matriz.arquivadaEm)}` : "Arquivada"}. Somente leitura.`;
  const faixaEstado = (
    <FaixaEstado
      tom={rascunho ? "atencao" : matriz.status === "PUBLICADA" ? "sucesso" : "neutro"}
      acao={
        leitura ? undefined : (
          <span className="mz-so-celular">
            {rascunho ? (
              <Botao variante="secundario" tamanho="compacto" onClick={() => setAcao("publicar")}>
                Publicar
              </Botao>
            ) : (
              <Botao variante="secundario" tamanho="compacto" onClick={() => setAcao("versao")}>
                Criar nova versão
              </Botao>
            )}
          </span>
        )
      }
    >
      {textoEstado}
    </FaixaEstado>
  );

  const [conferindo, setConferindo] = useState(false);
  const { proveniencia } = matriz;
  const faixaProveniencia =
    proveniencia.status === "PENDENTE_CONFERENCIA" && matriz.status !== "ARQUIVADA" ? (
      <FaixaEstado
        tom="info"
        icone="file-lines"
        acao={
          leitura ? undefined : (
            <Botao
              variante="terciario"
              tamanho="compacto"
              carregando={conferindo}
              onClick={async () => {
                setConferindo(true);
                await comToast(() => conferirMatrizAction(matriz.id), "matriz.conferida");
                setConferindo(false);
              }}
            >
              Marcar como conferida
            </Botao>
          )
        }
      >
        {`Disciplinas importadas${proveniencia.fonteDocumento ? ` de ${proveniencia.fonteDocumento}` : ""}${
          proveniencia.coletadoEm ? ` em ${dataCurta(proveniencia.coletadoEm)}` : ""
        }, ainda não conferidas com o documento.`}
      </FaixaEstado>
    ) : null;

  const menu = (sem: AcaoCiclo[]) =>
    leitura ? undefined : <MenuAcoes titulo={matriz.nome} rotulo="Ações da matriz" itens={itensDoCiclo(ciclo, setAcao, "matriz", sem)} />;

  const seletorCelular = (
    <Segmentado
      rotulo="Visualização"
      rotuloOculto
      name="visao-celular"
      larguraTotal
      valor={visao === "relacoes" ? "relacoes" : "padrao"}
      aoMudar={trocarVisao}
      opcoes={[
        { valor: "padrao", rotulo: "Lista" },
        { valor: "relacoes", rotulo: "Relações" },
      ]}
    />
  );
  const seletorDesktop = (
    <Segmentado
      rotulo="Visualização"
      rotuloOculto
      name="visao-desktop"
      valor={visao}
      aoMudar={trocarVisao}
      opcoes={[
        { valor: "padrao", rotulo: "Quadro" },
        { valor: "lista", rotulo: "Lista" },
        { valor: "relacoes", rotulo: "Relações" },
      ]}
    />
  );

  const rotuloAdicionar = (g: Grupo) => (g.numero === null ? "Adicionar optativa" : `Adicionar ao ${g.rotulo}`);
  const listaCelular = (
    <div className="mz-so-celular">
      <NavegadorPeriodos
        itens={grupos.map((g) => ({ id: g.chave, rotulo: g.curto, vazio: g.disciplinas.length === 0 }))}
      />
      <div className="mz-matriz-grupos">
        {grupos.map((g) => (
          <section key={g.chave} id={g.chave} aria-labelledby={`${g.chave}-titulo`}>
            <CabecalhoGrupo id={`${g.chave}-titulo`} titulo={g.rotulo} totais={totaisDoGrupo(g)} />
            {g.disciplinas.length ? (
              <Lista rotulo={g.rotulo}>
                {g.disciplinas.map((d) => (
                  <CartaoLinha
                    key={d.id}
                    codigo={d.codigo}
                    nome={d.nome}
                    horas={d.cargaHoraria}
                    cor={d.cor}
                    inativa={!d.ativa}
                    meta={metaDaDisciplina(d)}
                    selecionada={aberta?.id === d.id}
                    href={hrefDe(d.id)}
                    aoClicar={() => abrir(d.id)}
                    scroll={false}
                  />
                ))}
              </Lista>
            ) : (
              <p className="mz-texto-secundario mz-matriz-vazio">
                {g.numero === null ? "Nenhuma optativa." : "Nenhuma disciplina neste período."}
              </p>
            )}
            {regras.criar ? (
              <div className="mz-matriz-adicionar">
                <Botao variante="secundario" icone="plus" onClick={() => abrirNova(g)}>
                  {rotuloAdicionar(g)}
                </Botao>
              </div>
            ) : null}
          </section>
        ))}
      </div>
    </div>
  );

  const quadro = (
    <div className="mz-quadro" role="region" aria-label="Quadro da matriz por período" tabIndex={0}>
      <div className="mz-quadro-colunas">
        {gruposDesktop.map((g) => (
          <section key={g.chave} className="mz-quadro-coluna" aria-labelledby={`q-${g.chave}`}>
            <CabecalhoGrupo id={`q-${g.chave}`} titulo={g.rotulo} totais={totaisDoGrupo(g, true)} />
            {g.visiveis.length ? (
              <ul className="mz-quadro-coluna-lista">
                {g.visiveis.map((d) => (
                  <li key={d.id}>
                    <CartaoQuadro
                      codigo={d.codigo}
                      nome={d.nome}
                      horas={d.cargaHoraria}
                      cor={d.cor}
                      inativa={!d.ativa}
                      meta={d.preRequisitos ? plural(d.preRequisitos, "pré-requisito", "pré-requisitos") : undefined}
                      destaque={destaques.get(d.id)}
                      href={hrefDe(d.id)}
                      aoClicar={() => abrir(d.id)}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mz-legenda">{g.numero === null ? "Nenhuma optativa." : "Nenhuma disciplina."}</p>
            )}
            {regras.criar ? (
              <Botao variante="terciario" icone="plus" tamanho="compacto" onClick={() => abrirNova(g)}>
                Adicionar disciplina
              </Botao>
            ) : null}
          </section>
        ))}
        {regras.inserirPeriodo && !termo ? (
          <div className="mz-quadro-coluna">
            <Botao
              variante="secundario"
              icone="plus"
              desabilitado={matriz.qtdePeriodos >= 20}
              onClick={() => setAcao("periodo")}
            >
              Inserir período
            </Botao>
          </div>
        ) : null}
      </div>
    </div>
  );

  const preRequisitosDe = (d: DisciplinaCoordenacao) => {
    const v = relacoesDaDisciplina(d.id, disciplinas, relacoes);
    return v.antes.length ? v.antes.map((x) => x.disciplina.codigo).join(", ") : "Nenhum";
  };
  const tabela = (
    <Tabela
      rotulo="Disciplinas da matriz por período"
      colunas={[
        { rotulo: "Código", largura: 140 },
        { rotulo: "Disciplina" },
        { rotulo: "Carga", alinhar: "right", largura: 80 },
        { rotulo: "Tipo", largura: 120 },
        { rotulo: "Pré-requisitos", largura: 220 },
      ]}
      grupos={gruposDesktop
        .filter((g) => g.visiveis.length > 0)
        .map((g) => ({
          chave: g.chave,
          titulo: g.rotulo,
          totais: totaisDoGrupo(g),
          linhas: g.visiveis.map((d) => ({
            chave: d.id,
            selecionada: aberta?.id === d.id,
            celulas: [
              <CelulaCodigo key="c" codigo={d.codigo} cor={d.cor} />,
              <span key="n" className="mz-fila">
                <Link href={hrefDe(d.id)} scroll={false} className="mz-link mz-forte" onClick={abrirPeloLink(d.id)}>
                  {d.nome}
                </Link>
                {d.ativa ? null : <Selo status="inativa" />}
              </span>,
              horas(d.cargaHoraria),
              d.optativa ? "Optativa" : "Obrigatória",
              <span key="p" className="mz-mono">
                {preRequisitosDe(d)}
              </span>,
            ],
          })),
        }))}
    />
  );

  const idDoCodigo = (codigo: string) => porCodigo.get(codigo.toUpperCase())?.id;
  const desktop = faixa === "desktop" || faixa === "largo";
  const relacoesTela =
    faixa === null ? (
      <Esqueleto forma="quadro" />
    ) : (
      <RelacoesMatriz
        disciplinas={disciplinas}
        relacoes={relacoes}
        focoCodigo={params.get("foco")}
        aoMudarFoco={(c) => trocarParametros({ foco: c })}
        aoAbrir={(c) => {
          const id = idDoCodigo(c);
          if (id) abrir(id);
        }}
        hrefDe={(c) => {
          const id = idDoCodigo(c);
          return id ? hrefDe(id) : base;
        }}
        desktop={desktop}
        seletorVisao={desktop ? seletorDesktop : seletorCelular}
        metaDe={rotuloPeriodo}
      />
    );

  const semDisciplinas = disciplinas.length === 0;
  const nadaNaBusca = Boolean(termo) && gruposDesktop.length === 0;

  return (
    <>
      <BarraSuperior voltar={lista} titulo={matriz.nome} acoes={menu([])}>
        <div className="mz-fila">
          <Selo status={selo} forma="preenchido" />
          <span className="mz-texto-secundario">{matriz.cursoNome}</span>
        </div>
        <p className="mz-texto-secundario">{totais}</p>
      </BarraSuperior>
      <div className="mz-com-painel">
        <div className="mz-com-painel-principal">
          <CabecalhoPagina
            className="mz-so-desktop"
            trilha={[{ rotulo: "Matrizes", href: lista }, { rotulo: matriz.nome }]}
            titulo={matriz.nome}
            selo={selo}
            contexto={comPontos([matriz.cursoNome, String(matriz.anoInicio), totais])}
            acoes={
              leitura ? undefined : (
                <>
                  <Botao variante="secundario" icone="copy" onClick={() => setAcao("versao")}>
                    Criar nova versão
                  </Botao>
                  {rascunho ? (
                    <Botao icone="circle-check" onClick={() => setAcao("publicar")}>
                      Publicar matriz
                    </Botao>
                  ) : null}
                  {menu(["versao", "publicar"])}
                </>
              )
            }
          />
          <div className="mz-faixas-matriz">
            {faixaEstado}
            {faixaProveniencia}
            {leitura?.faixa}
          </div>
          {semDisciplinas ? (
            <div className="mz-conteudo">
              <Vazio
                texto="Nenhuma disciplina."
                acoes={
                  regras.criar ? (
                    <>
                      <Botao icone="plus" onClick={() => abrirNova(grupos[0]!)}>
                        Adicionar disciplina
                      </Botao>
                      <BotaoLink variante="secundario" icone="file-arrow-up" href={`/coordenacao/matriz/importar?matriz=${matriz.id}`}>
                        Importar de PDF
                      </BotaoLink>
                    </>
                  ) : undefined
                }
              />
            </div>
          ) : visao === "relacoes" ? (
            <div className="mz-conteudo mz-matriz-topo">{relacoesTela}</div>
          ) : (
            <>
              <div className="mz-conteudo mz-matriz-topo">
                <div className="mz-so-celular">{seletorCelular}</div>
                <div className="mz-so-desktop mz-matriz-controles">
                  {seletorDesktop}
                  <BuscaAdiada rotulo="Buscar disciplina na matriz" placeholder="Código ou nome" valor={busca} aoMudar={setBusca} />
                </div>
                {nadaNaBusca ? (
                  <div className="mz-so-desktop">
                    <Vazio
                      texto={`Nenhuma disciplina com "${busca.trim()}".`}
                      acoes={
                        <Botao variante="secundario" onClick={() => setBusca("")}>
                          Limpar busca
                        </Botao>
                      }
                    />
                  </div>
                ) : (
                  <div className="mz-so-desktop">{visao === "lista" ? tabela : quadro}</div>
                )}
              </div>
              {listaCelular}
            </>
          )}
        </div>
        <DisciplinaAberta
          matriz={ciclo}
          disciplinas={disciplinas}
          relacoes={relacoes}
          alvo={alvo}
          aoFechar={fechar}
          aoVoltar={pilha.length ? voltarFolha : undefined}
          aoAbrir={abrir}
          hrefDe={hrefDe}
          aoMudarSujo={aoMudarSujo}
          leitura={leitura}
        />
      </div>
      {leitura ? null : <DialogosCiclo matriz={ciclo} acao={acao} aoMudar={setAcao} naMatriz />}
      <DialogoDescartar
        aberta={troca !== null}
        aoContinuar={() => setTroca(null)}
        aoDescartar={() => {
          const fn = troca;
          setTroca(null);
          sujo.current = false;
          depoisDoHistorico(() => fn?.());
        }}
      />
    </>
  );
}
