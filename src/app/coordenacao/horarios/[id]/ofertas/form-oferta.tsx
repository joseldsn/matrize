"use client";

import { useActionState, useEffect, useMemo, useState, useTransition, type FormEvent } from "react";

import { AvisoSaida } from "@/components/ds/aviso-saida";
import { Botao, BarraAcao, BotaoIcone, BotaoLink } from "@/components/ds/botao";
import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoArea, CampoTexto, Segmentado } from "@/components/ds/campos";
import { Icone } from "@/components/ds/base";
import { Aviso } from "@/components/ds/retorno";
import { FolhaEscolherDisciplina, SeletorDisciplina, type GrupoOpcoesDisciplina } from "@/components/ds/seletor-disciplina";
import type { DisciplinaOfertavelForm } from "@/modules/periodos/consultas";
import {
  errosDaOferta,
  temErrosOferta,
  validarOferta,
  type CampoOferta,
  type ErrosOferta,
  type LinhaHorarioForm,
  type ValoresOferta,
} from "@/modules/ofertas/formulario";

import { salvarOfertaAction, type EstadoOferta } from "./actions";

const DIAS = [
  { valor: "SEGUNDA", rotulo: "Seg" },
  { valor: "TERCA", rotulo: "Ter" },
  { valor: "QUARTA", rotulo: "Qua" },
  { valor: "QUINTA", rotulo: "Qui" },
  { valor: "SEXTA", rotulo: "Sex" },
  { valor: "SABADO", rotulo: "Sáb" },
];
const MODALIDADES = [
  { valor: "PRESENCIAL", rotulo: "Presencial" },
  { valor: "REMOTA", rotulo: "Remota" },
  { valor: "HIBRIDA", rotulo: "Híbrida" },
];
const ORDEM: readonly CampoOferta[] = ["disciplinaId", "turma", "horarios", "professor", "sala", "campus", "modalidade", "observacoes"];
const LINHA_VAZIA: LinhaHorarioForm = { diaSemana: "", horaInicio: "", horaFim: "" };
const SEM_ERROS: ErrosOferta = { campos: {}, horarios: {} };

function focarPrimeiro(e: ErrosOferta) {
  const linhas = Object.keys(e.horarios).map(Number).sort((a, b) => a - b);
  const campo = ORDEM.find((c) => e.campos[c] && (c === "disciplinaId" || c === "turma"));
  let alvo: string | null = null;
  if (campo === "disciplinaId") alvo = "oferta-disciplina";
  else if (campo === "turma") alvo = "oferta-turma";
  else if (linhas.length) {
    const i = linhas[0]!;
    const l = e.horarios[i]!;
    alvo = l.diaSemana ? `oferta-dia-${i}` : l.horaInicio ? `oferta-inicio-${i}` : `oferta-fim-${i}`;
  } else {
    const resto = ORDEM.find((c) => e.campos[c]);
    if (resto) alvo = resto === "horarios" ? "oferta-adicionar-horario" : `oferta-${resto}`;
  }
  if (!alvo) return;
  requestAnimationFrame(() => {
    const el = document.getElementById(alvo);
    if (!el) return;
    const foco = el.matches("input, textarea, select, button")
      ? el
      : (el.querySelector<HTMLElement>("input:checked") ?? el.querySelector<HTMLElement>("input, button, textarea, select"));
    foco?.focus();
  });
}

