"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { DialogoConsequencia, depoisDoHistorico } from "@/components/ds/camadas";
import { MenuAcoes } from "@/components/ds/menu";
import { useToast } from "@/components/ds/toast";
import { useAcaoComToast } from "@/lib/use-acao-com-toast";
import type { AvaliacaoExclusao } from "@/modules/cursos/exclusao";

import { DialogoAtivacao, SecaoStatus, type TextosAtivacao } from "../_componentes/ativacao";
import { avaliarExclusaoCursoAction, definirAtivacaoCursoAction, excluirCursoAction } from "./actions";

function textosCurso(nome: string, ativo: boolean): TextosAtivacao {
  return ativo
    ? {
        titulo: `Desativar o curso ${nome}?`,
        consequencias: ["o curso deixa de aceitar nova matriz e nova oferta", "o curso sai da lista de cursos do perfil do aluno"],
        confirmar: "Desativar curso",
        mensagem: "curso.desativado",
      }
    : {
        titulo: `Ativar o curso ${nome}?`,
        consequencias: ["o curso volta a aceitar nova matriz e nova oferta", "o curso volta para a lista de cursos do perfil do aluno"],
        confirmar: "Ativar curso",
        mensagem: "curso.ativado",
      };
}

export function AcoesCurso({ id, nome, ativo }: { id: string; nome: string; ativo: boolean }) {
  const [dialogo, setDialogo] = useState<"ativacao" | "exclusao" | null>(null);
  const [avaliacao, setAvaliacao] = useState<AvaliacaoExclusao | null>(null);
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
        setAvaliacao(await avaliarExclusaoCursoAction(id));
        setDialogo("exclusao");
      } catch {
        mostrar({ texto: "Não foi possível consultar os dados do curso. Tente de novo.", erro: true });
      }
    });

  const recusa = avaliacao && !avaliacao.permitido ? avaliacao.recusa : undefined;
  return (
    <>
      <MenuAcoes
        titulo={nome}
        rotulo={`Ações de ${nome}`}
        itens={[
          { rotulo: "Editar", icone: "pencil", href: `/admin/cursos/${id}` },
          { rotulo: ativo ? "Desativar" : "Ativar", icone: "power-off", aoSelecionar: () => setDialogo("ativacao") },
          { rotulo: "Excluir", icone: "trash-can", perigo: true, aoSelecionar: abrirExclusao },
        ]}
      />
      <DialogoAtivacao
        aberta={dialogo === "ativacao"}
        aoFechar={() => setDialogo(null)}
        textos={textosCurso(nome, ativo)}
        acao={() => definirAtivacaoCursoAction(id, !ativo)}
      />
      <DialogoConsequencia
        aberta={dialogo === "exclusao" && avaliacao !== null}
        aoFechar={() => setDialogo(null)}
        titulo={`Excluir o curso ${nome}?`}
        tom="perigo"
        irreversivel
        confirmar="Excluir curso"
        consequencias={avaliacao?.permitido ? avaliacao.consequencias : undefined}
        digitar={avaliacao?.permitido ? nome : undefined}
        recusa={recusa}
        saida={
          recusa && ativo
            ? {
                rotulo: "Desativar curso",
                aoClicar: () => {
                  proximo.current = "ativacao";
                  setDialogo(null);
                },
              }
            : undefined
        }
        aoConfirmar={() => comToast(() => excluirCursoAction(id), "curso.excluido")}
      />
    </>
  );
}

export function StatusCurso({ id, nome, ativo }: { id: string; nome: string; ativo: boolean }) {
  return (
    <SecaoStatus
      status={ativo ? "ativo" : "inativo"}
      explicacao={
        ativo
          ? "Ao desativar, o curso deixa de aceitar nova matriz e nova oferta e sai da lista de cursos do perfil do aluno."
          : "Ao ativar, o curso volta a aceitar nova matriz e nova oferta e volta para a lista de cursos do perfil do aluno."
      }
      rotuloBotao={ativo ? "Desativar curso" : "Ativar curso"}
      textos={textosCurso(nome, ativo)}
      acao={() => definirAtivacaoCursoAction(id, !ativo)}
    />
  );
}
