import type { ReactNode } from "react";

import { Etiqueta, Icone, Marcador, Selo } from "./base";
import { LinkVigiado as Link } from "./link-vigiado";
import { RELACAO, SemQuebra, cx, horas, type CorDs, type Relacao, type Status } from "./util";

export function AmostraAresta({ tipo = "obrigatorio" }: { tipo?: Relacao }) {
  const tracejado = tipo === "recomendado" ? "6 4" : tipo === "corequisito" ? "2 4" : undefined;
  return (
    <svg className={cx("mz-amostra-aresta", `mz-aresta-${tipo}`)} width="24" height="8" viewBox="0 0 24 8" aria-hidden="true">
      <line x1="0" y1="4" x2="24" y2="4" strokeWidth="2" strokeDasharray={tracejado} strokeLinecap="round" />
    </svg>
  );
}

export interface CartaoLinhaProps {
  codigo?: string | null;
  nome: ReactNode;
  horas?: number | null;
  cor?: CorDs | null;
  status?: Status;
  formaSelo?: "linha" | "preenchido";
  meta?: ReactNode;
  inativa?: boolean;
  relacao?: Relacao;
  selecionada?: boolean;
  href?: string;
  aoClicar?: () => void;
  scroll?: boolean;
  acao?: ReactNode;
  marcacao?: ReactNode;
}

export function CartaoLinha({
  codigo,
  nome,
  horas: carga,
  cor,
  status,
  formaSelo = "linha",
  meta,
  inativa,
  relacao,
  selecionada,
  href,
  aoClicar,
  scroll,
  acao,
  marcacao,
}: CartaoLinhaProps) {
  const corpo = (
    <>
      <span className="mz-cartao-linha-topo">
        <Marcador cor={cor} inativa={inativa} />
        {codigo ? <span className="mz-codigo">{codigo}</span> : null}
        {carga ? <span className="mz-cartao-horas">{horas(carga)}</span> : null}
      </span>
      <span className="mz-cartao-linha-meio">
        <span className="mz-cartao-nome">{nome}</span>
        {status ? <Selo status={status} forma={formaSelo} /> : null}
        {inativa && status !== "inativa" ? <Selo status="inativa" /> : null}
      </span>
      {relacao || meta ? (
        <span className="mz-cartao-meta">
          {relacao ? (
            <span className="mz-relacao">
              <AmostraAresta tipo={relacao} />
              {RELACAO[relacao]}
            </span>
          ) : null}
          {relacao && meta ? <span aria-hidden="true">{" · "}</span> : null}
          {meta}
        </span>
      ) : null}
    </>
  );
  return (
    <div className={cx("mz-cartao-linha", inativa && "mz-inativa", selecionada && "mz-cartao--sel")}>
      {marcacao}
      {href ? (
        <Link
          href={href}
          scroll={scroll}
          className="mz-cartao-linha-corpo"
          aria-current={selecionada ? "true" : undefined}
          onClick={
            aoClicar
              ? (e) => {
                  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                  e.preventDefault();
                  aoClicar();
                }
              : undefined
          }
        >
          {corpo}
        </Link>
      ) : aoClicar ? (
        <button type="button" className="mz-cartao-linha-corpo" onClick={aoClicar} aria-current={selecionada ? "true" : undefined}>
          {corpo}
        </button>
      ) : (
        <div className="mz-cartao-linha-corpo">{corpo}</div>
      )}
      {acao}
    </div>
  );
}

export interface ChoqueOferta {
  chave: string;
  codigo: string;
  nome: string;
  quando: string;
}

