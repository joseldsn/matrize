"use client";

import type { StatusEquivalencia } from "@prisma/client";
import { useActionState, useEffect, useState, useTransition, type FormEvent } from "react";

import { AvisoSaida } from "@/components/ds/aviso-saida";
import { BarraAcao, BotaoLink } from "@/components/ds/botao";
import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoArea, GrupoOpcoes, OpcaoCartao } from "@/components/ds/campos";
import { Aviso } from "@/components/ds/retorno";
import { errosPorCampo, temErros, type ErrosCampos } from "@/lib/formularios";
import type {
  CatalogoDoFormulario,
  DisciplinaDaUfu,
  DisciplinaExternaDoSeletor,
  SeletorDaUfu,
} from "@/modules/equivalencias/consultas";
import { equivalenciaExternaEdicaoSchema, equivalenciaExternaSchema } from "@/modules/equivalencias/schemas";
import type { EscolhaEquivalencia } from "@/modules/equivalencias/seletor";
import { avisoDeCarga, avisoDeReabertura, resumoDoFormulario } from "@/modules/equivalencias/visao";

import { focarCampo, LadoDaUfu } from "../lado-ufu";
import { salvarAnaliseExternaAction, type CampoAnaliseExterna, type EstadoAnaliseExterna } from "./actions";
import { LadoExterno, type EscolhaExterna } from "./lado-externo";

const ERRO_INATIVA = "Há disciplina externa inativa, ou de curso ou instituição inativos, na seleção. Remova-a ou reative o cadastro no catálogo.";

const ORDEM: readonly CampoAnaliseExterna[] = ["disciplinaExternaIds", "origemDisciplinaIds", "observacoes", "statusInicial"];
const ANCORA: Record<CampoAnaliseExterna, string> = {
  disciplinaExternaIds: "an-externas",
  origemDisciplinaIds: "an-ufu",
  observacoes: "an-observacoes",
  statusInicial: "an-situacao",
};

const focarPrimeiro = (erros: ErrosCampos<CampoAnaliseExterna>) => {
  const campo = ORDEM.find((c) => erros[c]);
  if (campo) focarCampo(ANCORA[campo]);
};

export interface ValoresIniciaisAnalise {
  instituicaoId: string;
  cursoExternoId: string;
  externas: string[];
  origem: string[];
  observacoes: string;
  status: StatusEquivalencia | null;
}

