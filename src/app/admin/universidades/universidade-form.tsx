"use client";

import { useActionState, type ReactNode } from "react";

import { BarraAcao, BotaoLink } from "@/components/ds/botao";
import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoSelecao, CampoTexto } from "@/components/ds/campos";
import { Aviso } from "@/components/ds/retorno";
import { errosPorCampo } from "@/lib/formularios";
import { useEnvioValidado } from "@/lib/use-envio-validado";
import { ESTADOS_BR, universidadeSchema } from "@/modules/universidades/schemas";

import { salvarUniversidadeAction, type CampoUniversidade, type EstadoUniversidade } from "./actions";

const CAMPOS = ["nome", "sigla", "cidade", "estado"] as const;
const UFS = ESTADOS_BR.map((uf) => ({ valor: uf, rotulo: uf }));

function validar(v: Record<CampoUniversidade, string>) {
  const r = universidadeSchema.safeParse(v);
  return r.success ? {} : errosPorCampo<CampoUniversidade>(r.error);
}

export function UniversidadeForm({
  id,
  inicial,
  children,
}: {
  id: string | null;
  inicial?: { nome: string; sigla: string; cidade: string | null; estado: string | null };
  children?: ReactNode;
}) {
  const [estado, enviar, pendente] = useActionState<EstadoUniversidade, FormData>(salvarUniversidadeAction.bind(null, id), {});
  const { erros, aoEnviar } = useEnvioValidado({ enviar, campos: CAMPOS, validar, estado });
  return (
    <div className="mz-pagina-formulario">
      <div className="mz-conteudo">
        <form id="form-universidade" action={enviar} onSubmit={aoEnviar} noValidate className="mz-formulario">
          {estado.erro ? <Aviso tom="perigo" titulo={estado.erro} /> : null}
          <CampoTexto name="nome" rotulo="Nome" valorInicial={inicial?.nome} erro={erros.nome} required maxLength={255} autoComplete="off" />
          <CampoTexto
            name="sigla"
            rotulo="Sigla"
            ajuda="De 2 a 20 caracteres, em maiúsculas, sem repetir outra universidade."
            valorInicial={inicial?.sigla}
            erro={erros.sigla}
            required
            maxLength={20}
            autoCapitalize="characters"
            autoComplete="off"
          />
          <div className="mz-campos-par mz-campos-par--fim-estreito">
            <CampoTexto name="cidade" rotulo="Cidade" opcional valorInicial={inicial?.cidade ?? ""} erro={erros.cidade} maxLength={120} />
            <CampoSelecao name="estado" rotulo="UF" opcional opcoes={UFS} placeholder="Nenhuma" valorInicial={inicial?.estado ?? ""} erro={erros.estado} />
          </div>
        </form>
        {children}
      </div>
      <BarraAcao fixa>
        <BotaoLink variante="secundario" href="/admin/universidades">
          Cancelar
        </BotaoLink>
        <BotaoEnviar form="form-universidade" carregando={pendente}>
          Salvar
        </BotaoEnviar>
      </BarraAcao>
    </div>
  );
}
