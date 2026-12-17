"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEventHandler,
  type PointerEventHandler,
  type ReactNode,
  type RefObject,
} from "react";

import { MENOR_HORA, alturaDaHoraQueCabe, inicioComMaisAulas, rolagemParaMostrar, type BlocoAgenda } from "@/components/ds/agenda";
import { Icone, Marcador } from "@/components/ds/base";
import { BotaoIcone } from "@/components/ds/botao";
import { cx } from "@/components/ds/util";
import type { BlocoDaPrevia, Previa } from "@/modules/aluno/previa";
import type { AtalhoDaSemana, BlocoOuGrupo, Dia, GrupoDeConflito } from "@/modules/aluno/semana";

const FOLGA_OFERTAS = 100;

export interface GatilhosPrevia {
  onPointerEnter: PointerEventHandler<HTMLElement>;
  onPointerLeave: PointerEventHandler<HTMLElement>;
  onFocus: FocusEventHandler<HTMLElement>;
  onBlur: FocusEventHandler<HTMLElement>;
}

export interface Previsor {
  gatilhos: (p: Previa) => GatilhosPrevia;
  soltar: () => void;
}

const chaveDaPrevia = (p: Previa | null) =>
  p ? `${p.tipo}:${"sai" in p ? p.sai.ofertaId : ""}:${"entra" in p ? p.entra.ofertaId : ""}` : "";

type Fonte = "ponteiro" | "foco";

export function usePrevia(ativa: boolean): { previa: Previa | null; previsor: Previsor | null } {
  const [fontes, setFontes] = useState<Record<Fonte, Previa | null>>({ ponteiro: null, foco: null });
  const esperas = useRef<Record<Fonte, number | null>>({ ponteiro: null, foco: null });

  const cancelar = useCallback((f: Fonte) => {
    const t = esperas.current[f];
    if (t !== null) window.clearTimeout(t);
    esperas.current[f] = null;
  }, []);
  useEffect(
    () => () => {
      cancelar("ponteiro");
      cancelar("foco");
    },
    [cancelar],
  );

  const ligar = (f: Fonte, p: Previa) => {
    cancelar(f);
    setFontes((s) => (chaveDaPrevia(s[f]) === chaveDaPrevia(p) ? s : { ...s, [f]: p }));
  };
  const desligar = (f: Fonte) => {
    cancelar(f);
    esperas.current[f] = window.setTimeout(() => {
      esperas.current[f] = null;
      setFontes((s) => (s[f] ? { ...s, [f]: null } : s));
    }, 150);
  };
  const soltar = () => {
    cancelar("ponteiro");
    cancelar("foco");
    setFontes((s) => (s.ponteiro || s.foco ? { ponteiro: null, foco: null } : s));
  };

  if (!ativa) return { previa: null, previsor: null };
  return {
    previa: fontes.ponteiro ?? fontes.foco,
    previsor: {
      gatilhos: (p) => ({
        onPointerEnter: (e) => {
          if (e.pointerType === "mouse") ligar("ponteiro", p);
        },
        onPointerLeave: (e) => {
          if (e.pointerType === "mouse") desligar("ponteiro");
        },
        onFocus: () => ligar("foco", p),
        onBlur: () => desligar("foco"),
      }),
      soltar,
    },
  };
}

const NO_DIA: Record<Dia, string> = {
  Seg: "na segunda",
  Ter: "na terça",
  Qua: "na quarta",
  Qui: "na quinta",
  Sex: "na sexta",
  Sáb: "no sábado",
};

const turmasDoGrupo = (g: GrupoDeConflito) => [...new Map(g.blocos.map((b) => [b.ofertaId, b])).values()];

export function rotuloDoGrupo(g: GrupoDeConflito, entra: string | null = null): string {
  const itens = turmasDoGrupo(g).map((b) => `${b.codigo} ${b.nome}, Turma ${b.turma}${b.ofertaId === entra ? ", em prévia" : ""}`);
  const lista = itens.length > 1 ? `${itens.slice(0, -1).join(", ")}, e ${itens[itens.length - 1]}` : (itens[0] ?? "");
  return `Conflito de horário ${NO_DIA[g.janela.dia]}, ${g.janela.inicio} a ${g.janela.fim}: ${lista}`;
}

