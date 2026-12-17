"use client";

import { useActionState, useState } from "react";

import { AvisoSaida } from "@/components/ds/aviso-saida";
import { BarraAcao, BotaoLink } from "@/components/ds/botao";
import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoArea, CampoSelecao, CampoTexto } from "@/components/ds/campos";
import { Aviso } from "@/components/ds/retorno";
import { errosPorCampo } from "@/lib/formularios";
import { useEnvioValidado } from "@/lib/use-envio-validado";
import { instituicaoExternaSchema } from "@/modules/catalogo-externo/schemas";
import { ESTADOS_BR } from "@/modules/universidades/schemas";

import { salvarInstituicaoAction, type CampoInstituicao, type EstadoInstituicao } from "./actions";

const CAMPOS = ["nome", "sigla", "cidade", "estado", "observacoes"] as const;

function validar(v: Record<CampoInstituicao, string>) {
  const r = instituicaoExternaSchema.safeParse(v);
  return r.success ? {} : errosPorCampo<CampoInstituicao>(r.error);
}

export interface ValoresInstituicao {
  nome: string;
  sigla: string | null;
  cidade: string | null;
  estado: string | null;
  observacoes: string | null;
}

export function FormInstituicao({ id, inicial, voltar }: { id: string | null; inicial?: ValoresInstituicao; voltar: string }) {
  const [estado, enviar, pendente] = useActionState<EstadoInstituicao, FormData>(salvarInstituicaoAction.bind(null, id), {});
  const { erros, aoEnviar } = useEnvioValidado({ enviar, campos: CAMPOS, validar, estado });
  const [sujo, setSujo] = useState(false);
  const ufs = [...ESTADOS_BR, ...(inicial?.estado && !(ESTADOS_BR as readonly string[]).includes(inicial.estado) ? [inicial.estado] : [])];
  return (
    <div className="mz-pagina-formulario">
      <div className="mz-conteudo">
        <form id="form-instituicao" action={enviar} onSubmit={aoEnviar} onChange={() => setSujo(true)} noValidate className="mz-formulario">
          {estado.erro ? <Aviso tom="perigo" titulo={estado.erro} /> : null}
          <CampoTexto
            name="nome"
            rotulo="Nome da instituição"
            ajuda="Único no catálogo."
            valorInicial={inicial?.nome}
            erro={erros.nome}
            required
            maxLength={255}
            autoComplete="off"
          />
          <CampoTexto
            name="sigla"
            rotulo="Sigla"
            opcional
            valorInicial={inicial?.sigla ?? ""}
            erro={erros.sigla}
            maxLength={20}
            autoCapitalize="characters"
            autoComplete="off"
          />
          <div className="mz-campos-par mz-campos-par--fim-estreito">
            <CampoTexto name="cidade" rotulo="Cidade" opcional valorInicial={inicial?.cidade ?? ""} erro={erros.cidade} maxLength={120} />
            <CampoSelecao
              name="estado"
              rotulo="UF"
              opcional
              opcoes={ufs.map((uf) => ({ valor: uf, rotulo: uf }))}
              placeholder="Nenhuma"
              valorInicial={inicial?.estado ?? ""}
              erro={erros.estado}
            />
          </div>
          <CampoArea name="observacoes" rotulo="Observações" opcional valorInicial={inicial?.observacoes ?? ""} erro={erros.observacoes} maxLength={2000} />
        </form>
      </div>
      <BarraAcao fixa>
        <BotaoLink variante="secundario" href={voltar}>
          Cancelar
        </BotaoLink>
        <BotaoEnviar form="form-instituicao" carregando={pendente}>
          {id ? "Salvar" : "Cadastrar instituição"}
        </BotaoEnviar>
      </BarraAcao>
      <AvisoSaida sujo={sujo && !pendente} />
    </div>
  );
}
