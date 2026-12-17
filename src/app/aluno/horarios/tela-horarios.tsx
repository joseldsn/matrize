"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent } from "react";

import { Agenda, SeletorDias, SemanaEmLista, type BlocoAgenda, type DiaOuSemana } from "@/components/ds/agenda";
import { Icone, Selo } from "@/components/ds/base";
import { Botao, BotaoLink } from "@/components/ds/botao";
import { BotaoFlutuante } from "@/components/ds/botao-flutuante";
import { DialogoConsequencia, useDepoisDeFechar, useDesktop } from "@/components/ds/camadas";
import { Busca, Segmentado } from "@/components/ds/campos";
import { CabecalhoGrupo, Chip, LinhaChips } from "@/components/ds/listas";
import { MenuAcoes, type ItemMenu } from "@/components/ds/menu";
import { Abas, CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior, NavegadorPeriodos } from "@/components/ds/navegacao-cliente";
import { Aviso, FaixaEstado, IndicadorSalvamento, Vazio } from "@/components/ds/retorno";
import { horasDaGrade } from "@/components/ds/util";
import { plural } from "@/lib/contagem";
import { useRecarregar } from "@/lib/use-recarregar";
import { useNavegar } from "@/lib/use-transicao-vigiada";
import type { DisciplinaSemOferta } from "@/modules/aluno/horarios";
import { cartoesSoDeEquivalentes, contagemDosChips, turmasDoGrupo } from "@/modules/aluno/lista-turmas";
import {
  CHAVE_ANTERIORES,
  acaoDaOferta,
  agruparPorDisciplina,
  agruparPorPeriodoRecomendado,
  anterioresNoTopo,
  cabeNaSemana,
  casaBusca,
  noLugarDaOrigem,
  notaDasPendentes,
  possoCursar,
  type GrupoPorPeriodo,
} from "@/modules/aluno/ofertas";
import {
  ondeMaisCursar,
  resumoDasSaidas,
  saidasDoConflito,
  type OpcaoEquivalente,
  type SaidaDoConflito,
} from "@/modules/aluno/onde-mais-cursar";
import {
  blocosDaPrevia,
  candidataDaOferta,
  candidataEquivalente,
  efeitoDaPrevia,
  foraDasHoras,
  textoDaPrevia,
  type OfertaDaPrevia,
  type Previa,
} from "@/modules/aluno/previa";
import { NO_TURNO, ROTULO_TURNO, TURNOS, lerTurno, montarQuadro, noTurno, turnoDe, turnoPadrao, type Turno } from "@/modules/aluno/quadro";
import {
  DIAS_SEMANA,
  DIA_LONGO,
  agruparConflitos,
  atalhosDaSemana,
  avisoDoMaximoSemestral,
  codigoCoberto,
  conflitoComSemana,
  disciplinaCoberta,
  faixasDoDia,
  minutos,
  montarSemana,
  nomesDoConflito,
  quandoDoConflito,
  resumoDaSemana,
  tituloDoConflito,
  type BlocoOuGrupo,
  type ConflitoSemana,
  type Dia,
  type TurmaDaSemana,
} from "@/modules/aluno/semana";
import {
  candidataNoLugar,
  casaBuscaEquivalente,
  equivalenteCabe,
  turmasEquivalentes,
  type TurmaEquivalenteNaLista,
} from "@/modules/aluno/turmas-equivalentes";

import { trocarParametros } from "../status-aluno";
import { CartaoTurmas, type FormaCartao } from "./cartao-turmas";
import { FilasProvider } from "./fila-turma";
import { FolhaContexto, FolhaLegendaHorarios, FolhaSemana, type EstadoFolhaSemana } from "./folhas-horarios";
import { ListaOfertas, type GrupoDisciplina } from "./lista-ofertas";
import {
  comoTurma,
  hrefOfertas,
  hrefSemana,
  parametrosDosFiltros,
  type FiltroOfertas,
  type ItemOferta,
  type OfertaAluno,
  type PropsTelaHorarios,
  type VistaOfertas,
} from "./modelo";
import type { TurmaOferta } from "./onde-mais-cursar";
import { BarraDaTurma, ID_BARRA, QuadroOfertas, type OfertaDoQuadro, type SelecaoQuadro } from "./quadro-ofertas";
import { RemocoesDoConflito, SaidaRapida, SaidasConflito, SecaoConflitoCelular, VoltarAsOfertas } from "./saidas-conflito";
import { AtalhosDaSemana, BlocoConflito, ID_TITULO_SEMANA, LinhaConflito, SemanaFixa, paraAgenda, usePrevia } from "./semana-fixa";
import { EquivalenciasCombinadas, TurmasEquivalentes } from "./turmas-equivalentes";
import { useSemana } from "./use-semana";

const ID_BLOCO = "conflito-bloco-titulo";
const ID_LINHA = "conflito-linha-titulo";
const ID_OFERTAS = "ofertas-titulo";
const ID_SAIDAS = "saidas-titulo";
const ID_VOLTAR = "saidas-voltar";
const idConflitoCelular = (i: number) => `conflito-celular-${i}`;

const naDiaDa = (d: Dia) => (d === "Sáb" ? "no sábado" : `na ${DIA_LONGO[d].toLowerCase()}`);

type DestinoFoco = { tipo: "bloco" } | { tipo: "saidas" } | { tipo: "celular"; indice: number };

const disciplinasDe = (c: Pick<ConflitoSemana, "turmas">) => c.turmas.map(disciplinaCoberta);
const acharConflito = (conflitos: readonly ConflitoSemana[], disciplinas: readonly string[] | null) =>
  disciplinas ? conflitos.find((c) => c.turmas.filter((t) => disciplinas.includes(disciplinaCoberta(t))).length >= 2) : undefined;

const chaveDoPeriodo = (p: number) => (p > 0 ? `periodo-${p}` : "outras");
const chaveDasSecoes = (busca: string, semConflito: boolean, turno: Turno | null, filtro: FiltroOfertas) =>
  [busca.trim(), semConflito ? "1" : "", turno ?? "", filtro].join("|");
const chaveDaSaida = (s: SaidaDoConflito<TurmaOferta>) =>
  `${s.de.ofertaId}-${s.tipo === "turma" ? s.alternativa.oferta.id : s.opcao.turma.id}`;

function focar(ids: readonly string[], bloco: ScrollLogicalPosition = "nearest") {
  const el = ids.map((id) => document.getElementById(id)).find((e): e is HTMLElement => Boolean(e?.getClientRects().length));
  if (!el) return false;
  if (!el.hasAttribute("tabindex") && !el.matches("a[href], button, input, select, textarea")) el.tabIndex = -1;
  el.scrollIntoView({ block: bloco });
  el.focus({ preventScroll: true });
  return true;
}

function alturaDaHora(vista: { inicio: string; fim: string }) {
  const horas = (minutos(vista.fim) - minutos(vista.inicio)) / 60;
  return horas <= 6 ? 48 : Math.max(24, Math.floor((48 * 6) / horas));
}

