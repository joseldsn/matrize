"use client";

import type { StatusEquivalencia } from "@prisma/client";
import { useActionState, useEffect, useState, useTransition, type FormEvent } from "react";

import { AvisoSaida } from "@/components/ds/aviso-saida";
import { BarraAcao, BotaoLink } from "@/components/ds/botao";
import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoArea, GrupoOpcoes, OpcaoCartao } from "@/components/ds/campos";
import { Aviso } from "@/components/ds/retorno";
import { errosPorCampo, temErros, type ErrosCampos } from "@/lib/formularios";
import type { DisciplinaDaUfu, SeletorDaUfu } from "@/modules/equivalencias/consultas";
import { equivalenciaEdicaoSchema, equivalenciaSchema } from "@/modules/equivalencias/schemas";
import type { EscolhaEquivalencia } from "@/modules/equivalencias/seletor";
import { avisoDeCarga, avisoDeReabertura, resumoDoFormulario } from "@/modules/equivalencias/visao";

import { salvarEquivalenciaAction, type CampoEquivalencia, type EstadoEquivalencia } from "./actions";
import { focarCampo, LadoDaUfu } from "./lado-ufu";

const ORDEM: readonly CampoEquivalencia[] = ["origemDisciplinaIds", "equivalenteDisciplinaIds", "observacoes", "statusInicial"];
const ANCORA: Record<CampoEquivalencia, string> = {
  origemDisciplinaIds: "eq-origem",
  equivalenteDisciplinaIds: "eq-equivalente",
  observacoes: "eq-observacoes",
  statusInicial: "eq-situacao",
};

const focarPrimeiro = (erros: ErrosCampos<CampoEquivalencia>) => {
  const campo = ORDEM.find((c) => erros[c]);
  if (campo) focarCampo(ANCORA[campo]);
};

export interface ValoresIniciaisEquivalencia {
  origem: string[];
  equivalente: string[];
  observacoes: string;
  status: StatusEquivalencia | null;
}

