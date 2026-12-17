"use client";

import { useState } from "react";

import { Botao } from "@/components/ds/botao";
import { BotaoFlutuante } from "@/components/ds/botao-flutuante";
import { Folha, useDepoisDeFechar } from "@/components/ds/camadas";
import { LinhaLista, Lista } from "@/components/ds/listas";
import { useNavegar } from "@/lib/use-transicao-vigiada";

export function FolhaNovaMatriz({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const { push } = useNavegar();
  const depois = useDepoisDeFechar(aberta);
  const ir = (href: string) => {
    depois(() => push(href));
    aoFechar();
  };
  return (
    <Folha aberta={aberta} aoFechar={aoFechar} titulo="Nova matriz" altura="auto">
      <Lista rotulo="Como começar">
        <LinhaLista
          icone="pencil"
          titulo="Começar do zero"
          meta="Curso, nome, ano e quantidade de períodos. As disciplinas entram depois."
          chevron
          href="/coordenacao/matriz/nova"
          aoClicar={() => ir("/coordenacao/matriz/nova")}
        />
        <LinhaLista
          icone="file-arrow-up"
          titulo="Importar de PDF"
          meta="Do Currículo dos Cursos (11.02.01.99.13): disciplinas, carga, período e pré-requisitos."
          chevron
          href="/coordenacao/matriz/importar"
          aoClicar={() => ir("/coordenacao/matriz/importar")}
        />
      </Lista>
    </Folha>
  );
}

export function BotaoNovaMatriz({ cabecalho }: { cabecalho?: boolean }) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      {cabecalho ? (
        <Botao icone="plus" onClick={() => setAberta(true)}>
          Nova matriz
        </Botao>
      ) : (
        <BotaoFlutuante rotulo="Nova matriz" onClick={() => setAberta(true)} />
      )}
      <FolhaNovaMatriz aberta={aberta} aoFechar={() => setAberta(false)} />
    </>
  );
}
