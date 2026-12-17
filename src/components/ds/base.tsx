import Image from "next/image";
import type { ReactNode } from "react";

import { ICONES, type NomeIcone } from "./icones";
import { STATUS, cx, type CorDs, type Status, type Tom } from "./util";

export function Icone({
  nome,
  tamanho = 20,
  rotulo,
  className,
}: {
  nome: NomeIcone;
  tamanho?: number;
  /** Nome acessível. Sem ele, o ícone é tratado como decorativo (aria-hidden). */
  rotulo?: string;
  className?: string;
}) {
  const [largura, d] = ICONES[nome];
  const lado = Math.max(largura, 576);
  return (
    <svg
      className={cx("mz-icone", className)}
      width={tamanho}
      height={tamanho}
      viewBox={`${(largura - lado) / 2} ${(512 - lado) / 2} ${lado} ${lado}`}
      fill="currentColor"
      role={rotulo ? "img" : undefined}
      aria-label={rotulo || undefined}
      aria-hidden={rotulo ? undefined : true}
      focusable="false"
    >
      <path d={d} />
    </svg>
  );
}

function SimboloMatrize({ tamanho }: { tamanho: number }) {
  return (
    <svg
      className="mz-marca-logo"
      width={tamanho}
      height={tamanho}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <path
        className="mz-marca-logo-base"
        fillRule="evenodd"
        d="M4.5 4V6Q4.5 9.5 8 9.5T11.5 6V4H13.5V6Q13.5 9.5 17 9.5T20.5 6V4H21Q26 4 26 9V21Q26 25 22 25.5L5 27.5Q0 28 0 23V9Q0 4 4 4Z M4 11H9L13 15.6L17 11H22V22H17V17.5L13 22L9 17.5V22H4Z"
      />
      <rect className="mz-marca-logo-base" x="6" y="0" width="4" height="7" rx="2" />
      <rect className="mz-marca-logo-base" x="15" y="0" width="4" height="7" rx="2" />
      <path
        className="mz-marca-logo-destaque"
        d="M28 8Q30 8.8 30.3 11.6L31.9 24Q32.5 29 27 29.55L10 31.6Q6.9 32 5.1 29.5L22.4 27.5Q28 26.8 28 21Z"
      />
    </svg>
  );
}

export function Marca({
  linha = "Universidade Federal de Uberlândia",
  assinatura,
  simbolo = assinatura,
  tamanho = "normal",
}: {
  linha?: string | null;
  assinatura?: boolean;
  simbolo?: boolean;
  tamanho?: "normal" | "grande";
}) {
  const alturaAssinatura = tamanho === "grande" ? 52 : 40;
  const textos = (
    <span className="mz-marca-textos">
      <span className="mz-marca-nome">MATRIZE</span>
      {linha ? <span className="mz-marca-contexto">{linha}</span> : null}
    </span>
  );
  const matrize = simbolo ? (
    <span className="mz-marca-matrize">
      <SimboloMatrize tamanho={tamanho === "grande" ? 44 : 34} />
      {textos}
    </span>
  ) : (
    textos
  );
  return (
    <span
      className={cx(
        "mz-marca",
        assinatura && "mz-marca--assinatura",
        tamanho === "grande" && "mz-marca--grande",
      )}
    >
      {assinatura ? (
        <>
          <Image
            src="/logos/ufu-symbol.png"
            alt="UFU"
            width={alturaAssinatura}
            height={alturaAssinatura}
            className="mz-marca-simbolo"
            priority
            // O otimizador de imagens fica desligado porque o sharp não carrega na CPU do servidor de produção.
            unoptimized
          />
          <span className="mz-marca-divisor" aria-hidden="true" />
        </>
      ) : null}
      {matrize}
    </span>
  );
}

export function Marcador({ cor, inativa }: { cor?: CorDs | null; inativa?: boolean }) {
  return (
    <span
      className={cx("mz-marcador", inativa ? "mz-marcador--inativo" : `mz-disc-${cor ?? "slate"}`)}
      aria-hidden="true"
    />
  );
}

export function EtiquetaCodigo({ children }: { children: ReactNode }) {
  return <span className="mz-etiqueta-codigo">{children}</span>;
}

export function Etiqueta({ icone, children }: { icone?: NomeIcone; children: ReactNode }) {
  return (
    <span className="mz-etiqueta">
      {icone ? <Icone nome={icone} tamanho={14} /> : null}
      {children}
    </span>
  );
}

export function Selo({
  status,
  forma = "linha",
  rotulo,
  tom,
  icone,
  prefixo,
}: {
  status?: Status;
  forma?: "linha" | "preenchido";
  rotulo?: string;
  tom?: Tom;
  icone?: NomeIcone;
  prefixo?: string;
}) {
  const base = status ? STATUS[status] : undefined;
  const r = rotulo ?? base?.rotulo ?? status ?? "";
  const t = tom ?? base?.tom ?? "neutro";
  const ic = icone ?? base?.icone;
  const pre = prefixo ?? (base?.contexto ? "" : "Status: ");
  return (
    <span className={cx("mz-selo", `mz-selo--${forma}`, `mz-tom-${t}`)}>
      {ic ? <Icone nome={ic} tamanho={14} /> : null}
      {pre ? <span className="mz-vh">{pre}</span> : null}
      <span className="mz-selo-texto">{r}</span>
    </span>
  );
}
