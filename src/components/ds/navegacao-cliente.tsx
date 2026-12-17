"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";

import { Icone, Marca } from "./base";
import { BotaoIcone, BotaoIconeLink } from "./botao";
import { LinkVigiado as Link } from "./link-vigiado";
import { MenuAcoes, type ItemMenu } from "./menu";
import type { DestinoNavegacao } from "./navegacao";
import { levarAVista } from "./rolagem";
import { cx } from "./util";

/**
 * Desenha o destaque do item ativo para ele deslizar de um item ao outro. Até a hidratação, vale o
 * destaque do próprio item; depois, a navegação ganha `--indicador` e este elemento toma o lugar dele.
 */
export function IndicadorAtivo({ base, chave }: { base: "mz-lateral" | "mz-barra-inf"; chave: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  // Mede no quadro seguinte para não forçar o leiaute durante a hidratação e a troca de tela.
  useEffect(() => {
    const el = ref.current;
    const nav = el?.parentElement;
    if (!el || !nav) return;
    const quadro = requestAnimationFrame(() => posicionarIndicador(el, nav, base, false));
    return () => cancelAnimationFrame(quadro);
  }, [base, chave]);

  // O observador é criado uma vez só porque avisa assim que começa a observar, e esse aviso cortaria
  // o deslize de uma troca.
  useEffect(() => {
    const el = ref.current;
    const nav = el?.parentElement;
    if (!el || !nav) return;
    let primeiro = true;
    const observador =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            if (primeiro) primeiro = false;
            else posicionarIndicador(el, nav, base, true);
          });
    observador?.observe(nav);
    return () => {
      observador?.disconnect();
      nav.classList.remove(`${base}--indicador`);
    };
  }, [base]);

  return <span ref={ref} className={`${base}-indicador`} aria-hidden="true" />;
}

/**
 * Não mede a navegação escondida pela largura da tela; quando ela aparece, o ResizeObserver chama de
 * novo. Na primeira vez e depois de redimensionar, `data-parado` tira a transição por um quadro.
 */
function posicionarIndicador(el: HTMLElement, nav: HTMLElement, base: string, semDeslizar: boolean) {
  const desktop = window.matchMedia("(min-width: 1024px)").matches;
  const escondida = base === "mz-barra-inf" ? desktop : !desktop && nav.closest(".mz-so-desktop") !== null;
  if (escondida) return;
  const primeiraVez = !nav.classList.contains(`${base}--indicador`);
  const item = nav.querySelector<HTMLElement>(`.${base}-item--ativo`);
  if (!item) {
    el.style.visibility = "hidden";
    nav.classList.add(`${base}--indicador`);
    return;
  }
  const r = item.getBoundingClientRect();
  const n = nav.getBoundingClientRect();
  const x = r.left - n.left - nav.clientLeft + nav.scrollLeft;
  const y = r.top - n.top - nav.clientTop + nav.scrollTop;
  const parado = semDeslizar || primeiraVez || el.style.visibility === "hidden";
  if (parado) el.dataset.parado = "";
  const largura = `${r.width}px`;
  const altura = `${r.height}px`;
  if (el.style.width !== largura) el.style.width = largura;
  if (el.style.height !== altura) el.style.height = altura;
  el.style.transform = `translate(${x}px, ${y}px)`;
  el.style.visibility = "";
  nav.classList.add(`${base}--indicador`);
  if (parado) requestAnimationFrame(() => delete el.dataset.parado);
}

function useSaiuDaVista(ref: RefObject<HTMLElement | null>, margemTopo: number) {
  const [saiu, setSaiu] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => setSaiu(!e!.isIntersecting && e!.boundingClientRect.top < margemTopo), {
      rootMargin: `-${margemTopo}px 0px 0px 0px`,
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [ref, margemTopo]);
  return saiu;
}

