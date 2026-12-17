"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";

import { Selo } from "@/components/ds/base";
import { Botao, BotaoLink } from "@/components/ds/botao";
import { Folha, PainelLateral, useDepoisDeFechar, useFaixa } from "@/components/ds/camadas";
import { CaixaMarcacao, Segmentado } from "@/components/ds/campos";
import { CartaoLinha } from "@/components/ds/cartoes";
import { CartaoQuadro, ProgressoCurso, type DestaqueQuadro } from "@/components/ds/curso";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import {
  CabecalhoGrupo,
  CelulaCodigo,
  Chip,
  LinhaChips,
  LinhaLista,
  Lista,
  Tabela,
} from "@/components/ds/listas";
import { MenuAcoes, type ItemMenu } from "@/components/ds/menu";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior, NavegadorPeriodos } from "@/components/ds/navegacao-cliente";
import { Esqueleto, FaixaEstado, Vazio } from "@/components/ds/retorno";
import { useToast } from "@/components/ds/toast";
import { horas, numero, type Status } from "@/components/ds/util";
import { RelacoesMatriz } from "@/components/matriz/relacoes-matriz";
import { plural } from "@/lib/contagem";
import { useRecarregar } from "@/lib/use-recarregar";
import { useNavegar } from "@/lib/use-transicao-vigiada";
import {
  FILTROS_STATUS,
  ROTULO_FILTRO,
  agruparPorPeriodo,
  contagemPorTipo,
  contarPorFiltro,
  derivarMatrizDoAluno,
  lerFiltroStatus,
  passaNoFiltro,
  passaramAPodeCursar,
  relacoesDaDisciplina,
  visivelNaMatriz,
  type CamposCargaExigida,
  type DisciplinaComProgresso,
  type DisciplinaMatriz,
  type EquivalenciasDoAluno,
  type FiltroStatus,
  type RegistroAluno,
  type Registros,
  type RelacaoMatriz,
} from "@/modules/aluno/matriz-derivacao";
import { ordemPossivelDeCursar } from "@/modules/aluno/relacoes";

import { hrefCom, statusDaDisciplina, trocarParametros } from "../status-aluno";
import { DetalheDisciplina, tituloDaDisciplina, type DadosDaFolha } from "./detalhe-disciplina";

function focoInicial(disciplinas: DisciplinaComProgresso[]) {
  return (
    disciplinas.find((d) => !d.optativa && d.progresso === "CURSANDO") ??
    disciplinas.find((d) => !d.optativa && d.progresso === "LIBERADA")
  );
}

export interface MatrizDaTela {
  id: string;
  nome: string;
  status: "PUBLICADA" | "ARQUIVADA" | "RASCUNHO";
  cursoNome: string;
  origem: "perfil" | "padrao" | "escolhida";
  doPerfil: { id: string; nome: string } | null;
  campos: CamposCargaExigida;
}

export interface OpcaoMatriz {
  id: string;
  nome: string;
  status: string;
  anoInicio: number;
}

function vazioDoFiltro(filtro: FiltroStatus, escondidas: number) {
  if (!escondidas) return { texto: `Nenhuma disciplina em ${ROTULO_FILTRO[filtro]}.` };
  const optativas = plural(escondidas, "optativa", "optativas");
  if (filtro === "todas")
    return { texto: "Nenhuma obrigatória nesta matriz.", detalhe: `Há ${optativas}.` };
  const detalhe =
    filtro === "pode-cursar"
      ? `Há ${optativas} que você pode cursar.`
      : `Há ${optativas} em ${ROTULO_FILTRO[filtro]}.`;
  return { texto: `Nenhuma obrigatória em ${ROTULO_FILTRO[filtro]}.`, detalhe };
}

const LEGENDA: Array<{ status: Status; texto: string }> = [
  { status: "aprovada", texto: "Você registrou como aprovada." },
  {
    status: "por-equivalencia",
    texto: "Cumprida por uma disciplina equivalente de outra matriz do curso. Conta como aprovada.",
  },
  { status: "cursando", texto: "Você registrou que está cursando." },
  {
    status: "reprovada",
    texto: "Você registrou como reprovada. O que depende dela continua bloqueado.",
  },
  { status: "sem-aproveitamento", texto: "Reprovada, com o nome que o histórico da UFU usa." },
  { status: "pode-cursar", texto: "Sem registro, com os pré-requisitos obrigatórios aprovados." },
  {
    status: "bloqueada",
    texto:
      "Sem registro, e falta aprovar um pré-requisito obrigatório. A folha da disciplina diz qual.",
  },
];

