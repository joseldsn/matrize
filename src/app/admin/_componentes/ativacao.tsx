"use client";

import { useState } from "react";

import { Selo } from "@/components/ds/base";
import { Botao } from "@/components/ds/botao";
import { DialogoConsequencia } from "@/components/ds/camadas";
import { TituloSecao } from "@/components/ds/navegacao";
import type { Status } from "@/components/ds/util";
import type { CodigoMensagem } from "@/lib/mensagens";
import { useAcaoComToast } from "@/lib/use-acao-com-toast";

export interface TextosAtivacao {
  titulo: string;
  consequencias: string[];
  confirmar: string;
  mensagem: CodigoMensagem;
}

export function DialogoAtivacao({
  aberta,
  aoFechar,
  textos,
  acao,
}: {
  aberta: boolean;
  aoFechar: () => void;
  textos: TextosAtivacao;
  acao: () => Promise<{ ok?: boolean; erro?: string }>;
}) {
  const comToast = useAcaoComToast();
  return (
    <DialogoConsequencia
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={textos.titulo}
      consequencias={textos.consequencias}
      confirmar={textos.confirmar}
      aoConfirmar={() => comToast(acao, textos.mensagem)}
    />
  );
}

export function SecaoStatus({
  status,
  explicacao,
  rotuloBotao,
  textos,
  acao,
}: {
  status: Status;
  explicacao: string;
  rotuloBotao: string;
  textos: TextosAtivacao;
  acao: () => Promise<{ ok?: boolean; erro?: string }>;
}) {
  const [aberta, setAberta] = useState(false);
  return (
    <section className="mz-secao mz-secao--divisoria" aria-labelledby="secao-status">
      <TituloSecao titulo="Status" nivel={3} id="secao-status" />
      <div className="mz-fila">
        <Selo status={status} />
      </div>
      <p className="mz-texto-secundario">{explicacao}</p>
      <Botao variante="secundario" icone="power-off" tamanho="compacto" onClick={() => setAberta(true)}>
        {rotuloBotao}
      </Botao>
      <DialogoAtivacao aberta={aberta} aoFechar={() => setAberta(false)} textos={textos} acao={acao} />
    </section>
  );
}