export function paraAgenda(b: BlocoOuGrupo | BlocoDaPrevia, entra: string | null = null): BlocoAgenda {
  const base: BlocoAgenda = {
    chave: b.chave,
    dia: b.dia,
    inicio: b.inicio,
    fim: b.fim,
    codigo: b.codigo,
    nome: b.nome,
    turma: b.turma,
    sala: b.sala,
    cor: b.cor,
    conflito: b.conflito,
    bloqueada: b.bloqueada,
    equivale: b.equivale,
    previa: "previa" in b ? b.previa : null,
    nota: "nota" in b ? b.nota : null,
  };
  if (!b.grupo) return base;
  return {
    ...base,
    grupo: {
      rotulo: rotuloDoGrupo(b.grupo, entra),
      itens: turmasDoGrupo(b.grupo).map((t) => ({ chave: t.ofertaId, codigo: t.codigo, turma: t.turma, previa: t.ofertaId === entra })),
    },
  };
}

function useFaixaPresa(ref: RefObject<HTMLElement | null>) {
  const [presa, setPresa] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const raiz = document.documentElement;
    const medir = () => {
      if (el.getClientRects().length === 0) {
        raiz.style.removeProperty("--semana-fixa-ocupada");
        setPresa(false);
        return;
      }
      const topo = parseFloat(getComputedStyle(el).getPropertyValue("--topo-fixo")) || 0;
      const altura = Math.round(el.offsetHeight);
      const cabe = window.innerHeight - topo - altura >= FOLGA_OFERTAS;
      setPresa(cabe);
      if (cabe) raiz.style.setProperty("--semana-fixa-ocupada", `${altura}px`);
      else raiz.style.removeProperty("--semana-fixa-ocupada");
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    window.addEventListener("resize", medir);
    return () => {
      observador.disconnect();
      window.removeEventListener("resize", medir);
      raiz.style.removeProperty("--semana-fixa-ocupada");
    };
  }, [ref]);
  return presa;
}

interface Escala {
  alturaHora: number;
  agendaMax: number;
}

function useMetadeDaTela(ref: RefObject<HTMLElement | null>, horas: number): Escala | null {
  const [escala, setEscala] = useState<Escala | null>(null);
  useLayoutEffect(() => {
    const faixa = ref.current;
    if (!faixa || typeof ResizeObserver === "undefined") return;
    const medir = () => {
      const agenda = faixa.querySelector<HTMLElement>(".mz-agenda--semana");
      const marcas = agenda?.querySelector<HTMLElement>(".mz-agenda-horas");
      const corpo = faixa.querySelector<HTMLElement>(".mz-semana-fixa-corpo");
      const previa = faixa.querySelector<HTMLElement>(".mz-semana-previa");
      if (!agenda || !marcas || !corpo || !previa || faixa.getClientRects().length === 0) {
        setEscala(null);
        return;
      }
      const topo = parseFloat(getComputedStyle(faixa).getPropertyValue("--topo-fixo")) || 0;
      const metade = Math.floor((window.innerHeight - topo) / 2);
      const a = agenda.getBoundingClientRect();
      const p = previa.getBoundingClientRect();
      const moldura = faixa.offsetHeight - corpo.offsetHeight + (p.left < a.right ? p.bottom - a.bottom : 0);
      const fixo = agenda.scrollHeight + (agenda.offsetHeight - agenda.clientHeight) - marcas.offsetHeight;
      const agendaMax = Math.max(metade - moldura, fixo + 3 * MENOR_HORA);
      const alturaHora = alturaDaHoraQueCabe(horas, agendaMax - fixo);
      setEscala((e) => (e?.alturaHora === alturaHora && e.agendaMax === agendaMax ? e : { alturaHora, agendaMax }));
    };
    let quadro = 0;
    const agendar = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(medir);
    };
    medir();
    const observador = new ResizeObserver(agendar);
    observador.observe(faixa);
    window.addEventListener("resize", agendar);
    return () => {
      cancelAnimationFrame(quadro);
      observador.disconnect();
      window.removeEventListener("resize", agendar);
    };
  }, [ref, horas]);
  return escala;
}

function noConteudo(agenda: HTMLElement, elementos: readonly HTMLElement[]) {
  const origem = agenda.getBoundingClientRect().top + agenda.clientTop - agenda.scrollTop;
  return elementos.map((e) => {
    const r = e.getBoundingClientRect();
    return { topo: r.top - origem, base: r.bottom - origem };
  });
}