export function FormAnaliseExterna({
  id,
  seletor,
  extras,
  catalogo,
  inativas,
  inicial,
  voltar,
}: {
  id: string | null;
  seletor: SeletorDaUfu;
  extras: DisciplinaDaUfu[];
  catalogo: CatalogoDoFormulario;
  inativas: DisciplinaExternaDoSeletor[];
  inicial: ValoresIniciaisAnalise;
  voltar: string;
}) {
  const novo = id === null;
  const [estado, enviar, pendente] = useActionState<EstadoAnaliseExterna, FormData>(salvarAnaliseExternaAction.bind(null, id), {});
  const [, iniciar] = useTransition();
  const [errosLocais, setErrosLocais] = useState<ErrosCampos<CampoAnaliseExterna> | null>(null);
  useEffect(() => {
    setErrosLocais(null);
    if (estado.erros) focarPrimeiro(estado.erros);
  }, [estado]);
  const erros = errosLocais ?? estado.erros ?? {};

  const [externa, setExterna] = useState<EscolhaExterna>({
    instituicaoId: inicial.instituicaoId,
    cursoId: inicial.cursoExternoId,
    ids: inicial.externas,
  });
  const [escolha, setEscolha] = useState<EscolhaEquivalencia>({ origem: inicial.origem, equivalente: [] });
  const [observacoes, setObservacoes] = useState(inicial.observacoes);
  const [situacao, setSituacao] = useState<"APROVADA" | "EM_ANALISE">("EM_ANALISE");

  const [cadastradas, setCadastradas] = useState<DisciplinaExternaDoSeletor[]>([]);
  const externasPorId = new Map([...inativas, ...catalogo.disciplinas, ...cadastradas].map((d) => [d.id, d]));
  const escolhidasFora = externa.ids.map((x) => externasPorId.get(x)).filter((d): d is DisciplinaExternaDoSeletor => Boolean(d));
  const porId = new Map([...extras, ...seletor.disciplinas].map((d) => [d.id, d]));
  const naUfu = escolha.origem.map((x) => porId.get(x)).filter((d): d is DisciplinaDaUfu => Boolean(d));
  const fora = escolhidasFora.map((d) => ({ codigo: d.codigo, nome: d.nome, horas: d.horas }));
  const cargaMenor = avisoDeCarga("EXTERNA", naUfu, fora);

  const sujo =
    JSON.stringify([externa.ids, escolha.origem, observacoes, situacao]) !==
    JSON.stringify([inicial.externas, inicial.origem, inicial.observacoes, "EM_ANALISE"]);

  const mudarExterna = (e: EscolhaExterna) => {
    setExterna(e);
    setErrosLocais((x) => (x ? { ...x, disciplinaExternaIds: undefined } : x));
  };
  const mudarEscolha = (e: EscolhaEquivalencia) => {
    setEscolha(e);
    setErrosLocais((x) => (x ? { ...x, origemDisciplinaIds: undefined } : x));
  };

  const aoEnviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const valores = {
      origemDisciplinaIds: escolha.origem,
      disciplinaExternaIds: externa.ids,
      observacoes,
      statusInicial: situacao,
    };
    const r = (novo ? equivalenciaExternaSchema : equivalenciaExternaEdicaoSchema).safeParse(valores);
    const locais: ErrosCampos<CampoAnaliseExterna> = r.success ? {} : errosPorCampo<CampoAnaliseExterna>(r.error);
    if (!locais.disciplinaExternaIds && escolhidasFora.some((d) => d.inativa)) locais.disciplinaExternaIds = ERRO_INATIVA;
    setErrosLocais(locais);
    if (temErros(locais)) {
      focarPrimeiro(locais);
      return;
    }
    const dados = new FormData(e.currentTarget);
    iniciar(() => enviar(dados));
  };

  const aviso = !novo && inicial.status ? avisoDeReabertura("EXTERNA", inicial.status) : null;
  const resumo = resumoDoFormulario("EXTERNA", naUfu, fora);

  return (
    <div className="mz-pagina-formulario">
      <div className="mz-conteudo">
        <form id="form-analise" action={enviar} onSubmit={aoEnviar} noValidate className="mz-formulario">
          {estado.erro ? <Aviso tom="perigo" titulo={estado.erro} /> : null}
          {aviso ? <Aviso tom="atencao" titulo={aviso} /> : null}
          <section className="mz-formulario-secao" aria-labelledby="secao-fora">
            <h2 className="mz-formulario-secao-titulo" id="secao-fora">
              Cursado fora
            </h2>
            <LadoExterno
              id={ANCORA.disciplinaExternaIds}
              erro={erros.disciplinaExternaIds}
              catalogo={catalogo}
              inativas={inativas}
              escolha={externa}
              aoMudar={mudarExterna}
              aoCadastrar={(d) => setCadastradas((c) => [...c, d])}
            />
          </section>
          <section className="mz-formulario-secao" aria-labelledby="secao-ufu">
            <h2 className="mz-formulario-secao-titulo" id="secao-ufu">
              Na UFU
            </h2>
            <LadoDaUfu
              id={ANCORA.origemDisciplinaIds}
              lado="origem"
              name="origemDisciplinaIds"
              rotulo="Disciplinas do curso"
              ajuda="De uma matriz publicada ou arquivada do curso."
              erro={erros.origemDisciplinaIds}
              escolha={escolha}
              aoMudar={mudarEscolha}
              seletor={seletor}
              extras={extras}
              vazio="Nenhuma disciplina nas matrizes publicadas ou arquivadas do seu curso."
            />
          </section>
          {cargaMenor ? <Aviso tom="atencao" titulo={cargaMenor} /> : null}
          <CampoArea
            id={ANCORA.observacoes}
            name="observacoes"
            rotulo="Observações"
            opcional
            ajuda="Só a coordenação vê."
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
                  value="EM_ANALISE"
                  rotulo="Em análise"
                  descricao="Decidir depois, com parecer."
                  marcada={situacao === "EM_ANALISE"}
                  aoMudar={() => setSituacao("EM_ANALISE")}
                />
                <OpcaoCartao
                  name="statusInicial"
                  value="APROVADA"
                  rotulo="Aprovada"
                  descricao="Para registrar precedente já decidido fora do sistema."
                  marcada={situacao === "APROVADA"}
                  aoMudar={() => setSituacao("APROVADA")}
                />
              </GrupoOpcoes>
            </div>
          ) : null}
        </form>
      </div>
      <BarraAcao fixa empilhada resumo={resumo}>
        <BotaoLink variante="secundario" href={voltar} className="mz-so-desktop">
          Cancelar
        </BotaoLink>
        <BotaoEnviar form="form-analise" carregando={pendente}>
          {novo ? "Registrar análise" : "Salvar"}
        </BotaoEnviar>
      </BarraAcao>
      <AvisoSaida sujo={sujo && !pendente} />
    </div>
  );
}
