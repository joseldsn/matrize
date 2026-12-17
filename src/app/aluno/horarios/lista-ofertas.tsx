"use client";

import { Fragment, type ReactNode } from "react";

import { SecaoRecolhivel } from "@/components/ds/listas";
import type { DisciplinaDaLista, DisciplinaSemOferta } from "@/modules/aluno/horarios";
import { contagemDoGrupo } from "@/modules/aluno/lista-turmas";
import type { GrupoPorPeriodo } from "@/modules/aluno/ofertas";
import type { TurmaEquivalenteNaLista } from "@/modules/aluno/turmas-equivalentes";

import type { ItemOferta } from "./modelo";

export interface GrupoDisciplina {
  chave: string;
  disciplinaId: string;
  codigo: string;
  periodo: number;
  itens: ItemOferta[];
  sem?: DisciplinaSemOferta;
  semTurmaPropria?: DisciplinaDaLista;
  turmasFiltradas?: boolean;
  equivalentes?: TurmaEquivalenteNaLista[];
  periodoNome: string | null;
}

export function ListaOfertas({
  grupos,
  aberta,
  aoAlternar,
  cartao,
  idBase,
}: {
  grupos: ReadonlyArray<GrupoPorPeriodo<GrupoDisciplina>>;
  aberta: (chave: string) => boolean;
  aoAlternar: (chave: string) => void;
  cartao: (d: GrupoDisciplina) => ReactNode;
  idBase: string;
}) {
  return (
    <div className="mz-recolhiveis">
      {grupos.map((g) => (
        <SecaoRecolhivel
          key={g.chave}
          id={`${idBase}-${g.chave}`}
          titulo={g.rotulo}
          contagem={contagemDoGrupo(g)}
          aberta={aberta(g.chave)}
          aoAlternar={() => aoAlternar(g.chave)}
        >
          <div className="mz-ofertas-cartoes">
            {g.itens.map((d) => (
              <Fragment key={d.chave}>{cartao(d)}</Fragment>
            ))}
          </div>
        </SecaoRecolhivel>
      ))}
    </div>
  );
}