function useRolagemInicial(ref: RefObject<HTMLElement | null>, chave: string | null) {
  const feita = useRef<string | null>(null);
  useLayoutEffect(() => {
    const agenda = ref.current?.querySelector<HTMLElement>(".mz-agenda--semana");
    if (!chave || !agenda || feita.current === chave) return;
    feita.current = chave;
    if (agenda.scrollHeight <= agenda.clientHeight) return;
    const cabecalho = agenda.querySelector<HTMLElement>(".mz-agenda-cabecalho")?.offsetHeight ?? 0;
    const blocos = noConteudo(agenda, [...agenda.querySelectorAll<HTMLElement>(".mz-agenda-pos")]);
    const inicio = inicioComMaisAulas(blocos, agenda.clientHeight - cabecalho - 16);
    agenda.scrollTop = Math.max(0, inicio - cabecalho - 8);
  }, [ref, chave]);
}

function useRolarAtePrevia(ref: RefObject<HTMLElement | null>, chave: string | null) {
  useLayoutEffect(() => {
    const agenda = ref.current?.querySelector<HTMLElement>(".mz-agenda--semana");
    if (!chave || !agenda || agenda.scrollHeight <= agenda.clientHeight) return;
    const entra = [...agenda.querySelectorAll<HTMLElement>('[data-previa="entra"], .mz-agenda-borda')];
    const alvos = entra.length ? entra : [...agenda.querySelectorAll<HTMLElement>('[data-previa="sai"]')];
    if (!alvos.length) return;
    const caixas = noConteudo(agenda, alvos);
    const nova = rolagemParaMostrar({
      topo: Math.min(...caixas.map((c) => c.topo)),
      base: Math.max(...caixas.map((c) => c.base)),
      rolagem: agenda.scrollTop,
      altura: agenda.clientHeight,
      cabecalho: agenda.querySelector<HTMLElement>(".mz-agenda-cabecalho")?.offsetHeight ?? 0,
    });
    if (nova !== null) agenda.scrollTop = nova;
  }, [ref, chave]);
}

export const ID_TITULO_SEMANA = "semana-fixa-titulo";

