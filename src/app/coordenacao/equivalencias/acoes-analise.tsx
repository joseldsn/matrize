"use client";

import type { EscopoEquivalencia, StatusEquivalencia } from "@prisma/client";
import { useState } from "react";

import { DialogoConsequencia } from "@/components/ds/camadas";
import { MenuAcoes, type ItemMenu } from "@/components/ds/menu";
import type { CodigoMensagem } from "@/lib/mensagens";
import { useAcaoComToast } from "@/lib/use-acao-com-toast";
import { codigosDoLadoExterno } from "@/modules/catalogo-externo/codigo-externa";
import {
  codigosDoLado,
  consequenciasDaAcao,
  rotuloDaAcao,
  tituloDaAcao,
  type AcaoAnalise,
  type DisciplinaDoLado,
} from "@/modules/equivalencias/visao";

import { excluirAnaliseAction, inativarAnaliseAction, reativarAnaliseAction } from "./actions";

export type AcaoDoMenu = Extract<AcaoAnalise, "inativar" | "reativar" | "excluir">;

const ACOES_DO_MENU: readonly AcaoDoMenu[] = ["inativar", "reativar", "excluir"];

export function lerAcaoDoMenu(valor: string | null | undefined): AcaoDoMenu | null {
  return ACOES_DO_MENU.includes(valor as AcaoDoMenu) ? (valor as AcaoDoMenu) : null;
}

export interface AnaliseDoMenu {
  id: string;
  escopo: EscopoEquivalencia;
  status: StatusEquivalencia;
  ativa: boolean;
  importada: boolean;
  precisa: DisciplinaDoLado[];
  aproveitado: DisciplinaDoLado[];
}

export const hrefDaAnalise = (a: Pick<AnaliseDoMenu, "id" | "escopo">) =>
  a.escopo === "EXTERNA" ? `/coordenacao/equivalencias/externas/${a.id}` : `/coordenacao/equivalencias/${a.id}`;

export function itensDaAnalise(a: AnaliseDoMenu, abrir: (acao: AcaoDoMenu) => void): ItemMenu[] {
  return [
    { rotulo: "Editar", icone: "pencil", href: `${hrefDaAnalise(a)}/editar` },
    a.ativa
      ? { rotulo: "Inativar", icone: "ban", aoSelecionar: () => abrir("inativar") }
      : { rotulo: "Reativar", icone: "arrow-rotate-left", aoSelecionar: () => abrir("reativar") },
    ...(a.importada ? [] : [{ rotulo: "Excluir", icone: "trash-can" as const, perigo: true, aoSelecionar: () => abrir("excluir") }]),
  ];
}

const MENSAGEM: Record<AcaoDoMenu, Record<EscopoEquivalencia, CodigoMensagem>> = {
  inativar: { INTERNA: "equivalencia.inativada", EXTERNA: "externa.inativada" },
  reativar: { INTERNA: "equivalencia.reativada", EXTERNA: "externa.reativada" },
  excluir: { INTERNA: "equivalencia.excluida", EXTERNA: "externa.excluida" },
};

export function DialogosDaAnalise({
  analise,
  acao,
  aoMudar,
  naAnalise,
}: {
  analise: AnaliseDoMenu;
  acao: AcaoDoMenu | null;
  aoMudar: (acao: AcaoDoMenu | null) => void;
  naAnalise?: boolean;
}) {
  const comToast = useAcaoComToast();
  const fechar = () => aoMudar(null);
  const titulo = (x: AcaoDoMenu) => tituloDaAcao(x, analise.escopo, analise.precisa, analise.aproveitado);
  const consequencias = (x: AcaoDoMenu) => consequenciasDaAcao(x, { escopo: analise.escopo, status: analise.status });
  return (
    <>
      <DialogoConsequencia
        aberta={acao === "inativar"}
        aoFechar={fechar}
        titulo={titulo("inativar")}
        consequencias={consequencias("inativar")}
        confirmar={rotuloDaAcao("inativar", analise.escopo)}
        aoConfirmar={() => comToast(() => inativarAnaliseAction(analise.id), MENSAGEM.inativar[analise.escopo])}
      />
      <DialogoConsequencia
        aberta={acao === "reativar"}
        aoFechar={fechar}
        titulo={titulo("reativar")}
        consequencias={consequencias("reativar")}
        confirmar={rotuloDaAcao("reativar", analise.escopo)}
        aoConfirmar={() => comToast(() => reativarAnaliseAction(analise.id), MENSAGEM.reativar[analise.escopo])}
      />
      <DialogoConsequencia
        aberta={acao === "excluir"}
        aoFechar={fechar}
        titulo={titulo("excluir")}
        consequencias={consequencias("excluir")}
        irreversivel
        tom="perigo"
        confirmar={rotuloDaAcao("excluir", analise.escopo)}
        aoConfirmar={() =>
          naAnalise ? excluirAnaliseAction(analise.id, true) : comToast(() => excluirAnaliseAction(analise.id, false), MENSAGEM.excluir[analise.escopo])
        }
      />
    </>
  );
}

export function AcoesDaAnalise({ analise }: { analise: AnaliseDoMenu }) {
  const [acao, setAcao] = useState<AcaoDoMenu | null>(null);
  const nome = analise.escopo === "EXTERNA" ? codigosDoLadoExterno(analise.aproveitado) : codigosDoLado(analise.precisa);
  return (
    <>
      <MenuAcoes titulo={nome} rotulo={`Ações de ${nome}`} itens={itensDaAnalise(analise, setAcao)} />
      <DialogosDaAnalise analise={analise} acao={acao} aoMudar={setAcao} />
    </>
  );
}
