"use client";

import { useActionState, useState } from "react";

import { AvisoSaida } from "@/components/ds/aviso-saida";
import { BarraAcao, BotaoLink } from "@/components/ds/botao";
import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CaixaMarcacao, CampoArea, CampoSelecao, CampoTexto, type OpcaoSelecao } from "@/components/ds/campos";
import { Aviso } from "@/components/ds/retorno";
import { errosPorCampo } from "@/lib/formularios";
import { useEnvioValidado } from "@/lib/use-envio-validado";
import { disciplinaExternaEdicaoSchema, disciplinaExternaSchema } from "@/modules/catalogo-externo/schemas";
import { opcoesDePeriodo } from "@/modules/catalogo-externo/visao";

import { salvarDisciplinaExternaAction, type CampoDisciplinaDoCatalogo, type EstadoDisciplinaDoCatalogo } from "./actions";

const CAMPOS = ["cursoExternoId", "codigo", "nome", "cargaHoraria", "periodoRecomendado", "anoReferencia", "ementa"] as const;

const TRAVA = "Esta disciplina fundamenta análise já decidida. Para o conteúdo novo, cadastre outra disciplina com novo ano de referência.";

function validador(edicao: boolean) {
  return (v: Record<CampoDisciplinaDoCatalogo, string>) => {
    const dados = {
      ...v,
      cargaHoraria: v.cargaHoraria.trim(),
      periodoRecomendado: v.periodoRecomendado.trim() || null,
      anoReferencia: v.anoReferencia.trim() || null,
    };
    const r = edicao ? disciplinaExternaEdicaoSchema.safeParse(dados) : disciplinaExternaSchema.safeParse(dados);
    const erros = r.success ? {} : errosPorCampo<CampoDisciplinaDoCatalogo>(r.error);
    return !edicao && !v.cursoExternoId ? { ...erros, cursoExternoId: "Escolha o curso." } : erros;
  };
}

export interface ValoresDisciplinaExterna {
  codigo: string | null;
  nome: string;
  horas: number;
  periodo: number | null;
  ano: number | null;
  ementa: string | null;
}

export function FormDisciplinaExterna({
  instituicaoId,
  disciplinaId,
  cursos,
  cursoInicial,
  inicial,
  travada,
  voltar,
}: {
  instituicaoId: string;
  disciplinaId: string | null;
  cursos: OpcaoSelecao[];
  cursoInicial?: string;
  inicial?: ValoresDisciplinaExterna;
  travada: boolean;
  voltar: string;
}) {
  const edicao = disciplinaId !== null;
  const [estado, enviar, pendente] = useActionState<EstadoDisciplinaDoCatalogo, FormData>(
    salvarDisciplinaExternaAction.bind(null, instituicaoId, disciplinaId),
    {},
  );
  const { erros, aoEnviar } = useEnvioValidado({ enviar, campos: CAMPOS, validar: validador(edicao), estado });
  const [sujo, setSujo] = useState(false);
  const completaCodigo = travada && !inicial?.codigo?.trim();
  const trava = (genero: "o" | "a") => (travada ? `Bloquead${genero} por análise decidida.` : undefined);
  return (
    <div className="mz-pagina-formulario">
      <div className="mz-conteudo">
        <form id="form-disciplina-externa" action={enviar} onSubmit={aoEnviar} onChange={() => setSujo(true)} noValidate className="mz-formulario">
          {travada ? <Aviso tom="info" icone="lock" texto={TRAVA} /> : null}
          {estado.erro ? <Aviso tom="perigo" titulo={estado.erro} /> : null}
          <CampoSelecao
            name="cursoExternoId"
            rotulo="Curso na instituição"
            opcoes={cursos}
            placeholder={edicao || cursos.length === 1 ? null : "Escolha o curso"}
            valorInicial={cursoInicial}
            bloqueado={edicao ? "Fixo na edição." : undefined}
            erro={erros.cursoExternoId}
            required
          />
          <CampoTexto
            name="codigo"
            rotulo="Código"
            required
            valorInicial={inicial?.codigo ?? ""}
            erro={erros.codigo}
            bloqueado={completaCodigo ? undefined : trava("o")}
            maxLength={30}
            autoCapitalize="characters"
            autoComplete="off"
          />
          {completaCodigo ? (
            <CaixaMarcacao
              name="confirmarCodigo"
              rotulo="Confirmo o código"
              descricao="Depois de salvo, o código trava e não poderá ser trocado."
            />
          ) : null}
          <CampoTexto name="nome" rotulo="Nome" valorInicial={inicial?.nome} erro={erros.nome} required maxLength={255} autoComplete="off" />
          <CampoTexto
            name="cargaHoraria"
            rotulo="Carga horária"
            tipo="numero"
            sufixo="h"
            valorInicial={inicial ? String(inicial.horas) : ""}
            erro={erros.cargaHoraria}
            bloqueado={trava("a")}
            required
            maxLength={5}
          />
          <CampoSelecao
            name="periodoRecomendado"
            rotulo="Período"
            opcional
            opcoes={opcoesDePeriodo(inicial?.periodo)}
            placeholder="Não informado"
            valorInicial={inicial?.periodo ? String(inicial.periodo) : ""}
            erro={erros.periodoRecomendado}
          />
          <CampoTexto
            name="anoReferencia"
            rotulo="Ano de referência"
            opcional
            tipo="numero"
            valorInicial={inicial?.ano ? String(inicial.ano) : ""}
            erro={erros.anoReferencia}
            maxLength={4}
          />
          <CampoArea
            name="ementa"
            rotulo="Ementa"
            opcional
            linhas={4}
            valorInicial={inicial?.ementa ?? ""}
            erro={erros.ementa}
            bloqueado={trava("a")}
            maxLength={20000}
          />
        </form>
      </div>
      <BarraAcao fixa>
        <BotaoLink variante="secundario" href={voltar}>
          Cancelar
        </BotaoLink>
        <BotaoEnviar form="form-disciplina-externa" carregando={pendente}>
          {edicao ? "Salvar" : "Cadastrar disciplina"}
        </BotaoEnviar>
      </BarraAcao>
      <AvisoSaida sujo={sujo && !pendente} />
    </div>
  );
}
