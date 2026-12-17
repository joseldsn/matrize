"use client";

import { useActionState, useId, useState } from "react";

import { BarraAcao, BotaoIcone, BotaoLink } from "@/components/ds/botao";
import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoSelecao, CampoTexto, MensagensCampo } from "@/components/ds/campos";
import { Aviso } from "@/components/ds/retorno";
import { errosPorCampo } from "@/lib/formularios";
import { useEnvioValidado } from "@/lib/use-envio-validado";
import { matrizEdicaoSchema, matrizSchema } from "@/modules/matrizes/schemas";

import { salvarMatrizAction, type CampoMatriz, type EstadoMatriz } from "./actions";

const CAMPOS_CARGA = ["chExigida", "chOptativas", "chComplementares"] as const;
const CAMPOS_NOVA = ["cursoId", "nome", "anoInicio", "qtdePeriodos", ...CAMPOS_CARGA] as const;
const CAMPOS_EDICAO = ["nome", "anoInicio", "qtdePeriodos", ...CAMPOS_CARGA] as const;
const MIN = 1;
const MAX = 20;

function validarNova(v: Record<CampoMatriz, string>) {
  const r = matrizSchema.safeParse(v);
  return r.success ? {} : errosPorCampo<CampoMatriz>(r.error);
}

function validarEdicao(v: Record<(typeof CAMPOS_EDICAO)[number], string>) {
  const r = matrizEdicaoSchema.safeParse(v);
  return r.success ? {} : errosPorCampo<CampoMatriz>(r.error);
}

function ContadorPeriodos({ valor, aoMudar, erro, bloqueado }: { valor: number; aoMudar: (n: number) => void; erro?: string; bloqueado?: string }) {
  const id = useId();
  const ids = { controle: `${id}-controle`, erro: `${id}-erro`, ajuda: `${id}-ajuda`, bloqueio: `${id}-bloqueio` };
  return (
    <div
      className={erro ? "mz-campo mz-campo--erro" : "mz-campo"}
      role="group"
      aria-labelledby={`${id}-rotulo`}
      aria-describedby={[erro && ids.erro, bloqueado && ids.bloqueio].filter(Boolean).join(" ") || undefined}
    >
      <span className="mz-campo-rotulo" id={`${id}-rotulo`}>
        Quantidade de períodos
      </span>
      <div className="mz-contador">
        <BotaoIcone
          icone="minus"
          rotulo="Diminuir a quantidade de períodos"
          disabled={Boolean(bloqueado) || valor <= MIN}
          onClick={() => aoMudar(Math.max(MIN, valor - 1))}
        />
        <span className="mz-contador-valor" aria-live="polite">
          {valor}
        </span>
        <BotaoIcone
          icone="plus"
          rotulo="Aumentar a quantidade de períodos"
          disabled={Boolean(bloqueado) || valor >= MAX}
          onClick={() => aoMudar(Math.min(MAX, valor + 1))}
        />
      </div>
      <input type="hidden" name="qtdePeriodos" value={valor} />
      <MensagensCampo ids={ids} erro={erro} bloqueado={bloqueado} />
    </div>
  );
}

export function MatrizForm({
  id,
  cursos,
  inicial,
  bloqueio,
  voltar,
}: {
  id: string | null;
  cursos: Array<{ id: string; nome: string }>;
  inicial: {
    cursoId: string;
    nome: string;
    anoInicio: number;
    qtdePeriodos: number;
    chExigida: number | null;
    chOptativas: number | null;
    chComplementares: number | null;
  };
  bloqueio?: string | null;
  voltar: string;
}) {
  const [estado, enviar, pendente] = useActionState<EstadoMatriz, FormData>(salvarMatrizAction.bind(null, id), {});
  const nova = id === null;
  const { erros, aoEnviar } = useEnvioValidado<CampoMatriz>({
    enviar,
    campos: nova ? CAMPOS_NOVA : CAMPOS_EDICAO,
    validar: nova ? validarNova : validarEdicao,
    estado,
  });
  const [periodos, setPeriodos] = useState(inicial.qtdePeriodos);
  const travado = bloqueio ?? undefined;

  return (
    <div className="mz-pagina-formulario">
      <div className="mz-conteudo">
        <form id="form-matriz" action={enviar} onSubmit={aoEnviar} noValidate className="mz-formulario">
          {estado.erro ? <Aviso tom="perigo" titulo={estado.erro} /> : null}
          {nova ? (
            <CampoSelecao
              name="cursoId"
              rotulo="Curso"
              opcoes={cursos.map((c) => ({ valor: c.id, rotulo: c.nome }))}
              valorInicial={inicial.cursoId}
              erro={erros.cursoId}
              required
            />
          ) : (
            <CampoSelecao
              rotulo="Curso"
              opcoes={cursos.map((c) => ({ valor: c.id, rotulo: c.nome }))}
              valorInicial={inicial.cursoId}
              placeholder={null}
              bloqueado="O curso não muda depois de criada a matriz."
            />
          )}
          <CampoTexto
            name="nome"
            rotulo="Nome da matriz"
            ajuda={travado ? undefined : "Ex.: o nome usado no PPC."}
            valorInicial={inicial.nome}
            erro={erros.nome}
            bloqueado={travado}
            required
            maxLength={255}
            autoComplete="off"
          />
          <CampoTexto
            name="anoInicio"
            rotulo="Ano de início"
            tipo="numero"
            inputMode="numeric"
            valorInicial={inicial.anoInicio}
            erro={erros.anoInicio}
            bloqueado={travado}
            required
          />
          <ContadorPeriodos valor={periodos} aoMudar={setPeriodos} erro={erros.qtdePeriodos} bloqueado={travado} />
          <section className="mz-formulario-secao" aria-labelledby="secao-carga">
            <h2 className="mz-formulario-secao-titulo" id="secao-carga">
              Carga horária do PPC
            </h2>
            <CampoTexto
              name="chExigida"
              rotulo="Total do curso"
              tipo="numero"
              sufixo="h"
              largura={200}
              opcional
              ajuda={travado ? undefined : "Em branco, o total é a soma de obrigatórias, optativas e complementares."}
              valorInicial={inicial.chExigida ?? ""}
              erro={erros.chExigida}
              bloqueado={travado}
            />
            <CampoTexto
              name="chOptativas"
              rotulo="Mínimo em optativas"
              tipo="numero"
              sufixo="h"
              largura={200}
              opcional
              ajuda={travado ? undefined : "O que o curso exige, não a soma das optativas da grade."}
              valorInicial={inicial.chOptativas ?? ""}
              erro={erros.chOptativas}
              bloqueado={travado}
            />
            <CampoTexto
              name="chComplementares"
              rotulo="Atividades complementares"
              tipo="numero"
              sufixo="h"
              largura={200}
              opcional
              valorInicial={inicial.chComplementares ?? ""}
              erro={erros.chComplementares}
              bloqueado={travado}
            />
          </section>
        </form>
      </div>
      <BarraAcao fixa className={travado ? "mz-so-desktop" : undefined}>
        <BotaoLink variante="secundario" href={voltar} className="mz-so-desktop">
          {travado ? "Voltar" : "Cancelar"}
        </BotaoLink>
        {travado ? null : (
          <BotaoEnviar form="form-matriz" carregando={pendente}>
            {nova ? "Criar matriz" : "Salvar"}
          </BotaoEnviar>
        )}
      </BarraAcao>
    </div>
  );
}
