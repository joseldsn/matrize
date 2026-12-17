"use client";

import { useState } from "react";

import { MenuAcoes } from "@/components/ds/menu";

import { DialogoAtivacao, SecaoStatus, type TextosAtivacao } from "../_componentes/ativacao";
import { definirAtivacaoUniversidadeAction } from "./actions";

function textosUniversidade(sigla: string, ativa: boolean): TextosAtivacao {
  return ativa
    ? {
        titulo: `Desativar a universidade ${sigla}?`,
        consequencias: ["os cursos desta universidade continuam", "não será possível cadastrar curso nela nem salvar edição dos cursos dela"],
        confirmar: "Desativar universidade",
        mensagem: "universidade.desativada",
      }
    : {
        titulo: `Ativar a universidade ${sigla}?`,
        consequencias: ["volta a ser possível cadastrar curso nela e salvar edição dos cursos dela"],
        confirmar: "Ativar universidade",
        mensagem: "universidade.ativada",
      };
}

export function AcoesUniversidade({ id, sigla, ativa }: { id: string; sigla: string; ativa: boolean }) {
  const [dialogo, setDialogo] = useState(false);
  return (
    <>
      <MenuAcoes
        titulo={sigla}
        rotulo={`Ações de ${sigla}`}
        itens={[
          { rotulo: "Editar", icone: "pencil", href: `/admin/universidades/${id}` },
          { rotulo: ativa ? "Desativar" : "Ativar", icone: "power-off", aoSelecionar: () => setDialogo(true) },
        ]}
      />
      <DialogoAtivacao
        aberta={dialogo}
        aoFechar={() => setDialogo(false)}
        textos={textosUniversidade(sigla, ativa)}
        acao={() => definirAtivacaoUniversidadeAction(id, !ativa)}
      />
    </>
  );
}

export function StatusUniversidade({ id, sigla, ativa }: { id: string; sigla: string; ativa: boolean }) {
  return (
    <SecaoStatus
      status={ativa ? "ativa" : "inativa"}
      explicacao={
        ativa
          ? "Ao desativar, os cursos desta universidade continuam, mas não será possível cadastrar curso nela nem salvar edição dos cursos dela."
          : "Ao ativar, volta a ser possível cadastrar curso nela e salvar edição dos cursos dela."
      }
      rotuloBotao={ativa ? "Desativar universidade" : "Ativar universidade"}
      textos={textosUniversidade(sigla, ativa)}
      acao={() => definirAtivacaoUniversidadeAction(id, !ativa)}
    />
  );
}