export function TelaMatriz({
  matriz,
  disciplinas,
  relacoes,
  registros: registrosIniciais,
  equivalencias,
  matrizes,
  dadosFolha,
}: {
  matriz: MatrizDaTela;
  disciplinas: DisciplinaMatriz[];
  relacoes: RelacaoMatriz[];
  registros: Registros;
  equivalencias: EquivalenciasDoAluno;
  matrizes: OpcaoMatriz[];
  dadosFolha: DadosDaFolha;
}) {
  const { push } = useNavegar();
  const params = useSearchParams();
  const faixa = useFaixa();
  const toast = useToast();
  const recarregar = useRecarregar();

  const [registros, setRegistros] = useState<Registros>(registrosIniciais);
  const registrosRef = useRef(registros);
  useEffect(() => {
    registrosRef.current = registrosIniciais;
    setRegistros(registrosIniciais);
  }, [registrosIniciais]);
  const { disciplinas: derivadas, resumo } = useMemo(
    () => derivarMatrizDoAluno(disciplinas, relacoes, registros, matriz.campos, equivalencias),
    [disciplinas, relacoes, registros, matriz.campos, equivalencias],
  );

  const registrar = useCallback(
    (disciplinaId: string, registro: RegistroAluno | null, anunciar?: boolean) => {
      const atual = registrosRef.current;
      const novo: Record<string, RegistroAluno> = { ...atual };
      if (registro) novo[disciplinaId] = registro;
      else delete novo[disciplinaId];
      registrosRef.current = novo;
      setRegistros(novo);
      if (anunciar) {
        const mostrar = new URLSearchParams(window.location.search).get("optativas") === "1";
        const n = passaramAPodeCursar(
          derivarMatrizDoAluno(disciplinas, relacoes, atual, undefined, equivalencias).disciplinas,
          derivarMatrizDoAluno(
            disciplinas,
            relacoes,
            novo,
            undefined,
            equivalencias,
          ).disciplinas.filter((d) => visivelNaMatriz(d, mostrar)),
        ).length;
        if (n)
          toast.mostrar({
            texto:
              n === 1
                ? "1 disciplina passou a Pode cursar."
                : `${n} disciplinas passaram a Pode cursar.`,
          });
      }
    },
    [disciplinas, relacoes, equivalencias, toast],
  );

  const filtro = lerFiltroStatus(params.get("status"));
  const mostrarOptativas = params.get("optativas") === "1";
  const visaoParam = params.get("visao");
  const visao = visaoParam === "relacoes" || visaoParam === "lista" ? visaoParam : "padrao";
  const codigoAberto = params.get("disciplina");
  const aberta = codigoAberto
    ? (derivadas.find((d) => d.codigo.toUpperCase() === codigoAberto.toUpperCase()) ?? null)
    : null;
  const hrefDe = useCallback(
    (codigo: string) => hrefCom("/aluno/matriz", params, { disciplina: codigo }),
    [params],
  );

  const abertaPorNos = useRef(false);
  const [pilha, setPilha] = useState<string[]>([]);
  useEffect(() => {
    if (!codigoAberto) {
      abertaPorNos.current = false;
      setPilha([]);
    }
  }, [codigoAberto]);

  const abrir = useCallback((codigo: string) => {
    const atual = new URLSearchParams(window.location.search).get("disciplina");
    if (atual) {
      if (atual.toUpperCase() === codigo.toUpperCase()) return;
      setPilha((p) => [...p, atual]);
      trocarParametros({ disciplina: codigo });
    } else {
      abertaPorNos.current = true;
      trocarParametros({ disciplina: codigo }, "push");
    }
  }, []);
  const voltarFolha = () => {
    const anterior = pilha[pilha.length - 1];
    if (!anterior) return;
    setPilha((p) => p.slice(0, -1));
    trocarParametros({ disciplina: anterior });
  };
  const fechar = () => {
    setPilha([]);
    if (abertaPorNos.current) {
      abertaPorNos.current = false;
      window.history.back();
    } else {
      // A folha veio de um link de fora, e voltar no histórico sairia do app, então só limpa o parâmetro.
      trocarParametros({ disciplina: null });
    }
  };

  const trocarVisao = (v: string) =>
    trocarParametros({ visao: v === "padrao" ? null : v, disciplina: null });
  const trocarFiltro = (f: FiltroStatus) => trocarParametros({ status: f === "todas" ? null : f });
  const trocarOptativas = (mostrar: boolean) =>
    trocarParametros({ optativas: mostrar ? "1" : null });

  const [legenda, setLegenda] = useState(false);
  const [outra, setOutra] = useState(false);
  const [ordem, setOrdem] = useState(false);
  const depoisDeOutra = useDepoisDeFechar(outra);
  const depoisDeOrdem = useDepoisDeFechar(ordem);

  const sufixoMatriz = matriz.origem === "escolhida" ? `?matriz=${matriz.id}` : "";
  const hrefImportar = `/aluno/matriz/importar${sufixoMatriz}`;
  const itensMenu: ItemMenu[] = [
    { rotulo: "Atualizar", icone: "arrows-rotate", aoSelecionar: recarregar },
    { rotulo: "Legenda de status", icone: "circle-info", aoSelecionar: () => setLegenda(true) },
    ...(matrizes.length > 1
      ? [
          {
            rotulo: "Ver outra matriz do curso",
            icone: "list" as const,
            aoSelecionar: () => setOutra(true),
          },
        ]
      : []),
    { rotulo: "Ordem possível de cursar", icone: "route", aoSelecionar: () => setOrdem(true) },
  ];
  const menuCelular = (
    <MenuAcoes
      titulo="Matriz"
      itens={[{ rotulo: "Importar histórico", icone: "upload", href: hrefImportar }, ...itensMenu]}
    />
  );

  const visiveis = derivadas.filter((d) => visivelNaMatriz(d, mostrarOptativas));
  const contagens = contarPorFiltro(visiveis);
  const chips = (
    <LinhaChips rolagem rotulo="Filtrar por status" chaveAtivo={filtro}>
      {FILTROS_STATUS.filter((f) => f === "todas" || f === filtro || contagens[f] > 0).map((f) => (
        <Chip
          key={f}
          rotulo={ROTULO_FILTRO[f]}
          contagem={contagens[f]}
          selecionado={f === filtro}
          aoClicar={() => trocarFiltro(f)}
        />
      ))}
    </LinhaChips>
  );
  const caixaOptativas = resumo.optativas.total ? (
    <CaixaMarcacao
      rotulo="Mostrar optativas"
      marcada={mostrarOptativas}
      aoMudar={trocarOptativas}
    />
  ) : null;
  const gruposTodos = agruparPorPeriodo(visiveis);
  const grupos = gruposTodos
    .map((g) => ({ ...g, visiveis: g.disciplinas.filter((d) => passaNoFiltro(d, filtro)) }))
    .filter((g) => g.visiveis.length > 0);
  const minimoOptativas = resumo.exigida.optativas;
  const optativasCumpridas =
    minimoOptativas !== null && resumo.optativas.horasAprovadas >= minimoOptativas;
  const totaisDe = (g: (typeof grupos)[number], curto?: boolean) => {
    const n = curto
      ? String(g.visiveis.length)
      : plural(g.visiveis.length, "disciplina", "disciplinas");
    const h =
      g.chave === "optativas" && minimoOptativas !== null
        ? `mínimo de ${horas(minimoOptativas)}`
        : horas(g.visiveis.reduce((s, d) => s + d.cargaHoraria, 0));
    return `${n} · ${h}`;
  };

  const destaques = useMemo(() => {
    const m = new Map<string, DestaqueQuadro>();
    if (!aberta) return m;
    const v = relacoesDaDisciplina(aberta.id, derivadas, relacoes);
    v.antes.forEach((x) => m.set(x.disciplina.id, "antes"));
    v.depois.forEach((x) => m.set(x.disciplina.id, "depois"));
    m.set(aberta.id, "selecionada");
    return m;
  }, [aberta, derivadas, relacoes]);

  const abrirPeloLink = (codigo: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    abrir(codigo);
  };

  const cargaTotal = `${numero(resumo.exigida.total)} h`;
  const contexto = `${contagemPorTipo(resumo.obrigatorias.total, resumo.optativas.total)} · ${cargaTotal}`;
  const faixaMatriz =
    matriz.origem === "escolhida" ? (
      <FaixaEstado
        tom="info"
        acao={
          <BotaoLink variante="terciario" tamanho="compacto" href="/aluno/matriz">
            {matriz.doPerfil ? "Voltar para a minha" : "Voltar para a padrão"}
          </BotaoLink>
        }
      >
        Exibindo {matriz.nome}.{matriz.doPerfil ? ` Sua matriz é ${matriz.doPerfil.nome}.` : ""}
      </FaixaEstado>
    ) : matriz.origem === "padrao" ? (
      <FaixaEstado
        tom="info"
        acao={
          <BotaoLink variante="terciario" tamanho="compacto" href="/aluno/perfil">
            Ir para o perfil
          </BotaoLink>
        }
      >
        Matriz padrão do curso. Escolha a sua no perfil.
      </FaixaEstado>
    ) : null;

  const seletorCelular = (
    <Segmentado
      rotulo="Visualização"
      rotuloOculto
      name="visao-celular"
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

  const semDisciplinas = derivadas.length === 0;
  const desktop = faixa === "desktop" || faixa === "largo";

  const listaCelular = (
    <div className="mz-so-celular">
      <NavegadorPeriodos
        itens={gruposTodos.map((g) => ({
          id: g.chave,
          rotulo: g.curto,
          completo:
            g.chave === "optativas"
              ? optativasCumpridas
              : g.disciplinas.every((d) => d.progresso === "APROVADA"),
          vazio: !grupos.some((x) => x.chave === g.chave),
        }))}
      />
      <div className="mz-matriz-grupos">
        {grupos.map((g) => (
          <section key={g.chave} id={g.chave} aria-labelledby={`${g.chave}-titulo`}>
            <CabecalhoGrupo id={`${g.chave}-titulo`} titulo={g.rotulo} totais={totaisDe(g)} />
            <Lista rotulo={g.rotulo}>
              {g.visiveis.map((d) => (
                <CartaoLinha
                  key={d.id}
                  codigo={d.codigo}
                  nome={d.nome}
                  horas={d.cargaHoraria}
                  cor={d.cor}
                  status={statusDaDisciplina(d)}
                  selecionada={aberta?.id === d.id}
                  href={hrefDe(d.codigo)}
                  aoClicar={() => abrir(d.codigo)}
                  scroll={false}
                />
              ))}
            </Lista>
          </section>
        ))}
      </div>
    </div>
  );

  const quadro = (
    <div className="mz-quadro" role="region" aria-label="Quadro da matriz por período" tabIndex={0}>
      <div className="mz-quadro-colunas">
        {grupos.map((g) => (
          <section key={g.chave} className="mz-quadro-coluna" aria-labelledby={`q-${g.chave}`}>
            <CabecalhoGrupo id={`q-${g.chave}`} titulo={g.rotulo} totais={totaisDe(g, true)} />
            <ul className="mz-quadro-coluna-lista">
              {g.visiveis.map((d) => (
                <li key={d.id}>
                  <CartaoQuadro
                    codigo={d.codigo}
                    nome={d.nome}
                    horas={d.cargaHoraria}
                    cor={d.cor}
                    status={statusDaDisciplina(d)}
                    destaque={destaques.get(d.id)}
                    href={hrefDe(d.codigo)}
                    aoClicar={() => abrir(d.codigo)}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );

  const preRequisitos = (d: DisciplinaComProgresso) => {
    const v = relacoesDaDisciplina(d.id, derivadas, relacoes);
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
        { rotulo: "Status", largura: 150 },
        { rotulo: "Pré-requisitos", largura: 200 },
      ]}
      grupos={grupos.map((g) => ({
        chave: g.chave,
        titulo: g.rotulo,
        totais: totaisDe(g),
        linhas: g.visiveis.map((d) => ({
          chave: d.id,
          selecionada: aberta?.id === d.id,
          celulas: [
            <CelulaCodigo key="c" codigo={d.codigo} cor={d.cor} />,
            <Link
              key="n"
              href={hrefDe(d.codigo)}
              scroll={false}
              className="mz-link mz-forte"
              onClick={abrirPeloLink(d.codigo)}
            >
              {d.nome}
            </Link>,
            horas(d.cargaHoraria),
            d.optativa ? "Optativa" : "Obrigatória",
            <Selo key="s" status={statusDaDisciplina(d)} />,
            <span key="p" className="mz-mono">
              {preRequisitos(d)}
            </span>,
          ],
        })),
      }))}
    />
  );

  const escondidas = mostrarOptativas
    ? 0
    : derivadas.filter((d) => !visivelNaMatriz(d, false) && passaNoFiltro(d, filtro)).length;
  const vazio = vazioDoFiltro(filtro, escondidas);
  const vazioFiltro =
    grupos.length === 0 && !semDisciplinas ? (
      <Vazio
        texto={vazio.texto}
        detalhe={vazio.detalhe}
        acoes={
          <>
            {escondidas ? (
              <Botao variante="secundario" tamanho="compacto" onClick={() => trocarOptativas(true)}>
                Mostrar optativas
              </Botao>
            ) : null}
            <BotaoLink
              variante="secundario"
              tamanho="compacto"
              href={hrefCom("/aluno/matriz", params, { status: null })}
              scroll={false}
            >
              Ver todas
            </BotaoLink>
          </>
        }
      />
    ) : null;

  const relacoesTela =
    faixa === null ? (
      <Esqueleto forma="quadro" />
    ) : (
      <RelacoesMatriz
        disciplinas={derivadas}
        relacoes={relacoes}
        focoCodigo={params.get("foco")}
        aoMudarFoco={(c) => trocarParametros({ foco: c })}
        aoAbrir={abrir}
        hrefDe={hrefDe}
        desktop={desktop}
        seletorVisao={desktop ? seletorDesktop : seletorCelular}
        statusDe={(d) => statusDaDisciplina(d)}
        focoPadrao={focoInicial}
      />
    );

  const cabecalhoAberta = aberta ? tituloDaDisciplina(aberta) : null;
  const detalhe = (painel: boolean) =>
    aberta ? (
      <DetalheDisciplina
        d={aberta}
        todas={derivadas}
        relacoes={relacoes}
        dados={dadosFolha}
        painel={painel}
        hrefDe={hrefDe}
        aoAbrir={abrir}
        aoRegistrar={registrar}
      />
    ) : null;

  const ordemPossivel = useMemo(
    () => ordemPossivelDeCursar(derivadas, relacoes),
    [derivadas, relacoes],
  );
  const porId = new Map(derivadas.map((d) => [d.id, d]));

  return (
    <>
      <BarraSuperior
        raiz
        titulo="Matriz"
        subtitulo={`${matriz.nome} · ${cargaTotal}`}
        acoes={menuCelular}
      />
      <div className="mz-com-painel">
        <div className="mz-com-painel-principal">
          <CabecalhoPagina
            className="mz-so-desktop"
            trilha={[{ rotulo: "Matriz" }]}
            titulo={`Matriz ${matriz.nome}`}
            selo={matriz.status === "ARQUIVADA" ? "arquivada" : undefined}
            contexto={`${matriz.cursoNome} · ${contexto}`}
            acoes={
              <>
                <BotaoLink variante="secundario" icone="upload" href={hrefImportar}>
                  Importar histórico
                </BotaoLink>
                <MenuAcoes titulo="Matriz" itens={itensMenu} />
              </>
            }
          />
          <div className="mz-conteudo mz-matriz-topo">
            {faixaMatriz}
            {semDisciplinas ? (
              <Vazio
                texto="Esta matriz ainda não tem disciplinas."
                detalhe="A coordenação do curso cadastra as disciplinas da matriz. Volte mais tarde."
              />
            ) : (
              <>
                <ProgressoCurso progresso={resumo} />
                {Object.keys(registros).length < 5 ? (
                  <div className="mz-so-celular">
                    <BotaoLink
                      variante="secundario"
                      tamanho="compacto"
                      icone="upload"
                      href={hrefImportar}
                    >
                      Importar histórico
                    </BotaoLink>
                  </div>
                ) : null}
                {visao === "relacoes" ? (
                  relacoesTela
                ) : (
                  <>
                    <div className="mz-matriz-controles">
                      <div className="mz-so-celular">{seletorCelular}</div>
                      <div className="mz-so-desktop">{seletorDesktop}</div>
                      {chips}
                      {caixaOptativas}
                    </div>
                    {vazioFiltro}
                    {grupos.length ? (
                      <div className="mz-so-desktop">{visao === "lista" ? tabela : quadro}</div>
                    ) : null}
                  </>
                )}
              </>
            )}
          </div>
          {visao !== "relacoes" && !semDisciplinas && grupos.length ? listaCelular : null}
        </div>
        {aberta && faixa === "largo" && cabecalhoAberta ? (
          <PainelLateral
            titulo={cabecalhoAberta.titulo}
            sobre={cabecalhoAberta.subtitulo}
            aoFechar={fechar}
            chave={aberta.id}
          >
            {detalhe(true)}
          </PainelLateral>
        ) : null}
      </div>

      <Folha
        aberta={Boolean(aberta && cabecalhoAberta && faixa !== null && faixa !== "largo")}
        aoFechar={fechar}
        aoVoltar={pilha.length ? voltarFolha : undefined}
        titulo={cabecalhoAberta?.titulo ?? ""}
        subtitulo={cabecalhoAberta?.subtitulo}
        altura="cheia"
        historico={false}
      >
        {detalhe(false)}
      </Folha>

      <Folha
        aberta={legenda}
        aoFechar={() => setLegenda(false)}
        titulo="Legenda de status"
        altura="auto"
      >
        <p className="mz-texto-secundario">
          Pode cursar e Bloqueada são calculados pelos pré-requisitos; os outros vêm do seu
          histórico.
        </p>
        <Lista rotulo="Status">
          {LEGENDA.map((x) => (
            <div key={x.status} className="mz-legenda-status">
              <Selo status={x.status} />
              <span>{x.texto}</span>
            </div>
          ))}
        </Lista>
        <p className="mz-texto-secundario">
          Pré-requisito recomendado não bloqueia. Co-requisito vale se estiver em curso.
        </p>
      </Folha>

      <Folha
        aberta={outra}
        aoFechar={() => setOutra(false)}
        titulo="Ver outra matriz do curso"
        altura="auto"
      >
        <Lista rotulo="Matrizes do curso">
          {matrizes.map((m) => (
            <LinhaLista
              key={m.id}
              titulo={m.nome}
              meta={`${m.id === matriz.doPerfil?.id ? "Sua matriz · " : ""}${m.status === "ARQUIVADA" ? "Arquivada" : "Publicada"} · Início em ${m.anoInicio}`}
              atual={m.id === matriz.id}
              chevron
              aoClicar={() => {
                depoisDeOutra(() =>
                  push(
                    m.id === matriz.doPerfil?.id ? "/aluno/matriz" : `/aluno/matriz?matriz=${m.id}`,
                  ),
                );
                setOutra(false);
              }}
            />
          ))}
        </Lista>
      </Folha>

      <Folha
        aberta={ordem}
        aoFechar={() => setOrdem(false)}
        titulo="Ordem possível de cursar"
        altura="cheia"
      >
        <p className="mz-texto-secundario">
          Uma ordem que respeita os pré-requisitos obrigatórios, a partir do próximo semestre.
          {ordemPossivel.cursandoSupostas
            ? ` ${ordemPossivel.cursandoSupostas === 1 ? "A disciplina que você está cursando conta" : `As ${ordemPossivel.cursandoSupostas} disciplinas que você está cursando contam`} como aprovada${ordemPossivel.cursandoSupostas === 1 ? "" : "s"}.`
            : ""}{" "}
          Optativas ficam de fora.
        </p>
        {ordemPossivel.semestres.length === 0 ? (
          <Vazio texto="Todas as obrigatórias estão aprovadas ou em curso." />
        ) : (
          ordemPossivel.semestres.map((ids, i) => {
            const lista = ids
              .map((id) => porId.get(id))
              .filter((d): d is DisciplinaComProgresso => Boolean(d));
            return (
              <section key={i} className="mz-secao" aria-label={`${i + 1}º semestre`}>
                <CabecalhoGrupo
                  titulo={`${i + 1}º semestre`}
                  totais={`${plural(lista.length, "disciplina", "disciplinas")} · ${horas(lista.reduce((s, d) => s + d.cargaHoraria, 0))}`}
                  nivel={3}
                />
                <Lista rotulo={`${i + 1}º semestre`}>
                  {lista.map((d) => (
                    <CartaoLinha
                      key={d.id}
                      codigo={d.codigo}
                      nome={d.nome}
                      horas={d.cargaHoraria}
                      cor={d.cor}
                      status={statusDaDisciplina(d)}
                      aoClicar={() => {
                        depoisDeOrdem(() => abrir(d.codigo));
                        setOrdem(false);
                      }}
                    />
                  ))}
                </Lista>
              </section>
            );
          })
        )}
      </Folha>
    </>
  );
}