export function FormEquivalencia({
  id,
  seletor,
  extras,
  inicial,
  voltar,
}: {
  id: string | null;
  seletor: SeletorDaUfu;
  extras: DisciplinaDaUfu[];
  inicial: ValoresIniciaisEquivalencia;
  voltar: string;
}) {
  const novo = id === null;
  const [estado, enviar, pendente] = useActionState<EstadoEquivalencia, FormData>(salvarEquivalenciaAction.bind(null, id), {});
  const [, iniciar] = useTransition();
  const [errosLocais, setErrosLocais] = useState<ErrosCampos<CampoEquivalencia> | null>(null);
  useEffect(() => {
    setErrosLocais(null);
    if (estado.erros) focarPrimeiro(estado.erros);
  }, [estado]);
  const erros = errosLocais ?? estado.erros ?? {};

  const [escolha, setEscolha] = useState<EscolhaEquivalencia>({ origem: inicial.origem, equivalente: inicial.equivalente });
  const [observacoes, setObservacoes] = useState(inicial.observacoes);
  const [situacao, setSituacao] = useState<"APROVADA" | "EM_ANALISE">("APROVADA");

  const porId = new Map([...extras, ...seletor.disciplinas].map((d) => [d.id, d]));
  const lado = (ids: readonly string[]) => ids.map((x) => porId.get(x)).filter((d): d is DisciplinaDaUfu => Boolean(d));
  const precisa = lado(escolha.origem);
  const aproveitado = lado(escolha.equivalente);
  const coordenados = seletor.cursos.filter((c) => c.coordenado).map((c) => c.id);
  const cargaMenor = avisoDeCarga("INTERNA", precisa, aproveitado);

  const sujo =
    JSON.stringify([escolha, observacoes, situacao]) !==
    JSON.stringify([{ origem: inicial.origem, equivalente: inicial.equivalente }, inicial.observacoes, "APROVADA"]);

  const mudarEscolha = (e: EscolhaEquivalencia) => {
    setEscolha(e);
    setErrosLocais((x) => (x ? { ...x, origemDisciplinaIds: undefined, equivalenteDisciplinaIds: undefined } : x));
  };

  const aoEnviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const valores = {
      origemDisciplinaIds: escolha.origem,
      equivalenteDisciplinaIds: escolha.equivalente,
      observacoes,
      statusInicial: situacao,
    };
    const r = (novo ? equivalenciaSchema : equivalenciaEdicaoSchema).safeParse(valores);
    const locais = r.success ? {} : errosPorCampo<CampoEquivalencia>(r.error);
    setErrosLocais(locais);
    if (temErros(locais)) {
      focarPrimeiro(locais);
      return;
    }
    const dados = new FormData(e.currentTarget);
    iniciar(() => enviar(dados));
  };

  const aviso = !novo && inicial.status ? avisoDeReabertura("INTERNA", inicial.status) : null;
  const rotuloEnviar = !novo ? "Salvar" : situacao === "APROVADA" ? "Cadastrar e mostrar aos alunos" : "Cadastrar em análise";

  return (
    <div className="mz-pagina-formulario">
      <div className="mz-conteudo">
        <form id="form-equivalencia" action={enviar} onSubmit={aoEnviar} noValidate className="mz-formulario">
          {estado.erro ? <Aviso tom="perigo" titulo={estado.erro} /> : null}
          {aviso ? <Aviso tom="atencao" titulo={aviso} /> : null}
          <LadoDaUfu
            id={ANCORA.origemDisciplinaIds}
            lado="origem"
            name="origemDisciplinaIds"
            rotulo="Para aproveitar"
            ajuda="Disciplina da matriz do aluno."
            erro={erros.origemDisciplinaIds}
            escolha={escolha}
            aoMudar={mudarEscolha}
            seletor={seletor}
            extras={extras}
            cursosPermitidos={coordenados}
            vazio="Nenhuma disciplina nas matrizes publicadas ou arquivadas do seu curso."
          />
          <LadoDaUfu
            id={ANCORA.equivalenteDisciplinaIds}
            lado="equivalente"
            name="equivalenteDisciplinaIds"
            rotulo="O aluno precisa cumprir"
            ajuda="De outra matriz, do mesmo curso ou de outro. Com mais de uma, precisa cumprir todas."
            erro={erros.equivalenteDisciplinaIds}
            escolha={escolha}
            aoMudar={mudarEscolha}
            seletor={seletor}
            extras={extras}
            vazio="Nenhuma disciplina em matriz publicada ou arquivada."
          />
          {cargaMenor ? <Aviso tom="atencao" titulo={cargaMenor} /> : null}
          <CampoArea
            id={ANCORA.observacoes}
            name="observacoes"
            rotulo="Observações"
            opcional
            ajuda="Os alunos veem este texto."
            valor={observacoes}
            aoMudar={setObservacoes}
            erro={erros.observacoes}
            maxLength={2000}
          />
          {novo ? (
            <div id={ANCORA.statusInicial}>
              <GrupoOpcoes legenda="Situação inicial" erro={erros.statusInicial}>
                <OpcaoCartao
                  name="statusInicial"
                  value="APROVADA"
                  rotulo="Aprovada"
                  descricao="Os alunos passam a ver esta equivalência na hora."
                  marcada={situacao === "APROVADA"}
                  aoMudar={() => setSituacao("APROVADA")}
                />
                <OpcaoCartao
                  name="statusInicial"
                  value="EM_ANALISE"
                  rotulo="Em análise"
                  descricao="Só a coordenação vê até a decisão."
                  marcada={situacao === "EM_ANALISE"}
                  aoMudar={() => setSituacao("EM_ANALISE")}
                />
              </GrupoOpcoes>
            </div>
          ) : null}
        </form>
      </div>
      <BarraAcao fixa empilhada resumo={resumoDoFormulario("INTERNA", precisa, aproveitado)}>
        <BotaoLink variante="secundario" href={voltar} className="mz-so-desktop">
          Cancelar
        </BotaoLink>
        <BotaoEnviar form="form-equivalencia" carregando={pendente}>
          {rotuloEnviar}
        </BotaoEnviar>
      </BarraAcao>
      <AvisoSaida sujo={sujo && !pendente} />
    </div>
  );
}