export function BarraSuperior({
  titulo,
  subtitulo,
  raiz,
  marca,
  voltar,
  aoVoltar,
  fechar,
  acoes,
  children,
}: {
  titulo: ReactNode;
  subtitulo?: ReactNode;
  raiz?: boolean;
  marca?: boolean;
  voltar?: string;
  aoVoltar?: () => void;
  fechar?: string;
  acoes?: ReactNode;
  children?: ReactNode;
}) {
  const vigiado = useRef<HTMLDivElement>(null);
  const temContexto = Boolean(subtitulo || children);
  const rolada = useSaiuDaVista(vigiado, raiz ? 48 : 56);

  if (raiz) {
    return (
      <>
        <header className={cx("mz-barra-sup", "mz-barra-sup--raiz", "mz-so-celular", rolada && "mz-barra-sup--rolada")}>
          <div className="mz-barra-sup-linha">
            <div className="mz-barra-sup-inicio">
              {marca ? <Marca linha={null} /> : null}
              <span className={cx("mz-barra-sup-titulo", rolada ? "mz-barra-sup-titulo--visivel" : "mz-barra-sup-titulo--oculto")} aria-hidden="true">
                {titulo}
              </span>
            </div>
            {acoes ? <div className="mz-barra-sup-acoes">{acoes}</div> : null}
          </div>
        </header>
        <div className="mz-titulo-grande mz-so-celular" ref={vigiado}>
          <h1 className="mz-titulo-pagina">{titulo}</h1>
          {subtitulo ? <p className="mz-barra-sup-sub">{subtitulo}</p> : null}
          {children}
        </div>
      </>
    );
  }
  return (
    <>
      <header className={cx("mz-barra-sup", "mz-so-celular", temContexto && !rolada && "mz-barra-sup--com-contexto")}>
        <div className="mz-barra-sup-linha">
          {aoVoltar ? (
            <BotaoIcone icone="arrow-left" rotulo="Voltar" onClick={aoVoltar} />
          ) : voltar ? (
            <BotaoIconeLink icone="arrow-left" rotulo="Voltar" href={voltar} />
          ) : (
            <span className="mz-barra-sup-respiro" />
          )}
          <h1 className="mz-barra-sup-titulo">{titulo}</h1>
          {acoes || fechar ? (
            <div className="mz-barra-sup-acoes">
              {acoes}
              {fechar ? <BotaoIconeLink icone="xmark" rotulo="Fechar" href={fechar} /> : null}
            </div>
          ) : null}
        </div>
      </header>
      {temContexto ? (
        <div className="mz-barra-sup-contexto mz-barra-sup-contexto--solto mz-so-celular" ref={vigiado}>
          {subtitulo ? <p className="mz-barra-sup-sub">{subtitulo}</p> : null}
          {children}
        </div>
      ) : null}
    </>
  );
}

export function BarraSuperiorDesktop({
  contexto,
  usuario,
  perfil,
  itensConta,
  inicio = "/",
}: {
  contexto?: ReactNode;
  usuario: string;
  perfil: string;
  itensConta: ItemMenu[];
  inicio?: string;
}) {
  return (
    <header className="mz-barra-desk mz-so-desktop">
      <div className="mz-barra-desk-esq">
        <Link href={inicio} className="mz-barra-desk-marca">
          <Marca simbolo linha={null} />
          <span className="mz-vh">, início</span>
        </Link>
        {contexto ? <span className="mz-barra-desk-contexto">{contexto}</span> : null}
      </div>
      <MenuAcoes
        itens={itensConta}
        titulo={usuario}
        rotulo="Conta"
        gatilho={
          <>
            <span className="mz-barra-desk-conta-textos">
              <span className="mz-barra-desk-nome">{usuario}</span>
              <span className="mz-barra-desk-perfil">{perfil}</span>
            </span>
            <Icone nome="chevron-down" tamanho={18} />
          </>
        }
      />
    </header>
  );
}

function useAlturaOcupada(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const raiz = document.documentElement;
    const medir = () => {
      if (el.getClientRects().length === 0) return raiz.style.removeProperty("--barra-inferior-ocupada");
      const altura = el.offsetHeight - parseFloat(getComputedStyle(el).paddingBottom) + 8;
      raiz.style.setProperty("--barra-inferior-ocupada", `${Math.round(altura)}px`);
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => {
      observador.disconnect();
      raiz.style.removeProperty("--barra-inferior-ocupada");
    };
  }, [ref]);
}

