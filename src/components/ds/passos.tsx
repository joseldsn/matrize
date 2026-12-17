import type { CSSProperties, ReactNode } from "react";

import { Icone } from "./base";
import { BotaoLink } from "./botao";
import { cx } from "./util";

export type EstadoPasso = "feito" | "atual" | "disponivel" | "bloqueado";

const ESTADO_FALADO: Record<EstadoPasso, string> = {
  feito: "feito",
  atual: "próximo",
  disponivel: "disponível",
  bloqueado: "indisponível",
};

const ESTADO_NO_INDICADOR: Record<EstadoPasso, string> = {
  feito: "feito",
  atual: "a fazer",
  disponivel: "a fazer",
  bloqueado: "indisponível",
};

export function IndicadorPassos({
  rotulo,
  passos,
  ativo,
}: {
  rotulo: string;
  passos: ReadonlyArray<{ numero: number; rotulo: string; estado: EstadoPasso }>;
  ativo: number;
}) {
  return (
    <ol className="mz-indicador-passos" aria-label={rotulo} style={{ "--mz-indicador-colunas": String(passos.length) } as CSSProperties}>
      {passos.map((p) => (
        <li
          key={p.numero}
          className={cx("mz-indicador-passo", `mz-indicador-passo--${p.estado}`, p.numero === ativo && "mz-indicador-passo--ativo")}
          aria-current={p.numero === ativo ? "step" : undefined}
        >
          <span className="mz-indicador-passo-num" aria-hidden="true">
            {p.estado === "feito" ? <Icone nome="check" tamanho={14} /> : p.numero}
          </span>
          <span className="mz-indicador-passo-rotulo">
            <span className="mz-vh">
              Passo {p.numero} de {passos.length}, {ESTADO_NO_INDICADOR[p.estado]}:{" "}
            </span>
            {p.rotulo}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function ListaPassos({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <ol className="mz-lista mz-passos-inicio" aria-label={rotulo}>
      {children}
    </ol>
  );
}

export function Passo({
  numero,
  titulo,
  texto,
  estado,
  motivo,
  detalhe,
  consequencia,
  acoes = [],
  children,
}: {
  numero: number;
  titulo: string;
  texto?: string;
  estado: EstadoPasso;
  motivo?: string;
  detalhe?: string;
  consequencia?: string;
  acoes?: ReadonlyArray<{ rotulo: string; href: string }>;
  children?: ReactNode;
}) {
  const livre = estado === "atual" || estado === "disponivel";
  return (
    <li className={cx("mz-passo-inicio", `mz-passo-inicio--${estado}`)} aria-current={estado === "atual" ? "step" : undefined}>
      <span className="mz-passo-inicio-num" aria-hidden="true">
        {estado === "feito" ? <Icone nome="check" tamanho={14} /> : numero}
      </span>
      <div className="mz-passo-inicio-corpo">
        <div className="mz-passo-inicio-cabeca">
          <h2 className="mz-passo-inicio-titulo">
            <span className="mz-vh">
              Passo {numero}, {ESTADO_FALADO[estado]}:{" "}
            </span>
            {titulo}
          </h2>
          {estado === "feito" ? (
            detalhe ? <p className="mz-texto-secundario">{detalhe}</p> : null
          ) : texto ? (
            <p className="mz-texto-secundario">{texto}</p>
          ) : null}
          {livre && detalhe ? <p className="mz-legenda">{detalhe}</p> : null}
          {livre && consequencia ? <p className="mz-legenda">{consequencia}</p> : null}
          {estado === "bloqueado" && motivo ? (
            <p className="mz-legenda mz-passo-inicio-motivo">
              <Icone nome="lock" tamanho={14} />
              {motivo}
            </p>
          ) : null}
        </div>
        {children}
        {livre && acoes.length ? (
          <div className="mz-fila mz-fila--folgada">
            {acoes.map((a, i) => (
              <BotaoLink
                key={a.href}
                href={a.href}
                tamanho="compacto"
                variante={i === 0 && estado === "atual" ? "primario" : "secundario"}
              >
                {a.rotulo}
              </BotaoLink>
            ))}
          </div>
        ) : null}
      </div>
    </li>
  );
}
