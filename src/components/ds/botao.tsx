import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

import { Icone } from "./base";
import type { NomeIcone } from "./icones";
import { LinkVigiado as Link } from "./link-vigiado";
import { cx, type Tom } from "./util";

export type VarianteBotao = "primario" | "secundario" | "terciario" | "perigo" | "perigo-secundario";

interface AparenciaBotao {
  variante?: VarianteBotao;
  tamanho?: "compacto" | "denso";
  icone?: NomeIcone;
  iconeDireita?: NomeIcone;
  larguraTotal?: boolean;
  className?: string;
  children: ReactNode;
}

function classesBotao({ variante = "primario", tamanho, larguraTotal, className }: AparenciaBotao, carregando?: boolean) {
  return cx(
    "mz-btn",
    `mz-btn--${variante}`,
    tamanho && `mz-btn--${tamanho}`,
    larguraTotal && "mz-btn--total",
    carregando && "mz-btn--carregando",
    className,
  );
}

function ConteudoBotao({ icone, iconeDireita, carregando, children }: Pick<AparenciaBotao, "icone" | "iconeDireita" | "children"> & { carregando?: boolean }) {
  return (
    <>
      {carregando ? (
        <Icone nome="circle-notch" tamanho={18} className="mz-girando" />
      ) : icone ? (
        <Icone nome={icone} tamanho={18} />
      ) : null}
      <span>{children}</span>
      {iconeDireita ? <Icone nome={iconeDireita} tamanho={18} /> : null}
    </>
  );
}

export type BotaoProps = AparenciaBotao &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children" | "type"> & {
    carregando?: boolean;
    desabilitado?: boolean;
    tipo?: "button" | "submit";
  };

export function Botao({
  variante,
  tamanho,
  icone,
  iconeDireita,
  larguraTotal,
  className,
  children,
  carregando,
  desabilitado,
  tipo = "button",
  ...resto
}: BotaoProps) {
  return (
    <button
      {...resto}
      type={tipo}
      className={classesBotao({ variante, tamanho, larguraTotal, className, children }, carregando)}
      disabled={desabilitado || undefined}
      aria-busy={carregando || undefined}
    >
      <ConteudoBotao icone={icone} iconeDireita={iconeDireita} carregando={carregando}>
        {children}
      </ConteudoBotao>
    </button>
  );
}

export function BotaoIndisponivel({
  motivo,
  idMotivo,
  ...props
}: Omit<BotaoProps, "onClick" | "desabilitado" | "carregando" | "tipo"> & { motivo: string; idMotivo: string }) {
  return (
    <span className="mz-acao-indisponivel">
      <Botao {...props} aria-disabled="true" aria-describedby={idMotivo} />
      <span className="mz-acao-indisponivel-motivo" id={idMotivo}>
        <Icone nome="lock" tamanho={14} />
        {motivo}
      </span>
    </span>
  );
}

export type BotaoLinkProps = AparenciaBotao &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "children" | "href"> & {
    href: string;
    scroll?: boolean;
  };

export function BotaoLink({
  variante,
  tamanho,
  icone,
  iconeDireita,
  larguraTotal,
  className,
  children,
  href,
  scroll,
  ...resto
}: BotaoLinkProps) {
  return (
    <Link {...resto} href={href} scroll={scroll} className={classesBotao({ variante, tamanho, larguraTotal, className, children })}>
      <ConteudoBotao icone={icone} iconeDireita={iconeDireita}>
        {children}
      </ConteudoBotao>
    </Link>
  );
}

export type BotaoIconeProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "type"> & {
  icone: NomeIcone;
  rotulo: string;
  tamanho?: "pequeno";
  tom?: Tom;
  tipo?: "button" | "submit";
};

export function BotaoIcone({ icone, rotulo, tamanho, tom, tipo = "button", className, ...resto }: BotaoIconeProps) {
  return (
    <button
      {...resto}
      type={tipo}
      className={cx("mz-btn-icone", tamanho === "pequeno" && "mz-btn-icone--pequeno", tom && `mz-tom-${tom}`, className)}
      aria-label={rotulo}
      title={rotulo}
    >
      <Icone nome={icone} tamanho={tamanho === "pequeno" ? 18 : 20} />
    </button>
  );
}

export function BotaoIconeLink({
  icone,
  rotulo,
  href,
  tamanho,
  className,
}: {
  icone: NomeIcone;
  rotulo: string;
  href: string;
  tamanho?: "pequeno";
  className?: string;
}) {
  return (
    <Link href={href} className={cx("mz-btn-icone", tamanho === "pequeno" && "mz-btn-icone--pequeno", className)} aria-label={rotulo} title={rotulo}>
      <Icone nome={icone} tamanho={tamanho === "pequeno" ? 18 : 20} />
    </Link>
  );
}

export function BarraAcao({
  resumo,
  empilhada,
  fixa,
  className,
  children,
}: {
  resumo?: ReactNode;
  empilhada?: boolean;
  fixa?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx("mz-barra-acao", empilhada && "mz-barra-acao--empilhada", fixa && "mz-barra-acao--fixa", className)}>
      {resumo ? (
        <span className="mz-barra-acao-resumo" aria-live="polite">
          {resumo}
        </span>
      ) : null}
      <div className="mz-barra-acao-botoes">{children}</div>
    </div>
  );
}
