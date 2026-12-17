"use client";

import { useEffect, useState } from "react";

import { Botao } from "@/components/ds/botao";
import { BotaoFlutuante } from "@/components/ds/botao-flutuante";
import { Folha, useDepoisDeFechar } from "@/components/ds/camadas";
import { LinhaLista, Lista } from "@/components/ds/listas";
import { Esqueleto, Vazio } from "@/components/ds/retorno";
import { useToast } from "@/components/ds/toast";
import { comPontos, plural } from "@/lib/contagem";
import { useNavegar } from "@/lib/use-transicao-vigiada";
import type { OrigemDuplicacao } from "@/modules/periodos/consultas";

import { origensDeDuplicacaoAction } from "./actions";
import { DialogosPeriodo } from "./ciclo-periodo";
import { SELO_DO_PERIODO } from "./selo";

function FolhaNovoPeriodo({
  aberta,
  aoFechar,
  aoDuplicar,
}: {
  aberta: boolean;
  aoFechar: () => void;
  aoDuplicar: (origem: OrigemDuplicacao) => void;
}) {
  const { push } = useNavegar();
  const { mostrar } = useToast();
  const depois = useDepoisDeFechar(aberta);
  const [nivel, setNivel] = useState<"inicio" | "duplicar">("inicio");
  const [origens, setOrigens] = useState<OrigemDuplicacao[] | null>(null);

  useEffect(() => {
    if (aberta) return;
    setNivel("inicio");
    setOrigens(null);
  }, [aberta]);

  useEffect(() => {
    if (nivel !== "duplicar" || origens) return;
    let vivo = true;
    origensDeDuplicacaoAction().then(
      (r) => vivo && setOrigens(r),
      () => {
        if (!vivo) return;
        mostrar({ texto: "Não foi possível carregar as ofertas. Tente de novo.", erro: true });
        setNivel("inicio");
      },
    );
    return () => {
      vivo = false;
    };
  }, [nivel, origens, mostrar]);

  const ir = (href: string) => {
    depois(() => push(href));
    aoFechar();
  };
  const duplicar = (o: OrigemDuplicacao) => {
    depois(() => aoDuplicar(o));
    aoFechar();
  };

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={nivel === "inicio" ? "Nova oferta" : "Duplicar uma oferta"}
      subtitulo={nivel === "duplicar" ? "Escolha a oferta de origem." : undefined}
      aoVoltar={nivel === "duplicar" ? () => setNivel("inicio") : undefined}
      altura={nivel === "inicio" ? "auto" : "meia"}
    >
      {nivel === "inicio" ? (
        <Lista rotulo="Como começar">
          <LinhaLista
            icone="pencil"
            titulo="Criar vazia"
            meta="Curso, ano e semestre. As turmas entram depois."
            chevron
            href="/coordenacao/horarios/novo"
            aoClicar={() => ir("/coordenacao/horarios/novo")}
          />
          <LinhaLista
            icone="file-arrow-up"
            titulo="Importar oferta de PDF"
            meta="Do relatório de oferta de disciplinas do curso, com turmas, horários e salas."
            chevron
            href="/coordenacao/horarios/importar"
            aoClicar={() => ir("/coordenacao/horarios/importar")}
          />
          <LinhaLista
            icone="copy"
            titulo="Duplicar uma oferta"
            meta="Copia as turmas ativas e os horários de uma oferta existente."
            chevron
            aoClicar={() => setNivel("duplicar")}
          />
        </Lista>
      ) : origens === null ? (
        <Esqueleto forma="lista" linhas={3} />
      ) : origens.length === 0 ? (
        <Vazio texto="Nenhuma oferta para duplicar." />
      ) : (
        <Lista rotulo="Ofertas">
          {origens.map((o) => (
            <LinhaLista
              key={o.id}
              titulo={o.nome}
              meta={comPontos([o.cursoNome, o.ofertasAtivas ? plural(o.ofertasAtivas, "turma ativa", "turmas ativas") : "Nenhuma turma ativa"])}
              selo={SELO_DO_PERIODO[o.status]}
              chevron
              aoClicar={() => duplicar(o)}
            />
          ))}
        </Lista>
      )}
    </Folha>
  );
}

export function BotaoNovoPeriodo({ gatilho = "flutuante" }: { gatilho?: "flutuante" | "cabecalho" | "criar" }) {
  const [aberta, setAberta] = useState(false);
  const [origem, setOrigem] = useState<OrigemDuplicacao | null>(null);
  return (
    <>
      {gatilho === "cabecalho" ? (
        <Botao icone="plus" onClick={() => setAberta(true)}>
          Nova oferta
        </Botao>
      ) : gatilho === "criar" ? (
        <Botao variante="secundario" onClick={() => setAberta(true)}>
          Oferta
        </Botao>
      ) : (
        <BotaoFlutuante rotulo="Nova oferta" onClick={() => setAberta(true)} />
      )}
      <FolhaNovoPeriodo aberta={aberta} aoFechar={() => setAberta(false)} aoDuplicar={setOrigem} />
      {origem ? (
        <DialogosPeriodo
          periodo={origem}
          acao="duplicar"
          aoMudar={(a) => {
            if (a === null) setOrigem(null);
          }}
        />
      ) : null}
    </>
  );
}