export function TelaHorarios({
  aba,
  dados,
  busca: buscaInicial,
  filtro: filtroInicial,
  vista: vistaInicial,
  turno: turnoInicial,
  semConflito: semConflitoInicial,
  hoje,
  abrirConflitos,
}: PropsTelaHorarios) {
  const { push } = useNavegar();
  const desktop = useDesktop();
  const recarregar = useRecarregar();
  const acoes = useSemana(dados);
  const { curso, periodo, todos, cursos, situacao, lugarDe } = dados;
  const publicado = periodo?.status === "PUBLICADO";
  const temMatriz = Object.keys(situacao).length > 0;
  const { previa: previaPedida, previsor } = usePrevia(desktop === true && publicado);

  const [busca, setBusca] = useState(buscaInicial);
  const [filtro, setFiltro] = useState<FiltroOfertas>(filtroInicial);
  const [vista, setVista] = useState<VistaOfertas>(vistaInicial);
  const [turno, setTurno] = useState<Turno | null>(turnoInicial);
  const [semConflito, setSemConflito] = useState(semConflitoInicial);
  const [dia, setDia] = useState<DiaOuSemana>("Semana");
  const [folha, setFolha] = useState<EstadoFolhaSemana | null>(null);
  const [contexto, setContexto] = useState(false);
  const [legenda, setLegenda] = useState(false);
  const [limpar, setLimpar] = useState(false);
  const [anuncio, setAnuncio] = useState("");
  const depoisDoContexto = useDepoisDeFechar(contexto);
  const [conflitoSel, setConflitoSel] = useState<string[] | null>(null);
  const [saidasDe, setSaidasDe] = useState<{ disciplinas: string[]; titulo: string } | null>(null);
  const [selQuadro, setSelQuadro] = useState<SelecaoQuadro | null>(null);
  const [abertasCelular, setAbertasCelular] = useState<ReadonlySet<string>>(() => new Set());
  const [destaque, setDestaque] = useState<string | null>(null);
  const [focoDepois, setFocoDepois] = useState<{ ids: readonly string[]; bloco: ScrollLogicalPosition; vez: number } | null>(null);
  const [focoPendente, setFocoPendente] = useState<{ alvo: DestinoFoco; antes: TurmaDaSemana[] } | null>(null);
  const [periodoVisto, setPeriodoVisto] = useState(periodo?.id ?? null);
  if (periodoVisto !== (periodo?.id ?? null)) {
    setPeriodoVisto(periodo?.id ?? null);
    setConflitoSel(null);
    setSaidasDe(null);
    setSelQuadro(null);
    setAbertasCelular(new Set());
  }

  const semana = useMemo(() => montarSemana(dados.semana), [dados.semana]);
  const blocosReais = useMemo(() => agruparConflitos(semana.blocos), [semana.blocos]);
  const atalhos = useMemo(() => atalhosDaSemana(semana.turmas, semana.blocos), [semana.turmas, semana.blocos]);
  const filtroEfetivo: FiltroOfertas = temMatriz ? filtro : "todas";
  const semConflitoEfetivo = semConflito && publicado;
  const vistaEfetiva: VistaOfertas = periodo && !todos ? vista : "lista";
  const turnoQuadro = turno ?? turnoPadrao(dados.semana, dados.ofertas);
  const turnoDesktop = vistaEfetiva === "quadro" ? turnoQuadro : turno;
  const nConflitos = semana.conflitos.length;

  const itens = useMemo<ItemOferta[]>(
    () =>
      dados.ofertas.map((o) => {
        const t = noLugarDaOrigem(comoTurma(o), lugarDe);
        return {
          o,
          progresso: situacao[o.disciplina.codigo],
          acao: acaoDaOferta(t, dados.semana, publicado),
          conflito: publicado ? conflitoComSemana(t, dados.semana) : null,
        };
      }),
    [dados.ofertas, dados.semana, lugarDe, situacao, publicado],
  );
  const turmasOfertas = useMemo(() => dados.ofertas.map((o) => noLugarDaOrigem(comoTurma(o), lugarDe)), [dados.ofertas, lugarDe]);
  const porId = useMemo(() => new Map(dados.ofertas.map((o) => [o.id, o])), [dados.ofertas]);
  const ondeDe = (t: TurmaDaSemana) =>
    periodo && publicado && t.disponivel
      ? ondeMaisCursar({ atual: t, semana: dados.semana, ofertas: turmasOfertas, dados: dados.ondeMaisCursar, periodo, situacao })
      : null;

  const daLista = useMemo(
    () =>
      periodo && dados.disciplinasDaMatriz.length
        ? turmasEquivalentes({ origens: dados.disciplinasDaMatriz, dados: dados.ondeMaisCursar, periodo, semana: dados.semana, situacao })
        : { turmas: [], outras: {} },
    [periodo, dados.disciplinasDaMatriz, dados.ondeMaisCursar, dados.semana, situacao],
  );
  const daMatrizPorId = useMemo(() => new Map(dados.disciplinasDaMatriz.map((d) => [d.id, d])), [dados.disciplinasDaMatriz]);
  const comLugar = useCallback(
    (o: OfertaAluno): OfertaAluno & Pick<OfertaDaPrevia, "valeComo"> => {
      const id = lugarDe[o.disciplina.id];
      const origem = id ? daMatrizPorId.get(id) : undefined;
      return origem ? { ...o, valeComo: { id: origem.id, codigo: origem.codigo, nome: origem.nome } } : o;
    },
    [daMatrizPorId, lugarDe],
  );
  const comTurmaNaOferta = useMemo(() => new Set(dados.ofertas.map((o) => o.disciplina.id)), [dados.ofertas]);
  const pendentes = useMemo(() => new Set(dados.pendentes?.estado === "ok" ? dados.pendentes.pendentes : []), [dados.pendentes]);
  const pendente = (disciplinaId: string) => pendentes.has(lugarDe[disciplinaId] ?? disciplinaId);
  const anterior = (d: GrupoDisciplina) => pendente(d.disciplinaId);

  const daBusca = itens.filter((x) =>
    casaBusca({ codigo: x.o.disciplina.codigo, nome: x.o.disciplina.nome, professor: x.o.professor }, busca),
  );
  const equivalentesDaBusca = daLista.turmas.filter((e) => casaBuscaEquivalente(e, busca));
  const semOfertaDaBusca = todos ? [] : dados.semOferta.filter((d) => casaBusca(d, busca));
  const filtrar = (t: Turno | null, comEquivalentes = true) => {
    const base = daBusca.filter((x) => !t || noTurno(x.o.horarios, t));
    const possiveis = base.filter((x) => possoCursar(x.progresso));
    const doFiltro = filtroEfetivo === "todas" ? base : possiveis;
    const livres = publicado ? doFiltro.filter((x) => cabeNaSemana(noLugarDaOrigem(comoTurma(x.o), lugarDe), dados.semana)) : [];
    const eqBase = comEquivalentes ? equivalentesDaBusca.filter((e) => !t || noTurno(e.turma.horarios, t)) : [];
    const eqPossiveis = eqBase.filter((e) => possoCursar(e.progresso));
    const eqDoFiltro = filtroEfetivo === "todas" ? eqBase : eqPossiveis;
    const eqLivres = publicado ? eqDoFiltro.filter(equivalenteCabe) : [];
    return {
      lista: semConflitoEfetivo ? livres : doFiltro,
      equivalentes: semConflitoEfetivo ? eqLivres : eqDoFiltro,
      sem: filtroEfetivo === "todas" && !t && !semConflitoEfetivo ? semOfertaDaBusca : [],
      contagem: contagemDosChips(
        { base, possiveis, livres },
        { base: eqBase, possiveis: eqPossiveis, livres: eqLivres },
        t ? [] : semOfertaDaBusca,
      ),
    };
  };
  const semTurno = filtrar(null);
  const noDesktop = turnoDesktop ? filtrar(turnoDesktop, vistaEfetiva !== "quadro") : semTurno;

  const chaveDaDisciplina = (o: OfertaAluno) => (todos ? `${o.disciplina.id}-${o.periodo.id}` : o.disciplina.id);
  const ordem = (a: ItemOferta, b: ItemOferta) =>
    a.o.disciplina.codigo.localeCompare(b.o.disciplina.codigo, "pt-BR") ||
    b.o.periodo.nome.localeCompare(a.o.periodo.nome, "pt-BR") ||
    a.o.turma.localeCompare(b.o.turma, "pt-BR");
  const agrupar = (lista: readonly ItemOferta[], sem: readonly DisciplinaSemOferta[], equivalentes: readonly TurmaEquivalenteNaLista[]) => {
    const porOrigem = new Map(agruparPorDisciplina(equivalentes, (e) => e.origem.id).map((g) => [g.chave, g.itens]));
    const comTurma = agruparPorDisciplina([...lista].sort(ordem), (x) => chaveDaDisciplina(x.o)).map<GrupoDisciplina>((g) => {
      const o = g.itens[0]!.o;
      return {
        chave: g.chave,
        disciplinaId: o.disciplina.id,
        codigo: o.disciplina.codigo,
        periodo: o.disciplina.periodo,
        itens: g.itens,
        equivalentes: todos ? undefined : porOrigem.get(o.disciplina.id),
        periodoNome: todos ? o.periodo.nome : null,
      };
    });
    const soEquivalentes: GrupoDisciplina[] = cartoesSoDeEquivalentes(porOrigem, {
      comCartao: new Set(comTurma.map((g) => g.disciplinaId)),
      daMatriz: daMatrizPorId,
      comTurmaNaOferta,
    });
    const comEquivalente = new Set(soEquivalentes.map((g) => g.disciplinaId));
    return anterioresNoTopo(
      agruparPorPeriodoRecomendado(
        [
          ...comTurma,
          ...soEquivalentes,
          ...sem
            .filter((d) => !comEquivalente.has(d.id))
            .map<GrupoDisciplina>((d) => ({
              chave: `sem-${d.id}`,
              disciplinaId: d.id,
              codigo: d.codigo,
              periodo: d.periodo,
              itens: [],
              sem: d,
              periodoNome: null,
            })),
        ].sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR")),
        (d) => d.periodo,
      ),
      anterior,
    );
  };
  const gruposCelular = agrupar(semTurno.lista, semTurno.sem, semTurno.equivalentes);
  const gruposDesktop = agrupar(noDesktop.lista, noDesktop.sem, noDesktop.equivalentes);
  const gruposTodos = agrupar(itens, todos ? [] : dados.semOferta, daLista.turmas);
  const grupoDaDisciplina = (disciplinaId: string): GrupoDisciplina | null => {
    const lista = itens.filter((x) => x.o.disciplina.id === disciplinaId).sort(ordem);
    const o = lista[0]?.o;
    return o
      ? { chave: disciplinaId, disciplinaId, codigo: o.disciplina.codigo, periodo: o.disciplina.periodo, itens: lista, periodoNome: null }
      : null;
  };

  const chaveSecoes = chaveDasSecoes(busca, semConflitoEfetivo, turno, filtroEfetivo);
  const [secoes, setSecoes] = useState(() => ({
    chave: chaveSecoes,
    alternadas: new Set<string>() as ReadonlySet<string>,
    forcada: null as string | null,
  }));
  if (secoes.chave !== chaveSecoes) setSecoes({ chave: chaveSecoes, alternadas: new Set(), forcada: null });
  const comFiltro = Boolean(busca.trim()) || semConflitoEfetivo || turno !== null;
  const maior = comFiltro
    ? null
    : gruposDesktop.reduce<GrupoPorPeriodo<GrupoDisciplina> | null>((m, g) => (!m || turmasDoGrupo(g) > turmasDoGrupo(m) ? g : m), null);
  const padraoAberta = (chave: string) => comFiltro || chave === maior?.chave || chave === CHAVE_ANTERIORES;
  const secaoAberta = (chave: string) => secoes.forcada === chave || padraoAberta(chave) !== secoes.alternadas.has(chave);
  const alternarSecao = (chave: string) => {
    const fica = !secaoAberta(chave);
    setSecoes((s) => {
      const alternadas = new Set(s.alternadas);
      if (padraoAberta(chave) !== fica) alternadas.add(chave);
      else alternadas.delete(chave);
      return { ...s, alternadas, forcada: s.forcada === chave ? null : s.forcada };
    });
  };

  const mudarBusca = (v: string) => {
    setBusca(v);
    trocarParametros({ busca: v.trim() ? v : null });
  };
  const mudarFiltro = (f: FiltroOfertas) => {
    setFiltro(f);
    trocarParametros({ ver: f === "todas" ? "todas" : null });
  };
  const mudarSemConflito = (v: boolean) => {
    setSemConflito(v);
    trocarParametros({ semconflito: v ? "1" : null });
  };
  const mudarTurno = (t: Turno | null) => {
    setTurno(t);
    trocarParametros({ turno: t });
  };
  const mudarVista = (v: VistaOfertas) => {
    setVista(v);
    setSelQuadro(null);
    trocarParametros({ vista: v === "quadro" ? "quadro" : null });
  };
  const filtrosNoEndereco = () => parametrosDosFiltros({ busca, filtro: filtroEfetivo, vista, turno, semConflito });

  const levarFoco = (ids: readonly string[], bloco: ScrollLogicalPosition = "nearest") =>
    setFocoDepois((f) => ({ ids, bloco, vez: (f?.vez ?? 0) + 1 }));
  useEffect(() => {
    if (focoDepois) focar(focoDepois.ids, focoDepois.bloco);
  }, [focoDepois]);

  const diaAtual = dia === "Semana" ? null : dia;
  const diasDaLista = (diaAtual ? [diaAtual] : DIAS_SEMANA)
    .map((d) => ({ dia: d, faixas: faixasDoDia(semana.blocos, d) }))
    .filter((d) => d.faixas.length > 0);
  const conflitosCelular = semana.conflitos.filter((c) => !diaAtual || c.janelas.some((j) => j.dia === diaAtual));
  const primeiroDia = diasDaLista[0] ? `semana-${DIAS_SEMANA.indexOf(diasDaLista[0].dia)}` : null;

  const conflitoBloco = acharConflito(semana.conflitos, conflitoSel) ?? semana.conflitos[0];
  const iBloco = conflitoBloco ? semana.conflitos.indexOf(conflitoBloco) : -1;
  const conflitoDasSaidas = saidasDe ? acharConflito(semana.conflitos, saidasDe.disciplinas) : undefined;

  const temConflitoNasSaidas = Boolean(conflitoDasSaidas);
  const nCelular = conflitosCelular.length;
  useEffect(() => {
    if (!focoPendente || focoPendente.antes === dados.semana) return;
    const { alvo } = focoPendente;
    setFocoPendente(null);
    if (alvo.tipo === "bloco") {
      if (nConflitos) focar([ID_BLOCO, ID_LINHA]);
      else {
        focar([ID_TITULO_SEMANA]);
        setAnuncio("Conflito resolvido.");
      }
    } else if (alvo.tipo === "saidas") {
      if (temConflitoNasSaidas) focar([ID_SAIDAS], "start");
      else {
        focar([ID_VOLTAR]);
        setAnuncio("Conflito resolvido.");
      }
    } else if (nCelular) {
      focar([`${idConflitoCelular(Math.min(alvo.indice, nCelular - 1))}-titulo`], "start");
    } else {
      if (primeiroDia) focar([primeiroDia], "start");
      setAnuncio("Conflito resolvido.");
    }
  }, [dados.semana, focoPendente, nConflitos, temConflitoNasSaidas, nCelular, primeiroDia]);

  const chegou = useRef(false);
  useEffect(() => {
    if (chegou.current) return;
    chegou.current = true;
    if (!abrirConflitos) return;
    trocarParametros({ conflitos: null });
    if (nConflitos && !focar([ID_BLOCO, ID_LINHA])) focar([`${idConflitoCelular(0)}-titulo`], "start");
  }, [abrirConflitos, nConflitos]);

  const naSemana = (ofertaId: string) => dados.semana.some((t) => t.ofertaId === ofertaId);
  const previa =
    previaPedida &&
    (!("sai" in previaPedida) || naSemana(previaPedida.sai.ofertaId)) &&
    (!("entra" in previaPedida) || !naSemana(previaPedida.entra.ofertaId))
      ? previaPedida
      : null;
  const grade = horasDaGrade(semana.blocos);
  const universo = useMemo(
    () => itens.filter((x) => filtroEfetivo === "todas" || possoCursar(x.progresso)).map((x) => comLugar(x.o)),
    [itens, filtroEfetivo, comLugar],
  );
  const efeito = previa ? efeitoDaPrevia({ semana: dados.semana, previa, universo }) : null;
  const textoPrevia =
    previa && efeito
      ? textoDaPrevia(previa, efeito, {
          foraDaVista: previa.tipo !== "remover" && semana.turmas.length > 0 && foraDasHoras(previa.entra.horarios, grade),
        })
      : null;
  const entra = previa && previa.tipo !== "remover" ? previa.entra.ofertaId : null;
  const blocosVista: BlocoOuGrupo[] = previa ? blocosDaPrevia(dados.semana, previa) : blocosReais;
  const porChave = new Map(blocosReais.map((b) => [b.chave, b]));
  const diasAgenda = blocosVista.some((b) => b.dia === "Sáb") ? DIAS_SEMANA : DIAS_SEMANA.filter((d) => d !== "Sáb");

  const agir = async (fazer: () => Promise<boolean>, destino?: DestinoFoco) => {
    previsor?.soltar();
    const antes = dados.semana;
    if ((await fazer()) && destino) setFocoPendente({ alvo: destino, antes });
  };
  const daSemana = (vinculoId: string) => dados.semana.find((t) => t.vinculoId === vinculoId);
  const previaDaOferta = (x: ItemOferta): Previa | null => {
    const a = x.acao;
    if (!a) return null;
    if (a.tipo === "adicionar") return { tipo: "adicionar", entra: candidataDaOferta(comLugar(x.o)) };
    const sai = daSemana(a.vinculoId);
    if (!sai) return null;
    return a.tipo === "remover" ? { tipo: "remover", sai } : { tipo: "trocar", sai, entra: candidataDaOferta(comLugar(x.o)) };
  };
  const gatilhos = (forma: FormaCartao, p: Previa | null) => (forma === "linha" && previsor && p ? previsor.gatilhos(p) : {});
  const tamanhoDa = (forma: FormaCartao) => (forma === "linha" ? ("compacto" as const) : undefined);

  const botaoDaTurma = (x: ItemOferta, forma: FormaCartao, destino?: DestinoFoco) => {
    const a = x.acao;
    if (!a) return null;
    const { codigo } = x.o.disciplina;
    const comum = {
      variante: "secundario" as const,
      tamanho: tamanhoDa(forma),
      carregando: acoes.pendentes.has(x.o.id),
      ...gatilhos(forma, previaDaOferta(x)),
    };
    if (a.tipo === "remover") {
      return (
        <Botao
          {...comum}
          aria-label={`Remover ${codigo} Turma ${x.o.turma} da semana`}
          onClick={() => void agir(() => acoes.remover(x.o.id, a.vinculoId), destino)}
        >
          Remover
        </Botao>
      );
    }
    if (a.tipo === "trocar") {
      return (
        <Botao
          {...comum}
          icone="arrow-right-arrow-left"
          aria-label={`Trocar para a turma ${x.o.turma} de ${codigo}`}
          onClick={() =>
            void agir(
              () => acoes.trocar({ vinculoId: a.vinculoId, ofertaId: x.o.id, texto: `Trocada para a turma ${x.o.turma}.` }),
              destino,
            )
          }
        >
          Trocar
        </Botao>
      );
    }
    return (
      <Botao
        {...comum}
        icone="plus"
        aria-label={`Adicionar ${codigo} Turma ${x.o.turma}`}
        onClick={() => void agir(() => acoes.adicionar(x.o.id, x.conflito, { periodoLetivoId: x.o.periodo.id }))}
      >
        Adicionar
      </Botao>
    );
  };
  const previaDaEquivalente = (t: TurmaEquivalenteNaLista): Previa | null => {
    const a = t.acao;
    if (a.tipo === "adicionar") return { tipo: "adicionar", entra: candidataNoLugar(t) };
    const sai = daSemana(a.vinculoId);
    if (!sai) return null;
    return a.tipo === "remover" ? { tipo: "remover", sai } : { tipo: "trocar", sai, entra: candidataNoLugar(t) };
  };
  const botaoDaEquivalente = (t: TurmaEquivalenteNaLista, forma: FormaCartao, destino?: DestinoFoco) => {
    if (!publicado || !periodo) return null;
    const a = t.acao;
    const qual = `${t.disciplina.codigo}, turma ${t.turma.turma}`;
    const comum = {
      variante: "secundario" as const,
      tamanho: tamanhoDa(forma),
      carregando: acoes.pendentes.has(t.turma.id),
      ...gatilhos(forma, previaDaEquivalente(t)),
    };
    if (a.tipo === "remover") {
      return (
        <Botao
          {...comum}
          aria-label={`Remover ${qual} da semana`}
          onClick={() => void agir(() => acoes.remover(t.turma.id, a.vinculoId), destino)}
        >
          Remover
        </Botao>
      );
    }
    if (a.tipo === "trocar") {
      return (
        <Botao
          {...comum}
          icone="arrow-right-arrow-left"
          aria-label={`Trocar ${t.origem.codigo} por ${qual}`}
          onClick={() =>
            void agir(
              () =>
                acoes.trocar({
                  vinculoId: a.vinculoId,
                  ofertaId: t.turma.id,
                  equivalenciaId: t.equivalenciaId,
                  texto: `Trocada por ${qual}.`,
                }),
              destino,
            )
          }
        >
          Trocar
        </Botao>
      );
    }
    return (
      <Botao
        {...comum}
        icone="plus"
        aria-label={`Adicionar ${qual} no lugar de ${t.origem.codigo}`}
        onClick={() =>
          void agir(() => acoes.adicionar(t.turma.id, t.conflito, { periodoLetivoId: periodo.id, equivalenciaId: t.equivalenciaId }))
        }
      >
        Adicionar
      </Botao>
    );
  };
  const botaoTrocarTurma = (de: TurmaDaSemana, o: OfertaAluno, forma: FormaCartao, destino: DestinoFoco) => (
    <Botao
      variante="secundario"
      tamanho={tamanhoDa(forma)}
      icone="arrow-right-arrow-left"
      carregando={acoes.pendentes.has(o.id)}
      aria-label={`Trocar para a turma ${o.turma} de ${o.disciplina.codigo}`}
      {...gatilhos(forma, { tipo: "trocar", sai: de, entra: candidataDaOferta(comLugar(o)) })}
      onClick={() =>
        void agir(() => acoes.trocar({ vinculoId: de.vinculoId, ofertaId: o.id, texto: `Trocada para a turma ${o.turma}.` }), destino)
      }
    >
      Trocar
    </Botao>
  );
  const botaoTrocarEquivalente = (op: OpcaoEquivalente, de: TurmaDaSemana, forma: FormaCartao, destino: DestinoFoco) => (
    <Botao
      variante="secundario"
      tamanho={tamanhoDa(forma)}
      icone="arrow-right-arrow-left"
      carregando={acoes.pendentes.has(op.turma.id)}
      aria-label={`Trocar ${codigoCoberto(de)} por ${op.disciplina.codigo}, turma ${op.turma.turma}`}
      {...gatilhos(forma, { tipo: "trocar", sai: de, entra: candidataEquivalente(op, de) })}
      onClick={() =>
        void agir(
          () =>
            acoes.trocar({
              vinculoId: de.vinculoId,
              ofertaId: op.turma.id,
              equivalenciaId: op.equivalenciaId,
              texto: `Trocada por ${op.disciplina.codigo}, turma ${op.turma.turma}.`,
            }),
          destino,
        )
      }
    >
      Trocar
    </Botao>
  );
  const botaoDaSaida = (s: SaidaDoConflito<TurmaOferta>, forma: FormaCartao, destino: DestinoFoco) => {
    if (s.tipo === "equivalente") return botaoTrocarEquivalente(s.opcao, s.de, forma, destino);
    const o = porId.get(s.alternativa.oferta.id);
    return o ? botaoTrocarTurma(s.de, o, forma, destino) : null;
  };
  const botaoRemoverDoConflito = (t: TurmaDaSemana, forma: FormaCartao, destino: DestinoFoco) => (
    <Botao
      variante="secundario"
      tamanho={tamanhoDa(forma)}
      carregando={acoes.pendentes.has(t.ofertaId)}
      aria-label={`Remover ${t.codigo} Turma ${t.turma} da semana`}
      {...gatilhos(forma, { tipo: "remover", sai: t })}
      onClick={() => void agir(() => acoes.remover(t.ofertaId, t.vinculoId), destino)}
    >
      Remover
    </Botao>
  );
  const remocoes = (c: ConflitoSemana, depoisDeSaidas: boolean, forma: FormaCartao, destino: DestinoFoco) => (
    <RemocoesDoConflito turmas={c.turmas} depoisDeSaidas={depoisDeSaidas} botao={(t) => botaoRemoverDoConflito(t, forma, destino)} />
  );
  const saidasRapidas = (lista: ReadonlyArray<SaidaDoConflito<TurmaOferta>>, forma: FormaCartao, destino: DestinoFoco) =>
    lista.length ? (
      <ul className="mz-saidas-rapidas">
        {lista.map((s) => (
          <SaidaRapida key={chaveDaSaida(s)} saida={s} porId={porId} botao={botaoDaSaida(s, forma, destino)} />
        ))}
      </ul>
    ) : null;

  const naMatriz = (codigo: string) => codigo in situacao && !(codigo in dados.valeComo);
  const hrefDisciplina = (codigo: string) => {
    const alvo = dados.valeComo[codigo]?.origem ?? (naMatriz(codigo) ? codigo : null);
    return alvo ? `/aluno/matriz?disciplina=${encodeURIComponent(alvo)}` : undefined;
  };
  const foraDaMatriz = (codigo: string) => temMatriz && !(codigo in situacao);
  const combinadasDe = (d: GrupoDisciplina) => (d.sem ? 0 : (daLista.outras[d.disciplinaId] ?? 0));
  const soCombinadas = (d: GrupoDisciplina, destino: DestinoFoco | undefined) =>
    !destino && !d.equivalentes?.length && combinadasDe(d) ? <EquivalenciasCombinadas codigo={d.codigo} outras={combinadasDe(d)} /> : null;
  const cartao = (d: GrupoDisciplina, forma: FormaCartao, nivel: 3 | 4, extra: { id?: string; destino?: DestinoFoco } = {}) => (
    <CartaoTurmas
      key={d.chave}
      itens={d.itens}
      sem={d.sem}
      semTurmaPropria={d.semTurmaPropria}
      turmasFiltradas={d.turmasFiltradas}
      semProgresso={d.sem ? situacao[d.sem.codigo] : d.semTurmaPropria ? situacao[d.semTurmaPropria.codigo] : undefined}
      deAnterior={anterior(d)}
      equivalentes={
        d.equivalentes?.length ? (
          <TurmasEquivalentes
            codigo={d.codigo}
            lista={d.equivalentes}
            outras={combinadasDe(d)}
            forma={forma}
            publicado={publicado}
            botao={(t) => botaoDaEquivalente(t, forma, extra.destino)}
          />
        ) : null
      }
      combinadas={soCombinadas(d, extra.destino)}
      valeComo={dados.valeComo[d.codigo]?.texto}
      requisitos={dados.requisitos[d.codigo]}
      foraDaMatriz={foraDaMatriz(d.codigo)}
      href={hrefDisciplina(d.codigo)}
      periodoNome={d.periodoNome}
      forma={forma}
      publicado={publicado}
      botao={(x) => botaoDaTurma(x, forma, extra.destino)}
      id={extra.id}
      selecionada={Boolean(extra.id) && destaque === extra.id}
      nivel={nivel}
    />
  );
  const cartaoDoConflito = (t: TurmaDaSemana, forma: FormaCartao, destino: DestinoFoco) => {
    const g = grupoDaDisciplina(t.equivalente ? t.equivalente.origem.id : t.disciplinaId);
    return g ? cartao(g, forma, 4, { destino }) : null;
  };

  const levarAoCartao = (b: { ofertaId: string; inicio: string | null }) => {
    const x = itens.find((i) => i.o.id === b.ofertaId);
    if (!x || (vistaEfetiva === "quadro" && b.inicio === null)) {
      setFolha({ tipo: "turma", ofertaId: b.ofertaId });
      return;
    }
    setSaidasDe(null);
    if (vistaEfetiva === "quadro" && b.inicio !== null) {
      const t = turnoDe(b.inicio);
      if (t !== turnoQuadro) mudarTurno(t);
      setSelQuadro({ turno: t, ofertaId: x.o.id, origem: null });
      levarFoco([ID_BARRA]);
      return;
    }
    const naBusca = casaBusca({ codigo: x.o.disciplina.codigo, nome: x.o.disciplina.nome, professor: x.o.professor }, busca);
    const filtroDepois: FiltroOfertas = filtroEfetivo === "posso" && !possoCursar(x.progresso) ? "todas" : filtroEfetivo;
    const turnoDepois = turno && !noTurno(x.o.horarios, turno) ? null : turno;
    if (!naBusca) mudarBusca("");
    if (filtroDepois !== filtroEfetivo) mudarFiltro(filtroDepois);
    if (semConflitoEfetivo) mudarSemConflito(false);
    if (turnoDepois !== turno) mudarTurno(turnoDepois);
    const chave = chaveDasSecoes(naBusca ? busca : "", false, turnoDepois, filtroDepois);
    setSecoes((s) => ({
      chave,
      alternadas: s.chave === chave ? s.alternadas : new Set(),
      forcada: pendente(x.o.disciplina.id) ? CHAVE_ANTERIORES : chaveDoPeriodo(x.o.disciplina.periodo),
    }));
    const id = `oferta-${chaveDaDisciplina(x.o)}`;
    setDestaque(id);
    levarFoco([id], "start");
  };
  const abrirBlocoDesktop = (b: BlocoAgenda) => {
    const s = porChave.get(b.chave);
    if (!s) return;
    const grupo = s.grupo;
    if (grupo) {
      const c = semana.conflitos.find((x) => x.chave === grupo.conflito);
      if (c) setConflitoSel(disciplinasDe(c));
      levarFoco([ID_BLOCO, ID_LINHA]);
      return;
    }
    levarAoCartao(s);
  };
  const abrirBlocoCelular = (b: BlocoAgenda) => {
    const s = semana.blocos.find((x) => x.chave === b.chave);
    if (s) setFolha({ tipo: "turma", ofertaId: s.ofertaId });
  };
  const mudarConflito = (i: number) => {
    const c = semana.conflitos[i];
    if (!c) return;
    setConflitoSel(disciplinasDe(c));
    if (i === 0 || i === nConflitos - 1) levarFoco([ID_BLOCO, ID_LINHA]);
  };
  const verSaidas = (c: ConflitoSemana) => {
    setSaidasDe({ disciplinas: disciplinasDe(c), titulo: `Saídas do conflito de ${quandoDoConflito(c.janelas)}` });
    setSelQuadro(null);
    levarFoco([ID_SAIDAS], "start");
  };
  const voltarAsOfertas = () => {
    setSaidasDe(null);
    levarFoco([ID_OFERTAS], "start");
  };
  const fecharQuadro = () => {
    const origem = selQuadro?.origem;
    previsor?.soltar();
    setSelQuadro(null);
    levarFoco(origem ? [origem, ID_OFERTAS] : [ID_OFERTAS]);
  };
  const irAoConflitoCelular = () => {
    setDia("Semana");
    levarFoco([`${idConflitoCelular(0)}-titulo`], "start");
  };
  const aoSairDoDestaque = (e: FocusEvent) => {
    const el = destaque ? document.getElementById(destaque) : null;
    if (el && !el.contains(e.relatedTarget as Node | null)) setDestaque(null);
  };

  const chips = (c: { posso: number; todas: number; semConflito: number }) => (
    <LinhaChips rotulo="Filtrar turmas">
      {temMatriz ? (
        <Chip rotulo="Posso cursar" contagem={c.posso} selecionado={filtroEfetivo === "posso"} aoClicar={() => mudarFiltro("posso")} />
      ) : null}
      <Chip rotulo="Todas" contagem={c.todas} selecionado={filtroEfetivo === "todas"} aoClicar={() => mudarFiltro("todas")} />
      {publicado ? (
        <Chip
          rotulo="Sem conflito"
          contagem={c.semConflito}
          selecionado={semConflitoEfetivo}
          aoClicar={() => mudarSemConflito(!semConflito)}
        />
      ) : null}
    </LinhaChips>
  );
  const campoBusca = <Busca rotulo="Buscar turmas" placeholder="Código, nome ou professor" valor={busca} aoMudar={mudarBusca} />;
  const vazioFiltrado = (t: Turno | null) =>
    busca.trim() ? (
      <Vazio
        texto={`Nenhuma turma para "${busca.trim()}".`}
        acoes={
          <Botao variante="secundario" onClick={() => mudarBusca("")}>
            Limpar busca
          </Botao>
        }
      />
    ) : semConflitoEfetivo ? (
      <Vazio
        texto="Nenhuma turma sem conflito com a sua semana."
        acoes={
          <Botao variante="secundario" onClick={() => mudarSemConflito(false)}>
            Ver também com conflito
          </Botao>
        }
      />
    ) : t ? (
      <Vazio
        texto={`Nenhuma turma ${NO_TURNO[t]}.`}
        acoes={
          <Botao variante="secundario" onClick={() => mudarTurno(null)}>
            Ver todos os turnos
          </Botao>
        }
      />
    ) : (
      <Vazio
        texto="Nenhuma turma que você possa cursar nesta oferta."
        detalhe="As aprovadas e as bloqueadas ficam fora deste filtro."
        acoes={
          <Botao variante="secundario" onClick={() => mudarFiltro("todas")}>
            Ver todas
          </Botao>
        }
      />
    );
  const semNenhumaOferta = itens.length + daLista.turmas.length + (todos ? 0 : dados.semOferta.length) === 0;
  const vazioDoPeriodo = (
    <Vazio
      texto={`Nenhuma turma publicada em ${periodo?.nome ?? "nenhuma oferta"}.`}
      detalhe="A coordenação ainda não cadastrou turmas nesta oferta."
    />
  );

  const rotuloContexto = curso
    ? `${periodo?.nome ?? (todos ? "Todas as ofertas" : "Sem oferta")} · ${curso.nome}`
    : "Escolha o curso e a oferta";
  const valorPeriodo = todos ? "todos" : (periodo?.id ?? null);
  const aplicarContexto = (c: string, p: string | null) => {
    setContexto(false);
    const escolhido = cursos.find((x) => x.id === c)?.periodos.find((x) => x.id === p);
    const fica = aba === "semana" && (!p || escolhido?.status === "PUBLICADO");
    const extra = filtrosNoEndereco();
    depoisDoContexto(() => push(fica ? hrefSemana(c, p, extra) : hrefOfertas(c, p, extra)));
  };

  const indicador = acoes.salvamento ? (
    <IndicadorSalvamento
      estado={acoes.salvamento.estado}
      hora={acoes.salvamento.hora}
      aoTentarDeNovo={acoes.tentarDeNovo}
      aoDescartar={acoes.descartar}
    />
  ) : null;
  const totalNaSemana = semana.turmas.length + semana.indisponiveis.length;
  const itensMenu: ItemMenu[] = [
    { rotulo: "Atualizar", icone: "arrows-rotate", aoSelecionar: recarregar },
    { rotulo: "Legenda", icone: "circle-info", aoSelecionar: () => setLegenda(true) },
  ];
  const menu = <MenuAcoes titulo="Horários" itens={itensMenu} />;
  const atualizado = periodo
    ? [`Atualizado em ${periodo.atualizadoEm}`, periodo.vagasDe ? `Vagas de ${periodo.vagasDe}` : null].filter(Boolean).join(" · ")
    : null;

  const abas = (
    <Abas
      className="mz-so-celular"
      rotulo="Horários"
      ativo={aba}
      itens={[
        { id: "semana", rotulo: "Minha semana", href: hrefSemana(curso?.id, valorPeriodo, filtrosNoEndereco()) },
        { id: "ofertas", rotulo: "Turmas", href: hrefOfertas(curso?.id, valorPeriodo, filtrosNoEndereco()) },
      ]}
    />
  );

  const faixaSemCurso = !dados.cursoDoAluno ? (
    <FaixaEstado
      tom="info"
      acao={
        <BotaoLink variante="terciario" tamanho="compacto" href="/aluno">
          Escolher curso
        </BotaoLink>
      }
    >
      Vincule seu curso para ver o que você pode cursar.
    </FaixaEstado>
  ) : null;
  const faixaConsulta = todos ? (
    <FaixaEstado tom="neutro" icone="list">
      Todas as ofertas do curso, só consulta. A semana usa ofertas publicadas.
    </FaixaEstado>
  ) : periodo && !publicado ? (
    <FaixaEstado tom="neutro">Oferta arquivada, só consulta. A semana usa ofertas publicadas.</FaixaEstado>
  ) : null;
  const nota = notaDasPendentes(dados.pendentes);
  const faixaPendentes = nota ? (
    <FaixaEstado
      tom="info"
      acao={
        <BotaoLink variante="terciario" tamanho="compacto" href={nota.acao.href}>
          {nota.acao.rotulo}
        </BotaoLink>
      }
    >
      {nota.texto}
    </FaixaEstado>
  ) : null;
  const avisoSoPublicados =
    dados.avisoSoPublicados && periodo ? (
      <Aviso tom="info" texto={`Minha semana usa só ofertas publicadas. Mostrando ${periodo.nome}.`} />
    ) : null;
  const textoDoMaximo = avisoDoMaximoSemestral(semana.cargaHoraria, dados.chMaximaSemestre);
  const avisoDoMaximo = textoDoMaximo ? <Aviso tom="atencao" texto={textoDoMaximo} /> : null;
  const avisoIndisponiveis = semana.indisponiveis.length ? (
    <Aviso
      tom="atencao"
      titulo={plural(semana.indisponiveis.length, "turma da sua semana ficou indisponível", "turmas da sua semana ficaram indisponíveis")}
    >
      <ul className="mz-lista-indisponiveis">
        {semana.indisponiveis.map((t) => (
          <li key={t.vinculoId}>
            <span>
              <span className="mz-codigo">{t.codigo}</span> {t.nome} (Turma {t.turma}). {t.motivoIndisponivel}
            </span>
            <Botao
              variante="terciario"
              tamanho="compacto"
              carregando={acoes.pendentes.has(t.ofertaId)}
              onClick={() => void acoes.remover(t.ofertaId, t.vinculoId)}
            >
              Remover
            </Botao>
          </li>
        ))}
      </ul>
    </Aviso>
  ) : null;

  const resumo = (aoConflito: () => void) =>
    semana.turmas.length ? (
      <p className="mz-semana-resumo">
        <span>{resumoDaSemana(semana)}</span>
        {nConflitos ? (
          <>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              className="mz-selo-botao"
              aria-label={`${plural(nConflitos, "conflito", "conflitos")}: ver conflitos da semana`}
              onClick={aoConflito}
            >
              <Selo status="conflito" rotulo={plural(nConflitos, "conflito", "conflitos")} forma="preenchido" prefixo="" />
            </button>
          </>
        ) : null}
        {publicado ? (
          <Botao
            variante="perigo-secundario"
            tamanho="compacto"
            icone="trash-can"
            className="mz-semana-limpar"
            onClick={() => setLimpar(true)}
          >
            Limpar semana
          </Botao>
        ) : null}
      </p>
    ) : null;

  const semCurso = (
    <div className="mz-conteudo">
      {faixaSemCurso}
      {cursos.length ? (
        <Vazio
          texto="Escolha o curso e a oferta."
          acoes={
            <Botao variante="secundario" onClick={() => setContexto(true)}>
              Escolher
            </Botao>
          }
        />
      ) : (
        <Vazio texto="Nenhum curso com horários publicados ainda." detalhe="Quando a coordenação publicar uma oferta, ela aparece aqui." />
      )}
    </div>
  );
  const arquivados = curso?.periodos.filter((p) => p.status === "ARQUIVADO") ?? [];
  const consultaArquivados = arquivados.length > 0 && (aba === "ofertas" || desktop === true);
  const semPeriodo = (
    <div className="mz-conteudo">
      {faixaSemCurso}
      <Vazio
        texto={`Nenhuma oferta publicada em ${curso?.nome ?? "seu curso"}.`}
        detalhe={
          consultaArquivados ? "As ofertas arquivadas continuam para consulta." : "A coordenação publica os horários de cada oferta."
        }
        acoes={
          consultaArquivados ? (
            <Botao variante="secundario" onClick={() => setContexto(true)}>
              Ver ofertas arquivadas
            </Botao>
          ) : (
            <BotaoLink variante="secundario" href="/aluno/matriz">
              Ver matriz
            </BotaoLink>
          )
        }
      />
    </div>
  );

  const secoesCelular = conflitosCelular.map((c, i) => {
    const s = saidasDoConflito(c, ondeDe);
    const id = idConflitoCelular(i);
    const destino: DestinoFoco = { tipo: "celular", indice: i };
    return (
      <SecaoConflitoCelular
        key={c.chave}
        id={id}
        titulo={tituloDoConflito(c.janelas)}
        nomes={nomesDoConflito(c)}
        resumo={resumoDasSaidas(s)}
        primeiras={saidasRapidas(s.primeiras, "pilha", destino)}
        remocoes={remocoes(c, s.primeiras.length > 0, "pilha", destino)}
        total={s.total}
        aberta={abertasCelular.has(c.chave)}
        aoAlternar={() =>
          setAbertasCelular((a) => {
            const n = new Set(a);
            if (!n.delete(c.chave)) n.add(c.chave);
            return n;
          })
        }
        completo={
          periodo ? (
            <SaidasConflito
              saidas={s}
              cartaoDaDisciplina={(t) => cartaoDoConflito(t, "pilha", destino)}
              botaoEquivalente={(op, de) => botaoTrocarEquivalente(op, de, "pilha", destino)}
              forma="pilha"
              idBase={id}
            />
          ) : null
        }
      />
    );
  });
  const semanaCelular = (
    <>
      {semana.turmas.length ? (
        <SeletorDias
          className="mz-so-celular"
          ativo={dia}
          aulas={DIAS_SEMANA.filter((d) => semana.porDia[d].aulas > 0)}
          conflitos={DIAS_SEMANA.filter((d) => semana.porDia[d].conflitos > 0)}
          aoEscolher={setDia}
        />
      ) : null}
      <div className="mz-conteudo mz-semana-conteudo mz-so-celular">
        {faixaSemCurso}
        {avisoSoPublicados}
        {avisoDoMaximo}
        {avisoIndisponiveis}
        {semana.turmas.length === 0 ? (
          <Vazio
            texto="Sua semana está vazia. Escolha turmas na aba Turmas."
            acoes={
              <BotaoLink variante="primario" icone="plus" href={hrefOfertas(curso?.id, periodo?.id, filtrosNoEndereco())}>
                Ver turmas
              </BotaoLink>
            }
          />
        ) : (
          <>
            {diasDaLista.length ? (
              <SemanaEmLista dias={diasDaLista} hoje={hoje} aoAbrirBloco={abrirBlocoCelular} />
            ) : (
              <p className="mz-texto-secundario">
                {diaAtual ? `Sem aula ${naDiaDa(diaAtual)}.` : "Nenhuma aula com horário na sua semana."}
              </p>
            )}
            {secoesCelular}
          </>
        )}
      </div>
    </>
  );

  const ofertasCelular = (
    <>
      <div className="mz-conteudo mz-conteudo--filtros mz-so-celular">
        {faixaSemCurso}
        {faixaConsulta}
        {faixaPendentes}
        <div className="mz-horarios-filtros">
          {campoBusca}
          {chips(semTurno.contagem)}
        </div>
      </div>
      {semNenhumaOferta ? (
        <div className="mz-conteudo mz-so-celular">{vazioDoPeriodo}</div>
      ) : gruposCelular.length === 0 ? (
        <div className="mz-conteudo mz-so-celular">{vazioFiltrado(null)}</div>
      ) : (
        <div className="mz-so-celular">
          <NavegadorPeriodos
            itens={gruposTodos.map((g) => ({
              id: g.chave,
              rotulo: g.curto,
              vazio: !gruposCelular.some((x) => x.chave === g.chave),
            }))}
          />
          <div className="mz-matriz-grupos">
            {gruposCelular.map((g) => (
              <section key={g.chave} id={g.chave} aria-labelledby={`${g.chave}-titulo`}>
                <CabecalhoGrupo id={`${g.chave}-titulo`} titulo={g.rotulo} />
                <div className="mz-ofertas-cartoes">{g.itens.map((d) => cartao(d, "pilha", 3))}</div>
              </section>
            ))}
          </div>
        </div>
      )}
    </>
  );

  const saidasBloco = conflitoBloco ? saidasDoConflito(conflitoBloco, ondeDe) : null;
  const propsConflito =
    conflitoBloco && saidasBloco
      ? {
          titulo: tituloDoConflito(conflitoBloco.janelas),
          nomes: nomesDoConflito(conflitoBloco),
          resumo: resumoDasSaidas(saidasBloco),
          total: saidasBloco.total,
          aoVerSaidas: () => verSaidas(conflitoBloco),
          posicao: nConflitos > 1 ? { atual: iBloco, total: nConflitos, aoMudar: mudarConflito } : null,
        }
      : null;
  const faixaSemana =
    publicado && periodo ? (
      <SemanaFixa
        resumo={resumo(() => focar([ID_BLOCO, ID_LINHA]))}
        horas={(minutos(grade.fim) - minutos(grade.inicio)) / 60}
        agenda={(alturaHora) => (
          <Agenda
            modo="semana"
            blocos={blocosVista.map((b) => paraAgenda(b, entra))}
            horaInicio={grade.inicio}
            horaFim={grade.fim}
            dias={diasAgenda}
            alturaHora={alturaHora ?? alturaDaHora(grade)}
            aoAbrirBloco={previa ? undefined : abrirBlocoDesktop}
            rotulo={previa ? `Prévia da semana de ${periodo.nome}` : `Semana de ${periodo.nome}`}
          />
        )}
        vazia={semana.turmas.length === 0}
        previa={textoPrevia}
        atalhos={<AtalhosDaSemana atalhos={atalhos} aoEscolher={levarAoCartao} />}
        dica={itens.length || daLista.turmas.length ? "Aponte para Adicionar, Trocar ou Remover para ver a prévia." : null}
        conflito={
          propsConflito && saidasBloco && conflitoBloco ? (
            <BlocoConflito
              idTitulo={ID_BLOCO}
              {...propsConflito}
              saidas={saidasRapidas(saidasBloco.primeiras, "linha", { tipo: "bloco" })}
              remocoes={remocoes(conflitoBloco, saidasBloco.primeiras.length > 0, "linha", { tipo: "bloco" })}
            />
          ) : null
        }
        linhaConflito={propsConflito ? <LinhaConflito idTitulo={ID_LINHA} {...propsConflito} /> : null}
      />
    ) : null;

  const quadro =
    vistaEfetiva === "quadro"
      ? montarQuadro<OfertaDoQuadro>({
          ofertas: semTurno.lista.map((x) =>
            noLugarDaOrigem({ id: x.o.id, disciplinaId: x.o.disciplina.id, horarios: x.o.horarios, item: x }, lugarDe),
          ),
          semana: dados.semana,
          turno: turnoQuadro,
        })
      : null;
  const itemDoQuadro = selQuadro && selQuadro.turno === turnoQuadro ? itens.find((x) => x.o.id === selQuadro.ofertaId) : undefined;
  const opcoesTurno = TURNOS.map((t) => ({ valor: t, rotulo: ROTULO_TURNO[t] }));
  const turnoControle =
    vistaEfetiva === "quadro" ? (
      <Segmentado
        rotulo="Turno do quadro"
        rotuloOculto
        name="turno-quadro"
        opcoes={opcoesTurno}
        valor={turnoQuadro}
        aoMudar={(v) => mudarTurno(lerTurno(v))}
      />
    ) : (
      <Segmentado
        rotulo="Turno"
        rotuloOculto
        name="turno-lista"
        opcoes={[{ valor: "todos", rotulo: "Todos os turnos" }, ...opcoesTurno]}
        valor={turno ?? "todos"}
        aoMudar={(v) => mudarTurno(lerTurno(v))}
      />
    );

  const conteudoOfertas =
    saidasDe && periodo ? (
      <SaidasConflito
        cabecalho={{
          idTitulo: ID_SAIDAS,
          titulo: conflitoDasSaidas ? `Saídas do conflito de ${quandoDoConflito(conflitoDasSaidas.janelas)}` : saidasDe.titulo,
          voltar: <VoltarAsOfertas id={ID_VOLTAR} aoClicar={voltarAsOfertas} />,
        }}
        saidas={conflitoDasSaidas ? saidasDoConflito(conflitoDasSaidas, ondeDe) : null}
        cartaoDaDisciplina={(t) => cartaoDoConflito(t, "linha", { tipo: "saidas" })}
        botaoEquivalente={(op, de) => botaoTrocarEquivalente(op, de, "linha", { tipo: "saidas" })}
        forma="linha"
        idBase="saidas"
      />
    ) : semNenhumaOferta ? (
      vazioDoPeriodo
    ) : quadro ? (
      semTurno.lista.length === 0 ? (
        vazioFiltrado(null)
      ) : (
        <QuadroOfertas
          quadro={quadro}
          selecao={itemDoQuadro ? selQuadro : null}
          aoSelecionar={(s, porTeclado) => {
            setSelQuadro(s);
            if (s) levarFoco(porTeclado || !s.origem ? [ID_BARRA] : [s.origem]);
          }}
          aoFechar={fecharQuadro}
          barra={
            itemDoQuadro ? (
              <BarraDaTurma
                item={itemDoQuadro}
                href={hrefDisciplina(itemDoQuadro.o.disciplina.codigo)}
                valeComo={dados.valeComo[itemDoQuadro.o.disciplina.codigo]?.texto}
                requisitos={dados.requisitos[itemDoQuadro.o.disciplina.codigo]}
                foraDaMatriz={foraDaMatriz(itemDoQuadro.o.disciplina.codigo)}
                publicado={publicado}
                botao={botaoDaTurma(itemDoQuadro, "linha")}
                aoFechar={fecharQuadro}
              />
            ) : null
          }
          idBase="quadro"
        />
      )
    ) : gruposDesktop.length === 0 ? (
      vazioFiltrado(turno)
    ) : (
      <div onBlur={aoSairDoDestaque}>
        <ListaOfertas
          grupos={gruposDesktop}
          aberta={secaoAberta}
          aoAlternar={alternarSecao}
          cartao={(d) => cartao(d, "linha", 4, { id: d.itens.length ? `oferta-${d.chave}` : undefined })}
          idBase="lista"
        />
      </div>
    );

  const ofertasDesktop = (
    <section className="mz-ofertas" aria-labelledby={ID_OFERTAS}>
      <div className="mz-ofertas-cabecalho">
        <h2 className="mz-ofertas-titulo" id={ID_OFERTAS} tabIndex={-1}>
          Turmas
        </h2>
        {saidasDe ? null : (
          <div className="mz-ofertas-ferramentas">
            {periodo && !todos ? (
              <Segmentado
                rotulo="Mostrar as turmas em"
                rotuloOculto
                name="vista-ofertas"
                opcoes={[
                  { valor: "lista", rotulo: "Lista" },
                  { valor: "quadro", rotulo: "Quadro por faixas" },
                ]}
                valor={vistaEfetiva}
                aoMudar={(v) => mudarVista(v === "quadro" ? "quadro" : "lista")}
              />
            ) : null}
            {campoBusca}
          </div>
        )}
      </div>
      {saidasDe ? null : (
        <div className="mz-ofertas-filtros">
          {chips(noDesktop.contagem)}
          {turnoControle}
        </div>
      )}
      {conteudoOfertas}
    </section>
  );

  const temAvisoDesktop = Boolean(
    faixaSemCurso || avisoSoPublicados || avisoDoMaximo || (publicado && avisoIndisponiveis) || faixaConsulta || faixaPendentes,
  );
  const corpo = !curso ? (
    semCurso
  ) : !periodo && !todos ? (
    semPeriodo
  ) : (
    <>
      {aba === "semana" ? semanaCelular : ofertasCelular}
      <div className="mz-so-desktop mz-horarios-desktop">
        {temAvisoDesktop ? (
          <div className="mz-horarios-avisos">
            {faixaSemCurso}
            {avisoSoPublicados}
            {avisoDoMaximo}
            {publicado ? avisoIndisponiveis : null}
            {faixaConsulta}
            {faixaPendentes}
          </div>
        ) : null}
        {faixaSemana}
        {ofertasDesktop}
      </div>
    </>
  );

  return (
    <FilasProvider filas={dados.filas}>
      <BarraSuperior
        raiz
        titulo="Horários"
        acoes={
          <>
            {aba === "semana" ? indicador : atualizado ? <span className="mz-barra-sup-extra">{atualizado}</span> : null}
            {menu}
          </>
        }
      />
      <div className="mz-com-painel">
        <div className="mz-com-painel-principal">
          <CabecalhoPagina
            className="mz-so-desktop"
            titulo="Horários"
            contexto={atualizado ?? undefined}
            salvamento={publicado ? indicador : undefined}
            acoes={
              <>
                <div className="mz-campo-contexto">
                  <span className="mz-campo-rotulo" id="rotulo-contexto-horarios">
                    Oferta e curso
                  </span>
                  <button
                    type="button"
                    className="mz-contexto-botao"
                    aria-haspopup="dialog"
                    aria-labelledby="rotulo-contexto-horarios valor-contexto-horarios"
                    onClick={() => setContexto(true)}
                  >
                    <span className="mz-contexto-botao-texto" id="valor-contexto-horarios">
                      {rotuloContexto}
                    </span>
                    <Icone nome="chevron-down" tamanho={18} />
                  </button>
                </div>
                {menu}
              </>
            }
          />
          {abas}
          <div className="mz-horarios-contexto mz-so-celular">
            <button
              type="button"
              className="mz-contexto-botao"
              aria-haspopup="dialog"
              aria-label={`Oferta e curso: ${rotuloContexto}`}
              onClick={() => setContexto(true)}
            >
              <span className="mz-contexto-botao-texto">{rotuloContexto}</span>
              <Icone nome="chevron-down" tamanho={18} />
            </button>
            {aba === "semana" && periodo ? resumo(irAoConflitoCelular) : null}
          </div>
          {corpo}
          <p className="mz-vh" role="status">
            {anuncio}
          </p>
        </div>
      </div>
      {aba === "semana" && publicado && curso && periodo ? (
        <BotaoFlutuante rotulo="Adicionar turma" href={hrefOfertas(curso.id, periodo.id, filtrosNoEndereco())} />
      ) : null}

      <FolhaSemana
        estado={folha}
        aoMudar={setFolha}
        turmas={dados.semana}
        ofertas={dados.ofertas}
        lugarDe={lugarDe}
        periodoNome={periodo?.nome ?? ""}
        naMatriz={naMatriz}
        acoes={acoes}
        ondeMaisCursarDe={ondeDe}
      />
      <FolhaContexto
        aberta={contexto}
        aoFechar={() => setContexto(false)}
        soPublicados={aba === "semana" && desktop !== true}
        cursos={cursos}
        cursoId={curso?.id ?? null}
        periodoId={valorPeriodo}
        aoAplicar={aplicarContexto}
      />
      <FolhaLegendaHorarios aberta={legenda} aoFechar={() => setLegenda(false)} />
      {periodo && publicado ? (
        <DialogoConsequencia
          aberta={limpar}
          aoFechar={() => setLimpar(false)}
          titulo={`Limpar a semana de ${periodo.nome}?`}
          consequencias={[`${plural(totalNaSemana, "turma sai", "turmas saem")} da sua semana.`, "Você pode adicionar de novo em Turmas."]}
          confirmar="Limpar semana"
          tom="perigo"
          aoConfirmar={async () => {
            const r = await acoes.limpar(periodo.id);
            return r.erro ? { erro: r.erro } : { ok: true };
          }}
        />
      ) : null}
    </FilasProvider>
  );
}
