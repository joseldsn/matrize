"use client";

import { useState } from "react";

import { Busca } from "@/components/ds/campos";
import { LinhaLista } from "@/components/ds/listas";
import { Aviso } from "@/components/ds/retorno";
import type { FilaDaOferta } from "@/modules/fila-espera/consultas";
import { AVISO_FILA_TURMA_DESATIVADA, entrouNaFila, filtrarFila, ninguemNaBusca, quantidadeNaFila } from "@/modules/fila-espera/visao";

export function FilaNaGaveta({ fila }: { fila: FilaDaOferta }) {
  const [busca, setBusca] = useState("");
  const achados = filtrarFila(fila.entradas, busca);
  const idTitulo = `fila-gaveta-${fila.ofertaId}`;
  return (
    <section className="mz-pilha mz-pilha--justa" aria-labelledby={idTitulo}>
      <div className="mz-fila-gaveta-cabecalho">
        <h3 className="mz-secao-titulo" id={idTitulo}>
          Fila de espera
        </h3>
        <span className="mz-texto-secundario">{quantidadeNaFila(fila.entradas.length)}</span>
      </div>
      {fila.ativa ? null : <Aviso tom="neutro" texto={AVISO_FILA_TURMA_DESATIVADA} anunciar={false} />}
      <Busca rotulo="Buscar na fila" placeholder="Buscar por nome ou email" valor={busca} aoMudar={setBusca} />
      {achados.length ? (
        <ol className="mz-lista" aria-label={`Fila de espera de ${fila.disciplina.codigo} · Turma ${fila.turma}`}>
          {achados.map((e) => (
            <li key={e.id} className="mz-lista-item">
              <LinhaLista
                codigo={`${e.posicao}º`}
                titulo={e.nome}
                meta={
                  <a href={`mailto:${e.email}`} className="mz-link">
                    {e.email}
                  </a>
                }
                meta2={entrouNaFila(e.entrouEm)}
              />
            </li>
          ))}
        </ol>
      ) : (
        <p className="mz-texto-secundario">{ninguemNaBusca(busca)}</p>
      )}
    </section>
  );
}
