"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { DialogoConsequencia, depoisDoHistorico } from "@/components/ds/camadas";
import { MenuAcoes, type ItemMenu } from "@/components/ds/menu";
import { useToast } from "@/components/ds/toast";
import { useAcaoComToast } from "@/lib/use-acao-com-toast";
import { textosDaAtivacao, type AvaliacaoExclusaoInstituicao } from "@/modules/catalogo-externo/visao";

import { avaliarExclusaoInstituicaoAction, definirAtivacaoInstituicaoAction, excluirInstituicaoAction } from "./actions";

const BASE = "/coordenacao/equivalencias/instituicoes";

export function AcoesInstituicao({
  id,
  nome,
  ativa,
  aoHistorico,
}: {
  id: string;
  nome: string;
  ativa: boolean;
  aoHistorico?: () => void;
}) {
  const [dialogo, setDialogo] = useState<"ativacao" | "exclusao" | null>(null);
  const [avaliacao, setAvaliacao] = useState<AvaliacaoExclusaoInstituicao | null>(null);
  const [, iniciar] = useTransition();
  const { mostrar } = useToast();
  const comToast = useAcaoComToast();
  const proximo = useRef<"ativacao" | null>(null);

  useEffect(() => {
    const p = proximo.current;
    if (dialogo !== null || !p) return;
    proximo.current = null;
    depoisDoHistorico(() => setDialogo(p));
  }, [dialogo]);

  const abrirExclusao = () =>
    iniciar(async () => {
      try {
        setAvaliacao(await avaliarExclusaoInstituicaoAction(id));
        setDialogo("exclusao");
      } catch {
        mostrar({ texto: "Não foi possível consultar os dados da instituição. Tente de novo.", erro: true });
      }
    });

  const editar: ItemMenu = { rotulo: "Editar", icone: "pencil", href: `${BASE}/${id}/editar` };
  const itens: ItemMenu[] = aoHistorico
    ? [
        editar,
        ativa
          ? { rotulo: "Inativar", icone: "ban", aoSelecionar: () => setDialogo("ativacao") }
          : { rotulo: "Reativar", icone: "arrow-rotate-left", aoSelecionar: () => setDialogo("ativacao") },
        { rotulo: "Histórico de alterações", icone: "clock-rotate-left", aoSelecionar: aoHistorico },
      ]
    : [editar, { rotulo: "Excluir", icone: "trash-can", perigo: true, aoSelecionar: abrirExclusao }];

  const ativacao = textosDaAtivacao("instituicao", nome, !ativa);
  const recusada = avaliacao && !avaliacao.permitido ? avaliacao : null;
  return (
    <>
      <MenuAcoes titulo={nome} rotulo={`Ações de ${nome}`} itens={itens} />
      <DialogoConsequencia
        aberta={dialogo === "ativacao"}
        aoFechar={() => setDialogo(null)}
        titulo={ativacao.titulo}
        consequencias={ativacao.consequencias}
        confirmar={ativacao.confirmar}
        aoConfirmar={() =>
          comToast(() => definirAtivacaoInstituicaoAction(id, !ativa), ativa ? "instituicao.inativada" : "instituicao.reativada")
        }
      />
      <DialogoConsequencia
        aberta={dialogo === "exclusao" && avaliacao !== null}
        aoFechar={() => setDialogo(null)}
        titulo={`Excluir a instituição ${nome}?`}
        tom="perigo"
        irreversivel
        confirmar="Excluir instituição"
        consequencias={avaliacao?.permitido ? avaliacao.consequencias : undefined}
        digitar={avaliacao?.permitido ? nome : undefined}
        recusa={recusada?.recusa}
        saida={
          recusada?.podeInativar
            ? {
                rotulo: "Inativar instituição",
                aoClicar: () => {
                  proximo.current = "ativacao";
                  setDialogo(null);
                },
              }
            : undefined
        }
        aoConfirmar={() => comToast(() => excluirInstituicaoAction(id), "instituicao.excluida")}
      />
    </>
  );
}
