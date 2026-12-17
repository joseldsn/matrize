"use client";

import { Fragment, useEffect, useId, useRef, type ReactNode } from "react";

import { Icone } from "./base";
import { BotaoIcone } from "./botao";
import { focarTituloDaPagina } from "./camadas-gerenciador";
import type { ChoqueOferta } from "./cartoes";
import { cx } from "./util";

export function Bandeja({
  titulo,
  sobre,
  aoFechar,
  rotuloFechar = "Fechar",
  focar = 0,
  acoes,
  rodape,
  className,
  children,
}: {
  titulo: ReactNode;
  sobre?: ReactNode;
  aoFechar: () => void;
  rotuloFechar?: string;
  focar?: number;
  acoes?: ReactNode;
  rodape?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const tituloId = useId();
  const origem = useRef<Element | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const raiz = document.documentElement;
    const medir = () => {
      if (el.getClientRects().length === 0) return raiz.style.removeProperty("--bandeja-ocupada");
      raiz.style.setProperty("--bandeja-ocupada", `${Math.round(el.offsetHeight)}px`);
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => {
      observador.disconnect();
      raiz.style.removeProperty("--bandeja-ocupada");
    };
  }, []);

  useEffect(() => {
    if (!focar) return;
    const quadro = requestAnimationFrame(() => {
      const ativo = document.activeElement;
      if (ativo && ativo !== document.body && !ref.current?.contains(ativo)) origem.current = ativo;
      tituloRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(quadro);
  }, [focar]);

  const fechar = () => {
    const destino = origem.current;
    aoFechar();
    requestAnimationFrame(() => {
      if (destino instanceof HTMLElement && destino.isConnected && destino.getClientRects().length > 0) {
        destino.focus({ preventScroll: true });
      } else {
        focarTituloDaPagina();
      }
    });
  };

  return (
    <section
      ref={ref}
      className={cx("mz-bandeja", className)}
      aria-labelledby={tituloId}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.defaultPrevented) {
          e.preventDefault();
          fechar();
        }
      }}
    >
      <div className="mz-bandeja-cabecalho">
        <div className="mz-folha-titulos">
          <h2 className="mz-folha-titulo" id={tituloId} tabIndex={-1} ref={tituloRef}>
            {titulo}
          </h2>
          {sobre ? <p className="mz-bandeja-sobre">{sobre}</p> : null}
        </div>
        {acoes ? <div className="mz-bandeja-acoes">{acoes}</div> : null}
        <BotaoIcone icone="xmark" rotulo={rotuloFechar} tamanho="pequeno" onClick={fechar} />
      </div>
      <div className="mz-bandeja-conteudo">{children}</div>
      {rodape ? <div className="mz-bandeja-rodape">{rodape}</div> : null}
    </section>
  );
}

export function GrupoAlternativas({
  id,
  titulo,
  nota,
  children,
}: {
  id: string;
  titulo: ReactNode;
  nota?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mz-alternativas" aria-labelledby={id}>
      <div className="mz-alternativas-cabecalho">
        <h3 className="mz-alternativas-titulo" id={id}>
          {titulo}
        </h3>
        {nota ? <p className="mz-alternativas-nota">{nota}</p> : null}
      </div>
      <ul className="mz-alternativas-lista">{children}</ul>
    </section>
  );
}

export function EstadoAlternativa({ choques }: { choques: readonly ChoqueOferta[] | null }) {
  if (!choques?.length) {
    return (
      <span className="mz-alternativa-estado mz-alternativa-estado--livre">
        <Icone nome="circle-check" tamanho={16} rotulo="Sem conflito" />
      </span>
    );
  }
  return (
    <span
      className="mz-alternativa-estado mz-alternativa-estado--conflito"
      title={choques.map((c) => `${c.codigo} ${c.nome} (${c.quando})`).join("\n")}
    >
      <Icone nome="triangle-exclamation" tamanho={16} />
      <span className="mz-vh">Conflita com </span>
      <span>{choques.map((c) => c.codigo).join(", ")}</span>
    </span>
  );
}

interface LinhaAlternativa {
  rotulo: ReactNode;
  horarios?: ReactNode;
  estado?: ReactNode;
  extra?: ReactNode;
}

function Horarios({ texto }: { texto: ReactNode }) {
  if (typeof texto !== "string") return texto;
  return texto.split(" · ").map((parte, i) => (
    <Fragment key={i}>
      {i > 0 ? " · " : null}
      <span className="mz-nowrap">{parte}</span>
    </Fragment>
  ));
}

function ConteudoAlternativa({ rotulo, horarios, estado, extra }: LinhaAlternativa) {
  return (
    <>
      <span className="mz-alternativa-rotulo">{rotulo}</span>
      {horarios ? (
        <span className="mz-alternativa-horarios">
          <Horarios texto={horarios} />
        </span>
      ) : null}
      {estado}
      {extra}
    </>
  );
}

export function Alternativa({ acao, ...linha }: LinhaAlternativa & { acao?: ReactNode }) {
  return (
    <li className="mz-alternativa">
      <div className="mz-alternativa-linha">
        <ConteudoAlternativa {...linha} />
        {acao ? <span className="mz-alternativa-fim">{acao}</span> : null}
      </div>
    </li>
  );
}

export function AlternativaComDetalhe({
  id,
  aberta,
  aoAlternar,
  detalhe,
  acao,
  ...linha
}: LinhaAlternativa & {
  id: string;
  aberta: boolean;
  aoAlternar: () => void;
  detalhe: ReactNode;
  acao?: ReactNode;
}) {
  const alternar = (
    <button
      type="button"
      id={`${id}-botao`}
      className="mz-alternativa-linha mz-alternativa-linha--botao"
      aria-expanded={aberta}
      aria-controls={id}
      onClick={aoAlternar}
    >
      <ConteudoAlternativa {...linha} />
      <span className="mz-alternativa-fim">
        <Icone nome="chevron-down" tamanho={16} className="mz-alternativa-chevron" />
      </span>
    </button>
  );
  return (
    <li className="mz-alternativa">
      {acao ? (
        <div className="mz-alternativa-com-acao">
          {alternar}
          {acao}
        </div>
      ) : (
        alternar
      )}
      <ul className="mz-alternativa-detalhe" id={id} hidden={!aberta}>
        {detalhe}
      </ul>
    </li>
  );
}
