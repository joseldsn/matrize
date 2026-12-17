"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

import { useNavegar } from "@/lib/use-transicao-vigiada";

import { Icone } from "./base";
import { depoisDoHistorico, Folha, useDesktop } from "./camadas";
import type { NomeIcone } from "./icones";
import { cx } from "./util";

export interface ItemMenu {
  rotulo: string;
  icone?: NomeIcone;
  perigo?: boolean;
  motivo?: string;
  href?: string;
  aoSelecionar?: () => void;
}

export function MenuAcoes({
  itens,
  titulo,
  rotulo = "Mais ações",
  icone = "ellipsis-vertical",
  pequeno,
  gatilho,
}: {
  itens: ItemMenu[];
  titulo?: string;
  rotulo?: string;
  icone?: NomeIcone;
  pequeno?: boolean;
  gatilho?: ReactNode;
}) {
  const desktop = useDesktop();
  const [aberto, setAberto] = useState(false);
  const [foco, setFoco] = useState(0);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { push } = useNavegar();
  const menuId = useId();

  const normais = itens.filter((i) => !i.perigo);
  const perigosas = itens.filter((i) => i.perigo);
  const ordem = [...normais, ...perigosas];
  const suspenso = desktop !== false;

  const fechar = useCallback((devolverFoco: boolean) => {
    setAberto(false);
    if (devolverFoco) botaoRef.current?.focus();
  }, []);

  const escolhido = useRef<ItemMenu | null>(null);
  const selecionar = (item: ItemMenu) => {
    if (item.motivo) return;
    escolhido.current = item;
    setAberto(false);
  };
  useEffect(() => {
    const item = escolhido.current;
    if (aberto || !item) return;
    escolhido.current = null;
    depoisDoHistorico(() => {
      if (item.href) push(item.href);
      else item.aoSelecionar?.();
    });
  }, [aberto, push]);

  const abrir = (primeiro: "primeiro" | "ultimo" = "primeiro") => {
    setFoco(primeiro === "primeiro" ? 0 : ordem.length - 1);
    setAberto(true);
  };

  return (
    <>
      <button
        ref={botaoRef}
        type="button"
        className={gatilho ? "mz-barra-desk-conta" : cx("mz-btn-icone", pequeno && "mz-btn-icone--pequeno")}
        aria-label={gatilho ? undefined : rotulo}
        title={gatilho ? undefined : rotulo}
        aria-haspopup={suspenso ? "menu" : "dialog"}
        aria-expanded={aberto}
        aria-controls={aberto && suspenso ? menuId : undefined}
        onClick={() => (aberto ? fechar(false) : abrir())}
        onKeyDown={(e) => {
          if (!suspenso) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            abrir("primeiro");
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            abrir("ultimo");
          }
        }}
      >
        {gatilho ?? <Icone nome={icone} tamanho={pequeno ? 18 : 20} />}
      </button>
      {aberto && suspenso ? (
        <MenuSuspenso
          id={menuId}
          refMenu={menuRef}
          ancora={botaoRef}
          rotulo={titulo ?? rotulo}
          normais={normais}
          perigosas={perigosas}
          foco={foco}
          setFoco={setFoco}
          aoFechar={fechar}
          aoSelecionar={selecionar}
        />
      ) : null}
      {!suspenso ? (
        <Folha aberta={aberto} aoFechar={() => setAberto(false)} titulo={titulo ?? rotulo} altura="auto" alca={false}>
          <div className="mz-menu mz-menu--folha">
            <ListaItens itens={normais} aoSelecionar={selecionar} />
            {perigosas.length ? <ListaItens itens={perigosas} perigo aoSelecionar={selecionar} /> : null}
          </div>
        </Folha>
      ) : null}
    </>
  );
}

