"use client";

import { useState } from "react";

import { Botao } from "@/components/ds/botao";
import { Folha, useDepoisDeFechar } from "@/components/ds/camadas";
import { LinhaLista, Lista } from "@/components/ds/listas";
import { useNavegar } from "@/lib/use-transicao-vigiada";

import { BotaoNovoPeriodo } from "./horarios/novo-periodo";
import { FolhaNovaMatriz } from "./matriz/nova-matriz";

export function CriarCoordenacao() {
  const { push } = useNavegar();
  const [aberta, setAberta] = useState<"matriz" | "equivalencia" | null>(null);
  const depois = useDepoisDeFechar(aberta === "equivalencia");
  const ir = (href: string) => {
    depois(() => push(href));
    setAberta(null);
  };
  return (
    <>
      <div className="mz-fila">
        <Botao variante="secundario" onClick={() => setAberta("matriz")}>
          Matriz
        </Botao>
        <BotaoNovoPeriodo gatilho="criar" />
        <Botao variante="secundario" onClick={() => setAberta("equivalencia")}>
          Equivalência
        </Botao>
      </div>
      <FolhaNovaMatriz aberta={aberta === "matriz"} aoFechar={() => setAberta(null)} />
      <Folha aberta={aberta === "equivalencia"} aoFechar={() => setAberta(null)} titulo="Nova equivalência" altura="auto">
        <Lista rotulo="Tipo de equivalência">
          <LinhaLista
            icone="arrow-right-arrow-left"
            titulo="Equivalência interna"
            meta="Entre disciplinas de matrizes desta universidade."
            chevron
            href="/coordenacao/equivalencias/nova"
            aoClicar={() => ir("/coordenacao/equivalencias/nova")}
          />
          <LinhaLista
            icone="building-columns"
            titulo="Análise externa"
            meta="Disciplina cursada em outra instituição."
            chevron
            href="/coordenacao/equivalencias/externas/nova"
            aoClicar={() => ir("/coordenacao/equivalencias/externas/nova")}
          />
        </Lista>
      </Folha>
    </>
  );
}
