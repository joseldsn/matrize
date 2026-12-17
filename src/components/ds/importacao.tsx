"use client";

import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";

import { Icone, Selo } from "./base";
import { Botao } from "./botao";
import { Aviso } from "./retorno";
import type { NomeIcone } from "./icones";
import { cx, horas as textoHoras, type Tom } from "./util";

export function PassosImportacao({ atual, passos }: { atual: number; passos: string[] }) {
  return (
    <div className="mz-passos">
      <p className="mz-passos-texto">
        Passo {atual} de {passos.length}: {passos[atual - 1]}
      </p>
      <ol className="mz-passos-lista">
        {passos.map((p, i) => (
          <li
            key={p}
            className={cx("mz-passo", i + 1 < atual && "mz-passo--feito", i + 1 === atual && "mz-passo--atual")}
            aria-current={i + 1 === atual ? "step" : undefined}
          >
            <span className="mz-passo-barra" />
            <span className="mz-passo-rotulo">
              {i + 1 < atual ? <Icone nome="check" tamanho={14} rotulo="feito" /> : null}
              {p}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function tamanhoArquivo(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("pt-BR")} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

export function EnvioArquivo({
  arquivo,
  lendo,
  erro,
  oQueFazer,
  area,
  ajuda = "PDF de até 4 MB, com texto selecionável.",
  aceitar = "application/pdf,.pdf",
  rotulo = "Escolher PDF",
  aoEscolher,
  aoEscolherVarios,
  aoRemover,
}: {
  arquivo?: File | null;
  lendo?: boolean;
  erro?: string | null;
  oQueFazer?: string | null;
  area?: boolean;
  ajuda?: string;
  aceitar?: string;
  rotulo?: string;
  aoEscolher: (f: File | null) => void;
  aoEscolherVarios?: (fs: File[]) => void;
  aoRemover?: () => void;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const ajudaId = useId();
  const [sobre, setSobre] = useState(false);
  const escolher = () => entrada.current?.click();
  const campo = (
    <input
      ref={entrada}
      type="file"
      accept={aceitar}
      multiple={aoEscolherVarios && !arquivo ? true : undefined}
      className="mz-vh"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(e) => {
        const fs = [...(e.target.files ?? [])];
        if (aoEscolherVarios && !arquivo) {
          if (fs.length) aoEscolherVarios(fs);
        } else aoEscolher(fs[0] ?? null);
        e.target.value = "";
      }}
    />
  );

  if (arquivo) {
    return (
      <div className="mz-arquivo">
        {campo}
        <span className="mz-arquivo-icone">
          <Icone nome="file-lines" tamanho={24} />
        </span>
        <span className="mz-arquivo-textos">
          <span className="mz-arquivo-nome">{arquivo.name}</span>
          <span className="mz-arquivo-meta">
            {lendo ? (
              <>
                <Icone nome="circle-notch" tamanho={14} className="mz-girando" /> Lendo o PDF
              </>
            ) : (
              tamanhoArquivo(arquivo.size)
            )}
          </span>
        </span>
        {!lendo ? (
          <Botao variante="terciario" tamanho="compacto" onClick={escolher} aria-label={`Trocar o arquivo ${arquivo.name}`}>
            Trocar
          </Botao>
        ) : null}
        {!lendo && aoRemover ? (
          <Botao variante="terciario" tamanho="compacto" onClick={aoRemover} aria-label={`Remover o arquivo ${arquivo.name}`}>
            Remover
          </Botao>
        ) : null}
      </div>
    );
  }

  const soltar = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setSobre(false);
    const fs = [...(e.dataTransfer.files ?? [])];
    if (aoEscolherVarios && fs.length) aoEscolherVarios(fs);
    else if (fs[0]) aoEscolher(fs[0]);
  };
  return (
    <div
      className={cx("mz-envio", area && "mz-envio--area", area && sobre && "mz-envio--sobre")}
      onDragOver={
        area
          ? (e) => {
              e.preventDefault();
              setSobre(true);
            }
          : undefined
      }
      onDragLeave={area ? () => setSobre(false) : undefined}
      onDrop={area ? soltar : undefined}
    >
      {campo}
      {area ? <p className="mz-envio-texto">Solte o PDF aqui ou</p> : null}
      <Botao variante="secundario" icone="file-arrow-up" onClick={escolher} aria-describedby={ajudaId}>
        {rotulo}
      </Botao>
      <span className="mz-campo-ajuda" id={ajudaId}>
        {ajuda}
      </span>
      {erro ? <Aviso tom="perigo" titulo={erro} texto={oQueFazer ?? undefined} /> : null}
    </div>
  );
}

export function CabecalhoTarefa({ titulo, passos, acoes }: { titulo: string; passos: ReactNode; acoes?: ReactNode }) {
  return (
    <header className="mz-tarefa-cabecalho mz-so-desktop">
      <h1 className="mz-titulo-pagina">{titulo}</h1>
      <div className="mz-tarefa-passos">{passos}</div>
      {acoes ? <div className="mz-tarefa-acoes">{acoes}</div> : null}
    </header>
  );
}

export interface SituacaoRevisaoDs {
  rotulo: string;
  icone: NomeIcone;
  tom: Tom;
}

export function CartaoRevisao({
  codigo,
  nome,
  horas,
  situacao,
  divergencia,
  marcacao,
  inativa,
  aoClicar,
}: {
  codigo: string;
  nome: string;
  horas?: number | null;
  situacao: SituacaoRevisaoDs;
  divergencia?: string | null;
  marcacao?: ReactNode;
  inativa?: boolean;
  aoClicar?: () => void;
}) {
  const conteudo = (
    <>
      <span className="mz-cartao-linha-topo">
        <span className="mz-codigo">{codigo}</span>
        {horas ? <span className="mz-cartao-horas">{textoHoras(horas)}</span> : null}
        <Selo rotulo={situacao.rotulo} icone={situacao.icone} tom={situacao.tom} prefixo="Situação: " />
      </span>
      <span className="mz-revisao-nome">{nome}</span>
      {divergencia ? (
        <span className="mz-revisao-divergencia">
          <Icone nome="triangle-exclamation" tamanho={16} />
          {divergencia}
        </span>
      ) : null}
    </>
  );
  return (
    <div className={cx("mz-revisao", inativa && "mz-inativa")}>
      {marcacao}
      {aoClicar ? (
        <button type="button" className="mz-revisao-corpo" onClick={aoClicar}>
          <span className="mz-vh">Corrigir </span>
          {conteudo}
        </button>
      ) : (
        <div className="mz-revisao-corpo">{conteudo}</div>
      )}
    </div>
  );
}