export function BarraInferior({
  itens,
  ativo,
  aoAbrirMais,
  maisAberto,
}: {
  itens: DestinoNavegacao[];
  ativo?: string;
  aoAbrirMais: () => void;
  maisAberto?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  useAlturaOcupada(ref);
  return (
    <nav ref={ref} className="mz-barra-inf" aria-label="Navegação principal">
      <IndicadorAtivo base="mz-barra-inf" chave={`${ativo ?? ""}|${maisAberto ? "mais" : ""}`} />
      {itens.map((d) => (
        <Link
          key={d.id}
          href={d.href}
          className={cx("mz-barra-inf-item", d.id === ativo && "mz-barra-inf-item--ativo")}
          aria-current={d.id === ativo ? "page" : undefined}
        >
          <span className="mz-barra-inf-icone">
            <Icone nome={d.icone} tamanho={24} />
          </span>
          <span className="mz-barra-inf-rotulo">{d.rotulo}</span>
        </Link>
      ))}
      <button
        type="button"
        className={cx("mz-barra-inf-item", (ativo === "mais" || maisAberto) && "mz-barra-inf-item--ativo")}
        aria-haspopup="dialog"
        aria-expanded={maisAberto ?? false}
        aria-current={ativo === "mais" ? "true" : undefined}
        onClick={aoAbrirMais}
      >
        <span className="mz-barra-inf-icone">
          <Icone nome="ellipsis" tamanho={24} />
        </span>
        <span className="mz-barra-inf-rotulo">Mais</span>
      </button>
    </nav>
  );
}

export interface ItemPeriodo {
  id: string;
  rotulo: string;
  completo?: boolean;
  vazio?: boolean;
}

export function NavegadorPeriodos({ itens, rotulo = "Períodos" }: { itens: ItemPeriodo[]; rotulo?: string }) {
  const [ativo, setAtivo] = useState(itens[0]?.id);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let quadro = 0;
    const medir = () => {
      quadro = 0;
      const nav = navRef.current;
      if (!nav) return;
      const limite = nav.getBoundingClientRect().bottom + 16;
      let atual = itens[0]?.id;
      for (const it of itens) {
        const secao = document.getElementById(it.id);
        if (secao && secao.getBoundingClientRect().top <= limite) atual = it.id;
      }
      setAtivo(atual);
    };
    const aoRolar = () => {
      if (!quadro) quadro = requestAnimationFrame(medir);
    };
    medir();
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => {
      window.removeEventListener("scroll", aoRolar);
      cancelAnimationFrame(quadro);
    };
  }, [itens]);

  useEffect(() => {
    const nav = navRef.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current="true"]');
    if (nav && el) levarAVista(nav, el, "smooth");
  }, [ativo]);

  const ir = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    const secao = document.getElementById(id);
    const nav = navRef.current;
    if (!secao || !nav) return;
    e.preventDefault();
    const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const topo = secao.getBoundingClientRect().top + window.scrollY - nav.getBoundingClientRect().bottom - 8;
    window.scrollTo({ top: Math.max(topo, 0), behavior: reduzido ? "auto" : "smooth" });
    const alvo = secao.querySelector<HTMLElement>("h2, h3") ?? secao;
    if (!alvo.hasAttribute("tabindex")) alvo.setAttribute("tabindex", "-1");
    alvo.focus({ preventScroll: true });
    setAtivo(id);
  };

  return (
    <nav className="mz-nav-periodos" aria-label={rotulo} ref={navRef}>
      {itens.map((it) => (
        <a
          key={it.id}
          href={`#${it.id}`}
          className={cx("mz-nav-periodo", it.id === ativo && "mz-nav-periodo--ativo", it.vazio && "mz-nav-periodo--vazio")}
          aria-current={it.id === ativo ? "true" : undefined}
          onClick={(e) => ir(e, it.id)}
        >
          <span>{it.rotulo}</span>
          {it.completo ? <Icone nome="check" tamanho={14} rotulo="completo" /> : null}
        </a>
      ))}
    </nav>
  );
}
