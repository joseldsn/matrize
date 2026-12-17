"use client";

import { useEffect, useRef } from "react";

import { Icone } from "./base";
import { cx } from "./util";

export function CaixaMarcacaoGrupo({
  rotulo,
  marcada,
  mista,
  desabilitada,
  aoMudar,
}: {
  rotulo: string;
  marcada: boolean;
  mista: boolean;
  desabilitada?: boolean;
  aoMudar: (marcada: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = mista;
  }, [mista]);
  return (
    <label className={cx("mz-caixa-rotulo", desabilitada && "mz-caixa-rotulo--desab")}>
      <input
        ref={ref}
        type="checkbox"
        className="mz-vh"
        checked={marcada}
        disabled={desabilitada || undefined}
        onChange={(e) => aoMudar(e.target.checked)}
      />
      <span className="mz-caixa" aria-hidden="true">
        <Icone nome={mista ? "minus" : "check"} tamanho={14} />
      </span>
      <span className="mz-vh">{rotulo}</span>
    </label>
  );
}