export function SemanaFixa({
  resumo,
  agenda,
  horas,
  vazia,
  previa,
  atalhos,
  dica,
  conflito,
  linhaConflito,
}: {
  resumo: ReactNode;
  agenda: (alturaHora: number | null) => ReactNode;
  horas: number;
  vazia: boolean;
  previa: { principal: string; efeitos: string | null } | null;
  atalhos?: ReactNode;
  dica: string | null;
  conflito: ReactNode;
  linhaConflito: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const presa = useFaixaPresa(ref);
  const escala = useMetadeDaTela(ref, horas);
  useRolagemInicial(ref, escala ? `${horas}:${escala.alturaHora}:${escala.agendaMax}` : null);
  useRolarAtePrevia(ref, previa?.principal ?? null);
  return (
    <section
      ref={ref}
      className={cx("mz-semana-fixa", Boolean(conflito) && "mz-semana-fixa--conflito")}
      data-fixa={presa ? "" : undefined}
      data-metade={escala ? "" : undefined}
      style={escala ? ({ "--semana-agenda-max": `${escala.agendaMax}px` } as CSSProperties) : undefined}
      aria-labelledby={ID_TITULO_SEMANA}
    >
      <div className="mz-semana-fixa-cabecalho">
        <h2 className="mz-semana-fixa-titulo" id={ID_TITULO_SEMANA} tabIndex={-1}>
          Minha semana
        </h2>
        {resumo}
      </div>
      {linhaConflito}
      <div className="mz-semana-fixa-corpo">
        <div className="mz-semana-fixa-semana">
          {vazia ? (
            <p className="mz-semana-fixa-vazia">Sua semana está vazia. Escolha turmas abaixo.</p>
          ) : (
            agenda(escala?.alturaHora ?? null)
          )}
        </div>
        <div className="mz-semana-fixa-lado">
          <div className={cx("mz-semana-previa", Boolean(previa) && "mz-semana-previa--ativa")}>
            <p className="mz-semana-previa-texto" role="status">
              {previa ? (
                <>
                  <Icone nome="eye" tamanho={14} /> {previa.principal}
                  {previa.efeitos ? ` ${previa.efeitos}` : null}
                </>
              ) : null}
            </p>
            {atalhos}
            {dica ? <p className="mz-semana-previa-dica">{dica}</p> : null}
          </div>
          {conflito ? <div className="mz-semana-fixa-conflito">{conflito}</div> : null}
        </div>
      </div>
    </section>
  );
}

export function AtalhosDaSemana({ atalhos, aoEscolher }: { atalhos: readonly AtalhoDaSemana[]; aoEscolher: (a: AtalhoDaSemana) => void }) {
  if (!atalhos.length) return null;
  const repetidos = new Set(atalhos.filter((a, i) => atalhos.findIndex((b) => b.codigo === a.codigo) !== i).map((a) => a.codigo));
  return (
    <ul className="mz-semana-atalhos" aria-label="Disciplinas da semana">
      {atalhos.map((a) => (
        <li key={a.ofertaId}>
          <button
            type="button"
            className="mz-semana-atalho"
            aria-label={`${a.codigo} ${a.nome}, turma ${a.turma}: ver nas turmas`}
            title={`${a.nome}, turma ${a.turma}`}
            onClick={() => aoEscolher(a)}
          >
            <Marcador cor={a.cor} />
            {repetidos.has(a.codigo) ? `${a.codigo} ${a.turma}` : a.codigo}
          </button>
        </li>
      ))}
    </ul>
  );
}

export const NOTA_DO_CONFLITO = "Sem trocar nem remover, o conflito continua na semana.";

interface PosicaoConflito {
  atual: number;
  total: number;
  aoMudar: (i: number) => void;
}

function NavegarConflitos({ posicao }: { posicao: PosicaoConflito }) {
  const { atual, total, aoMudar } = posicao;
  return (
    <span className="mz-conflito-nav">
      <BotaoIcone
        icone="chevron-left"
        rotulo="Conflito anterior"
        tamanho="pequeno"
        disabled={atual === 0}
        onClick={() => aoMudar(atual - 1)}
      />
      <span>
        {atual + 1} de {total}
      </span>
      <BotaoIcone
        icone="chevron-right"
        rotulo="Próximo conflito"
        tamanho="pequeno"
        disabled={atual === total - 1}
        onClick={() => aoMudar(atual + 1)}
      />
    </span>
  );
}

const rotuloVerSaidas = (total: number) =>
  total === 0 ? "Ver as turmas do conflito" : total === 1 ? "Ver a saída em Turmas" : `Ver as ${total} saídas em Turmas`;

export function BlocoConflito({
  idTitulo,
  titulo,
  nomes,
  resumo,
  total,
  saidas,
  remocoes,
  aoVerSaidas,
  posicao,
}: {
  idTitulo: string;
  titulo: string;
  nomes: string;
  resumo: string;
  total: number;
  saidas: ReactNode;
  remocoes: ReactNode;
  aoVerSaidas: () => void;
  posicao: PosicaoConflito | null;
}) {
  return (
    <aside className="mz-conflito-bloco" aria-labelledby={idTitulo}>
      <div className="mz-conflito-bloco-cabecalho">
        <h3 className="mz-conflito-bloco-titulo" id={idTitulo} tabIndex={-1}>
          <Icone nome="triangle-exclamation" tamanho={18} />
          {titulo}
        </h3>
        {posicao ? <NavegarConflitos posicao={posicao} /> : null}
      </div>
      <p className="mz-conflito-bloco-nomes">{nomes}</p>
      <p className="mz-conflito-bloco-resumo">{resumo}</p>
      {saidas}
      {remocoes}
      <div className="mz-conflito-bloco-pe">
        {total ? (
          <button type="button" className="mz-link-botao" onClick={aoVerSaidas}>
            {rotuloVerSaidas(total)}
          </button>
        ) : null}
        <p className="mz-conflito-bloco-nota">{NOTA_DO_CONFLITO}</p>
      </div>
    </aside>
  );
}

export function LinhaConflito({
  idTitulo,
  titulo,
  nomes,
  resumo,
  total,
  aoVerSaidas,
  posicao,
}: Omit<Parameters<typeof BlocoConflito>[0], "saidas" | "remocoes">) {
  return (
    <div className="mz-conflito-linha" role="group" aria-labelledby={idTitulo}>
      <h3 className="mz-conflito-linha-titulo" id={idTitulo} tabIndex={-1}>
        <Icone nome="triangle-exclamation" tamanho={16} />
        {titulo}
      </h3>
      <span className="mz-conflito-linha-texto">
        {nomes}. {resumo}{" "}
        <button type="button" className="mz-link-botao" onClick={aoVerSaidas}>
          {rotuloVerSaidas(total)}
        </button>
      </span>
      {posicao ? <NavegarConflitos posicao={posicao} /> : null}
    </div>
  );
}
