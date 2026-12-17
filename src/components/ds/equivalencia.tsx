"use client";

import { useId, useState, type ReactNode } from "react";

import { Icone, Marcador, Selo } from "./base";
import { cx, horas, type CorDs } from "./util";

export interface DisciplinaComparada {
  chave: string;
  codigo: string | null;
  nome: string;
  horas?: number | null;
  cor?: CorDs | null;
  carater?: string | null;
  periodo?: string | null;
  inativa?: boolean;
  ementa?: string | null;
}

export interface LadoEquivalencia {
  contexto?: ReactNode;
  disciplinas: DisciplinaComparada[];
}

function Ementa({ texto }: { texto: string }) {
  const [aberta, setAberta] = useState(false);
  const id = useId();
  return (
    <>
      <button type="button" className="mz-link-botao" aria-expanded={aberta} aria-controls={id} onClick={() => setAberta((a) => !a)}>
        {aberta ? "Ocultar ementa" : "Ver ementa"}
        <Icone nome={aberta ? "chevron-up" : "chevron-down"} tamanho={16} />
      </button>
      {aberta ? (
        <p className="mz-equiv-ementa" id={id}>
          {texto}
        </p>
      ) : null}
    </>
  );
}

function BlocoEquivalencia({ titulo, lado }: { titulo: string; lado: LadoEquivalencia }) {
  return (
    <section className="mz-equiv-bloco" aria-label={titulo}>
      <h3 className="mz-equiv-titulo">{titulo}</h3>
      {lado.contexto ? <p className="mz-equiv-contexto">{lado.contexto}</p> : null}
      <ul className="mz-equiv-lista">
        {lado.disciplinas.map((d) => (
          <li key={d.chave} className="mz-equiv-disc">
            <span className="mz-cartao-linha-topo">
              {d.cor ? <Marcador cor={d.cor} /> : null}
              {d.codigo ? <span className="mz-codigo">{d.codigo}</span> : null}
              {d.horas ? <span className="mz-cartao-horas">{horas(d.horas)}</span> : null}
            </span>
            <span className="mz-cartao-nome">{d.nome}</span>
            {d.carater || d.periodo ? <span className="mz-linha-meta">{[d.carater, d.periodo].filter(Boolean).join(" · ")}</span> : null}
            {d.inativa ? <Selo status="inativa" rotulo="Inativa no catálogo" forma="preenchido" /> : null}
            {d.ementa === undefined ? null : d.ementa ? (
              <Ementa texto={d.ementa} />
            ) : (
              <span className="mz-equiv-sem-ementa">
                <Icone nome="triangle-exclamation" tamanho={14} />
                Sem ementa
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ComparacaoEquivalencia({
  origem,
  equivalente,
  cobertura,
  orientacao = "vertical",
  rotuloOrigem = "Origem",
  rotuloEquivalente = "Equivalente",
  rotuloSeta,
}: {
  origem: LadoEquivalencia;
  equivalente: LadoEquivalencia;
  cobertura?: { percentual: number; texto: ReactNode } | null;
  orientacao?: "vertical" | "horizontal" | "adaptavel";
  rotuloOrigem?: string;
  rotuloEquivalente?: string;
  rotuloSeta?: string;
}) {
  const horizontal = orientacao === "horizontal";
  const pct = cobertura ? Math.max(0, Math.min(Math.round(cobertura.percentual), 100)) : 0;
  return (
    <div className={cx("mz-equiv", `mz-equiv--${orientacao}`)}>
      <div className="mz-equiv-lados">
        <BlocoEquivalencia titulo={rotuloOrigem} lado={origem} />
        <span className="mz-equiv-seta" aria-hidden={rotuloSeta ? undefined : true}>
          <Icone nome={horizontal ? "arrow-right" : "arrow-down"} tamanho={20} />
          {rotuloSeta ? <span className={horizontal ? "mz-vh" : "mz-equiv-seta-texto"}>{rotuloSeta}</span> : null}
        </span>
        <BlocoEquivalencia titulo={rotuloEquivalente} lado={equivalente} />
      </div>
      {cobertura ? (
        <div className="mz-equiv-cobertura">
          <span className="mz-campo-rotulo">Cobertura de carga horária</span>
          <span className="mz-equiv-cob-barra" role="img" aria-label={`${pct}% de cobertura`}>
            <span style={{ width: `${pct}%` }} />
          </span>
          <span className="mz-equiv-cob-texto">
            <span className="mz-numero-pequeno">{pct}%</span> {cobertura.texto}
          </span>
        </div>
      ) : null}
    </div>
  );
}
