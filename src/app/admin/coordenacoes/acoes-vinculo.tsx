"use client";

import { useState } from "react";

import { DialogoConsequencia } from "@/components/ds/camadas";
import { MenuAcoes } from "@/components/ds/menu";
import { useAcaoComToast } from "@/lib/use-acao-com-toast";

import { DialogoAtivacao, type TextosAtivacao } from "../_componentes/ativacao";
import { definirAtivacaoCoordenacaoAction, excluirCoordenacaoAction } from "./actions";

function textosVinculo(email: string, curso: string, ativa: boolean): TextosAtivacao {
  return ativa
    ? {
        titulo: `Desativar o vínculo de ${email}?`,
        consequencias: [`a pessoa perde o acesso de coordenação a ${curso}`, "a conta continua existindo"],
        confirmar: "Desativar vínculo",
        mensagem: "coordenacao.desativada",
      }
    : {
        titulo: `Ativar o vínculo de ${email}?`,
        consequencias: [`a pessoa volta a ter acesso de coordenação a ${curso}`],
        confirmar: "Ativar vínculo",
        mensagem: "coordenacao.ativada",
      };
}

export function AcoesVinculo({ id, email, curso, ativa }: { id: string; email: string; curso: string; ativa: boolean }) {
  const [dialogo, setDialogo] = useState<"ativacao" | "exclusao" | null>(null);
  const comToast = useAcaoComToast();
  return (
    <>
      <MenuAcoes
        titulo={email}
        rotulo={`Ações do vínculo de ${email}`}
        itens={[
          { rotulo: ativa ? "Desativar" : "Ativar", icone: "power-off", aoSelecionar: () => setDialogo("ativacao") },
          { rotulo: "Excluir vínculo", icone: "trash-can", perigo: true, aoSelecionar: () => setDialogo("exclusao") },
        ]}
      />
      <DialogoAtivacao
        aberta={dialogo === "ativacao"}
        aoFechar={() => setDialogo(null)}
        textos={textosVinculo(email, curso, ativa)}
        acao={() => definirAtivacaoCoordenacaoAction(id, !ativa)}
      />
      <DialogoConsequencia
        aberta={dialogo === "exclusao"}
        aoFechar={() => setDialogo(null)}
        titulo={`Excluir o vínculo de ${email}?`}
        consequencias={[`o vínculo com ${curso} é apagado`, "a conta continua existindo"]}
        irreversivel
        tom="perigo"
        confirmar="Excluir vínculo"
        aoConfirmar={() => comToast(() => excluirCoordenacaoAction(id), "coordenacao.excluida")}
      />
    </>
  );
}