export function ConflitoOferta({ conflito }: { conflito: string | readonly ChoqueOferta[] }) {
  if (typeof conflito === "string" || conflito.length === 1) {
    const c = typeof conflito === "string" ? conflito : conflito[0]!;
    return (
      <span className="mz-oferta-conflito">
        <Icone nome="triangle-exclamation" tamanho={16} />
        <span>
          <SemQuebra>{typeof c === "string" ? c : `Conflita com ${c.codigo} ${c.nome} (${c.quando})`}</SemQuebra>
        </span>
      </span>
    );
  }
  return (
    <span className="mz-oferta-conflito">
      <Icone nome="triangle-exclamation" tamanho={16} />
      <span className="mz-oferta-conflito-textos">
        <span>Conflita com {conflito.length} turmas da sua semana:</span>
        <span className="mz-oferta-conflito-lista" role="list">
          {conflito.map((c) => (
            <span key={c.chave} className="mz-oferta-conflito-item" role="listitem">
              <SemQuebra>{`${c.codigo} ${c.nome} (${c.quando})`}</SemQuebra>
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}

export interface CartaoOfertaProps {
  codigo: string;
  turma?: string | null;
  nome: ReactNode;
  horas?: number | null;
  carater?: "obrigatoria" | "optativa" | null;
  horarios?: ReactNode;
  sala?: string | null;
  docente?: string | null;
  campus?: string | null;
  modalidade?: string | null;
  observacoes?: string | null;
  vagas?: number | null;
  cheia?: boolean;
  ocupacao?: string | null;
  cor?: CorDs | null;
  status?: Status;
  conflito?: string | readonly ChoqueOferta[] | null;
  naSemana?: boolean;
  inativa?: boolean;
  acao?: ReactNode;
  menu?: ReactNode;
  href?: string;
  aoClicar?: () => void;
  scroll?: boolean;
  selecionada?: boolean;
  id?: string;
}

export function CartaoOferta({
  codigo,
  turma,
  nome,
  horas: carga,
  carater,
  horarios,
  sala,
  docente,
  campus,
  modalidade,
  observacoes,
  vagas,
  cheia,
  ocupacao,
  cor,
  status,
  conflito,
  naSemana,
  inativa,
  acao,
  menu,
  href,
  aoClicar,
  scroll,
  selecionada,
  id,
}: CartaoOfertaProps) {
  const meta = [sala, docente, campus, modalidade, ocupacao ?? (vagas ? `${vagas} vagas${cheia ? ", cheia" : ""}` : null)]
    .filter(Boolean)
    .join(" · ");
  const linhaInteira = Boolean(aoClicar);
  const conteudo = (
    <>
      <span className="mz-cartao-linha-topo">
        <Marcador cor={cor} inativa={inativa} />
        <span className="mz-codigo" id={id ? `${id}-codigo` : undefined}>
          {codigo}
          {turma ? ` · Turma ${turma}` : ""}
        </span>
        {status ? <Selo status={status} /> : null}
        {inativa ? <Selo status="inativa" /> : null}
        {carga ? <span className="mz-cartao-horas">{horas(carga)}</span> : null}
      </span>
      <span className="mz-oferta-nome" id={id ? `${id}-nome` : undefined}>
        {href && !linhaInteira ? (
          <Link href={href} className="mz-oferta-link">
            {nome}
          </Link>
        ) : (
          nome
        )}
      </span>
      {carater ? (
        <span className="mz-oferta-carater">
          <Etiqueta>{carater === "obrigatoria" ? "Obrigatória" : "Optativa"}</Etiqueta>
        </span>
      ) : null}
      {horarios ? <span className="mz-oferta-horarios mz-mono">{horarios}</span> : null}
      {meta ? <span className="mz-oferta-meta">{meta}</span> : null}
      {observacoes ? <span className="mz-oferta-meta mz-oferta-obs">{observacoes}</span> : null}
      {conflito?.length ? <ConflitoOferta conflito={conflito} /> : null}
    </>
  );
  const atual = selecionada ? "true" : undefined;
  const corpo =
    linhaInteira && href ? (
      <Link
        href={href}
        scroll={scroll}
        className="mz-oferta-corpo mz-oferta-corpo--link"
        aria-current={atual}
        onClick={(e) => {
          if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          aoClicar?.();
        }}
      >
        {conteudo}
      </Link>
    ) : linhaInteira ? (
      <button type="button" className="mz-oferta-corpo mz-oferta-corpo--link" onClick={aoClicar} aria-current={atual}>
        {conteudo}
      </button>
    ) : (
      <div className="mz-oferta-corpo">{conteudo}</div>
    );
  return (
    <div
      className={cx("mz-oferta", inativa && "mz-inativa", selecionada && "mz-cartao--sel")}
      id={id}
      role={id ? "group" : undefined}
      aria-labelledby={id ? `${id}-codigo ${id}-nome` : undefined}
      tabIndex={id ? -1 : undefined}
    >
      {corpo}
      {naSemana || acao || menu ? (
        <div className="mz-oferta-acao">
          {naSemana ? <Selo status="na-sua-semana" /> : null}
          {acao}
          {menu}
        </div>
      ) : null}
    </div>
  );
}