function ListaItens({
  itens,
  perigo,
  aoSelecionar,
  papel,
  deslocamento = 0,
  foco,
  refItem,
}: {
  itens: ItemMenu[];
  perigo?: boolean;
  aoSelecionar: (item: ItemMenu) => void;
  papel?: "menu";
  deslocamento?: number;
  foco?: number;
  refItem?: (i: number, el: HTMLElement | null) => void;
}) {
  const base = useId();
  return (
    <ul className={cx("mz-menu-lista", perigo && "mz-menu-lista--perigo")} role={papel ? "none" : undefined}>
      {itens.map((item, k) => {
        const i = deslocamento + k;
        const motivoId = `${base}-${k}`;
        const conteudo = (
          <>
            {item.icone ? <Icone nome={item.icone} tamanho={20} /> : null}
            <span className="mz-menu-item-textos">
              <span>{item.rotulo}</span>
              {item.motivo ? (
                <span className="mz-menu-item-motivo" id={motivoId}>
                  {item.motivo}
                </span>
              ) : null}
            </span>
          </>
        );
        const comum = {
          className: cx("mz-menu-item", item.perigo && "mz-menu-item--perigo"),
          role: papel ? ("menuitem" as const) : undefined,
          tabIndex: papel ? (i === foco ? 0 : -1) : undefined,
          "aria-disabled": item.motivo ? true : undefined,
          "aria-describedby": item.motivo ? motivoId : undefined,
        };
        return (
          <li key={k} className="mz-menu-item-li" role={papel ? "none" : undefined}>
            <button
              {...comum}
              ref={(el) => refItem?.(i, el)}
              type="button"
              onClick={() => aoSelecionar(item)}
            >
              {conteudo}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function MenuSuspenso({
  id,
  refMenu,
  ancora,
  rotulo,
  normais,
  perigosas,
  foco,
  setFoco,
  aoFechar,
  aoSelecionar,
}: {
  id: string;
  refMenu: RefObject<HTMLDivElement | null>;
  ancora: RefObject<HTMLButtonElement | null>;
  rotulo: string;
  normais: ItemMenu[];
  perigosas: ItemMenu[];
  foco: number;
  setFoco: (i: number) => void;
  aoFechar: (devolverFoco: boolean) => void;
  aoSelecionar: (item: ItemMenu) => void;
}) {
  const itensRef = useRef<Array<HTMLElement | null>>([]);
  const total = normais.length + perigosas.length;
  const focoInicial = useRef(foco);

  useLayoutEffect(() => {
    const posicionar = () => {
      const botao = ancora.current?.getBoundingClientRect();
      const menu = refMenu.current;
      if (!botao || !menu) return;
      const { offsetWidth: largura, offsetHeight: altura } = menu;
      const margem = 8;
      const left = Math.min(Math.max(botao.right - largura, margem), window.innerWidth - largura - margem);
      let top = botao.bottom + 4;
      if (top + altura > window.innerHeight - margem && botao.top - 4 - altura > margem) top = botao.top - 4 - altura;
      menu.style.top = `${top}px`;
      menu.style.left = `${left}px`;
      menu.style.visibility = "visible";
    };
    posicionar();
    itensRef.current[focoInicial.current]?.focus();
    window.addEventListener("resize", posicionar);
    window.addEventListener("scroll", posicionar, true);
    return () => {
      window.removeEventListener("resize", posicionar);
      window.removeEventListener("scroll", posicionar, true);
    };
  }, [ancora, refMenu]);

  useEffect(() => {
    itensRef.current[foco]?.focus();
  }, [foco]);

  useEffect(() => {
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node;
      if (refMenu.current?.contains(alvo) || ancora.current?.contains(alvo)) return;
      aoFechar(false);
    };
    document.addEventListener("pointerdown", fora, true);
    return () => document.removeEventListener("pointerdown", fora, true);
  }, [aoFechar, ancora, refMenu]);

  const aoTeclar = (e: KeyboardEvent<HTMLDivElement>) => {
    const mover = (i: number) => {
      e.preventDefault();
      setFoco((i + total) % total);
    };
    switch (e.key) {
      case "ArrowDown":
        return mover(foco + 1);
      case "ArrowUp":
        return mover(foco - 1);
      case "Home":
        return mover(0);
      case "End":
        return mover(total - 1);
      case "Escape":
        e.preventDefault();
        e.stopPropagation();
        return aoFechar(true);
      case "Tab":
        e.preventDefault();
        return aoFechar(true);
    }
  };

  return createPortal(
    <div
      ref={refMenu}
      id={id}
      className="mz-menu mz-menu-flutuante"
      role="menu"
      aria-label={rotulo}
      onKeyDown={aoTeclar}
    >
      <ListaItens
        itens={normais}
        papel="menu"
        foco={foco}
        aoSelecionar={aoSelecionar}
        refItem={(i, el) => {
          itensRef.current[i] = el;
        }}
      />
      {perigosas.length ? (
        <ListaItens
          itens={perigosas}
          perigo
          papel="menu"
          deslocamento={normais.length}
          foco={foco}
          aoSelecionar={aoSelecionar}
          refItem={(i, el) => {
            itensRef.current[i] = el;
          }}
        />
      ) : null}
    </div>,
    document.body,
  );
}