export function OfertaForm({
  periodoId,
  ofertaId,
  disciplinas,
  inicial,
  voltar,
}: {
  periodoId: string;
  ofertaId: string | null;
  disciplinas: DisciplinaOfertavelForm[];
  inicial: ValoresOferta;
  voltar: string;
}) {
  const [estado, enviar, pendente] = useActionState<EstadoOferta, FormData>(salvarOfertaAction.bind(null, periodoId, ofertaId), {});
  const [, iniciar] = useTransition();
  const [v, setV] = useState<ValoresOferta>(() => ({
    ...inicial,
    horarios: inicial.horarios.length ? inicial.horarios : [LINHA_VAZIA],
  }));
  const [errosLocais, setErrosLocais] = useState<ErrosOferta | null>(null);
  const [escolhendo, setEscolhendo] = useState(false);

  useEffect(() => {
    setErrosLocais(null);
    if (estado.erros) focarPrimeiro(estado.erros);
  }, [estado]);
  const erros = errosLocais ?? estado.erros ?? SEM_ERROS;
  const novo = ofertaId === null;

  const disciplina = disciplinas.find((d) => d.id === v.disciplinaId) ?? null;
  const grupos = useMemo<GrupoOpcoesDisciplina[]>(() => {
    const variasMatrizes = new Set(disciplinas.map((d) => d.matrizNome)).size > 1;
    const mapa = new Map<string, GrupoOpcoesDisciplina>();
    for (const d of disciplinas) {
      const titulo = variasMatrizes ? `${d.matrizNome} · ${d.periodo}` : d.periodo;
      const g = mapa.get(titulo) ?? { chave: titulo, titulo, opcoes: [] };
      g.opcoes.push({ chave: d.id, codigo: d.codigo, nome: d.nome, horas: d.cargaHoraria, cor: d.cor });
      mapa.set(titulo, g);
    }
    return [...mapa.values()];
  }, [disciplinas]);

  const sujo = JSON.stringify(v) !== JSON.stringify({ ...inicial, horarios: inicial.horarios.length ? inicial.horarios : [LINHA_VAZIA] });

  const mudar = <K extends keyof ValoresOferta>(campo: K, valor: ValoresOferta[K]) => setV((x) => ({ ...x, [campo]: valor }));
  const mudarHorario = (i: number, m: Partial<LinhaHorarioForm>) =>
    setV((x) => ({ ...x, horarios: x.horarios.map((h, j) => (j === i ? { ...h, ...m } : h)) }));
  const adicionarHorario = () => setV((x) => ({ ...x, horarios: [...x.horarios, LINHA_VAZIA] }));
  const removerHorario = (i: number) => setV((x) => ({ ...x, horarios: x.horarios.filter((_, j) => j !== i) }));

  const aoEnviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const r = validarOferta(v);
    const locais = r.success ? SEM_ERROS : errosDaOferta(r.error);
    setErrosLocais(locais);
    if (temErrosOferta(locais)) {
      focarPrimeiro(locais);
      return;
    }
    const dados = new FormData(e.currentTarget);
    iniciar(() => enviar(dados));
  };

  const semDisciplinas = disciplinas.length === 0;

  return (
    <div className="mz-pagina-formulario">
      <div className="mz-conteudo">
        <form id="form-oferta" action={enviar} onSubmit={aoEnviar} noValidate className="mz-formulario">
          {estado.erro ? <Aviso tom="perigo" titulo={estado.erro} /> : null}
          {semDisciplinas && novo ? (
            <Aviso
              tom="atencao"
              titulo="Nenhuma disciplina disponível para ofertar."
              texto="Só entram disciplinas ativas de matrizes publicadas deste curso. Publique a matriz e volte aqui."
            />
          ) : null}
          <input type="hidden" name="disciplinaId" value={v.disciplinaId} />
          <input type="hidden" name="horarios" value={JSON.stringify(v.horarios)} />
          <input type="hidden" name="modalidade" value={v.modalidade} />
          <div id="oferta-disciplina">
            <SeletorDisciplina
              rotulo="Disciplina"
              itens={
                disciplina
                  ? [{ chave: disciplina.id, codigo: disciplina.codigo, nome: disciplina.nome, horas: disciplina.cargaHoraria, cor: disciplina.cor }]
                  : []
              }
              acao={disciplina ? "Trocar disciplina" : "Escolher disciplina"}
              vazio="Nenhuma disciplina escolhida."
              ajuda="Só disciplinas ativas das matrizes publicadas do curso."
              erro={erros.campos.disciplinaId}
              aoAdicionar={semDisciplinas ? undefined : () => setEscolhendo(true)}
              aoRemover={() => mudar("disciplinaId", "")}
            />
          </div>
          <CampoTexto
            id="oferta-turma"
            name="turma"
            rotulo="Código da turma"
            valor={v.turma}
            aoMudar={(x) => mudar("turma", x)}
            erro={erros.campos.turma}
            maxLength={20}
            autoComplete="off"
            required
          />
          <fieldset className="mz-horarios" aria-describedby={erros.campos.horarios ? "oferta-horarios-erro" : undefined}>
            <legend className="mz-campo-rotulo">Horários</legend>
            {v.horarios.map((h, i) => {
              const e = erros.horarios[i] ?? {};
              return (
                <fieldset key={i} className="mz-horario-linha">
                  <legend className="mz-vh">{`${i + 1}º horário`}</legend>
                  <div id={`oferta-dia-${i}`}>
                    <Segmentado
                      rotulo="Dia"
                      rotuloOculto
                      name={`dia-${i}`}
                      larguraTotal
                      opcoes={DIAS}
                      valor={h.diaSemana}
                      aoMudar={(x) => mudarHorario(i, { diaSemana: x })}
                      erro={e.diaSemana}
                    />
                  </div>
                  <div className="mz-horario-horas">
                    <CampoTexto
                      id={`oferta-inicio-${i}`}
                      rotulo="Início"
                      tipo="hora"
                      valor={h.horaInicio}
                      aoMudar={(x) => mudarHorario(i, { horaInicio: x })}
                      erro={e.horaInicio}
                    />
                    <CampoTexto
                      id={`oferta-fim-${i}`}
                      rotulo="Fim"
                      tipo="hora"
                      valor={h.horaFim}
                      aoMudar={(x) => mudarHorario(i, { horaFim: x })}
                      erro={e.horaFim}
                    />
                    {v.horarios.length > 1 ? (
                      <BotaoIcone icone="xmark" rotulo={`Remover o ${i + 1}º horário`} onClick={() => removerHorario(i)} />
                    ) : null}
                  </div>
                </fieldset>
              );
            })}
            <div>
              <Botao id="oferta-adicionar-horario" variante="secundario" icone="plus" tamanho="compacto" onClick={adicionarHorario}>
                Adicionar horário
              </Botao>
            </div>
            {erros.campos.horarios ? (
              <span className="mz-campo-erro" id="oferta-horarios-erro">
                <Icone nome="circle-exclamation" tamanho={16} />
                {erros.campos.horarios}
              </span>
            ) : null}
          </fieldset>
          <CampoTexto
            id="oferta-professor"
            name="professor"
            rotulo="Professor(a)"
            opcional
            valor={v.professor}
            aoMudar={(x) => mudar("professor", x)}
            erro={erros.campos.professor}
            maxLength={255}
            autoComplete="off"
          />
          <div className="mz-campos-par">
            <CampoTexto
              id="oferta-sala"
              name="sala"
              rotulo="Sala"
              opcional
              valor={v.sala}
              aoMudar={(x) => mudar("sala", x)}
              erro={erros.campos.sala}
              maxLength={60}
              autoComplete="off"
            />
            <CampoTexto
              id="oferta-campus"
              name="campus"
              rotulo="Campus"
              opcional
              valor={v.campus}
              aoMudar={(x) => mudar("campus", x)}
              erro={erros.campos.campus}
              maxLength={120}
              autoComplete="off"
            />
          </div>
          <div className="mz-pilha" id="oferta-modalidade">
            <Segmentado
              rotulo={
                <>
                  Modalidade<span className="mz-campo-opcional"> (opcional)</span>
                </>
              }
              name="modalidade-escolha"
              larguraTotal
              opcoes={MODALIDADES}
              valor={v.modalidade}
              aoMudar={(x) => mudar("modalidade", x)}
              erro={erros.campos.modalidade}
            />
            {v.modalidade ? (
              <div>
                <Botao variante="terciario" tamanho="compacto" onClick={() => mudar("modalidade", "")}>
                  Limpar modalidade
                </Botao>
              </div>
            ) : null}
          </div>
          <CampoArea
            id="oferta-observacoes"
            name="observacoes"
            rotulo="Observações"
            opcional
            valor={v.observacoes}
            aoMudar={(x) => mudar("observacoes", x)}
            erro={erros.campos.observacoes}
            ajuda="Os alunos veem na consulta da turma."
            maxLength={1000}
            linhas={4}
          />
        </form>
      </div>
      <BarraAcao fixa>
        <BotaoLink variante="secundario" href={voltar} className="mz-so-desktop">
          Cancelar
        </BotaoLink>
        <BotaoEnviar form="form-oferta" carregando={pendente} desabilitado={semDisciplinas && novo}>
          {novo ? "Criar turma" : "Salvar"}
        </BotaoEnviar>
      </BarraAcao>
      <FolhaEscolherDisciplina
        aberta={escolhendo}
        aoFechar={() => setEscolhendo(false)}
        titulo="Escolher disciplina"
        grupos={grupos}
        vazio="Nenhuma disciplina disponível para ofertar."
        aoEscolher={(id) => {
          mudar("disciplinaId", id);
          setEscolhendo(false);
        }}
      />
      <AvisoSaida sujo={sujo && !pendente} />
    </div>
  );
}
