"use client";

import type { StatusPeriodo } from "@prisma/client";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";

import { Botao } from "@/components/ds/botao";
import { CamadaFormulario, depoisDoHistorico, DialogoConsequencia, useDepoisDeFechar, useFaixa } from "@/components/ds/camadas";
import { CampoTexto, Segmentado } from "@/components/ds/campos";
import type { ItemMenu } from "@/components/ds/menu";
import { Aviso } from "@/components/ds/retorno";
import { useToast } from "@/components/ds/toast";
import { errosPorCampo } from "@/lib/formularios";
import { MENSAGENS } from "@/lib/mensagens";
import { useAcaoComToast } from "@/lib/use-acao-com-toast";
import { useNavegar } from "@/lib/use-transicao-vigiada";
import type { AvaliacaoExclusao } from "@/modules/matrizes/exclusao";
import { CONSEQUENCIAS_ARQUIVAR_PERIODO, textoDaDuplicacao, type ResumoPublicacaoPeriodo } from "@/modules/periodos/lista";
import { periodoDuplicacaoSchema } from "@/modules/periodos/schemas";

import {
  arquivarAction,
  avaliarExclusaoPeriodoAction,
  duplicarAction,
  excluirAction,
  prepararDuplicacaoAction,
  prepararPublicacaoPeriodoAction,
  publicarAction,
  type CampoDuplicacao,
} from "./actions";

export type AcaoPeriodo = "publicar" | "arquivar" | "duplicar" | "excluir";

const ACOES: readonly AcaoPeriodo[] = ["publicar", "arquivar", "duplicar", "excluir"];

export function lerAcaoPeriodo(valor: string | null | undefined): AcaoPeriodo | null {
  return ACOES.includes(valor as AcaoPeriodo) ? (valor as AcaoPeriodo) : null;
}

export interface PeriodoDoCiclo {
  id: string;
  nome: string;
  status: StatusPeriodo;
}

export function acoesDoPeriodo(p: PeriodoDoCiclo) {
  return {
    publicar: p.status === "RASCUNHO",
    arquivar: p.status !== "ARQUIVADO",
    importar: p.status !== "ARQUIVADO",
  };
}

export function itensDoPeriodo(
  p: PeriodoDoCiclo,
  abrir: (a: AcaoPeriodo) => void,
  onde: "lista" | "periodo",
  sem: ReadonlyArray<AcaoPeriodo> = [],
): ItemMenu[] {
  const pode = acoesDoPeriodo(p);
  const itens: ItemMenu[] = [];
  if (onde === "periodo" || p.status !== "ARQUIVADO") {
    itens.push({ rotulo: "Dados da oferta", icone: "pencil", href: `/coordenacao/horarios/${p.id}/editar` });
  }
  if (onde === "periodo" && pode.importar) {
    itens.push({ rotulo: "Importar oferta de PDF", icone: "file-arrow-up", href: `/coordenacao/horarios/importar?periodo=${p.id}` });
  }
  if (!sem.includes("duplicar")) itens.push({ rotulo: "Duplicar", icone: "copy", aoSelecionar: () => abrir("duplicar") });
  if (pode.publicar && !sem.includes("publicar")) itens.push({ rotulo: "Publicar", icone: "circle-check", aoSelecionar: () => abrir("publicar") });
  if (pode.arquivar) itens.push({ rotulo: "Arquivar", icone: "box-archive", aoSelecionar: () => abrir("arquivar") });
  itens.push({ rotulo: "Excluir", icone: "trash-can", perigo: true, aoSelecionar: () => abrir("excluir") });
  return itens;
}

type Sugestao = { nome: string; ano: number; semestre: 1 | 2; ofertasAtivas: number; cursoNome: string };

export function DialogosPeriodo({
  periodo,
  acao,
  aoMudar,
  noPeriodo,
}: {
  periodo: PeriodoDoCiclo;
  acao: AcaoPeriodo | null;
  aoMudar: (acao: AcaoPeriodo | null) => void;
  noPeriodo?: boolean;
}) {
  const { mostrar } = useToast();
  const comToast = useAcaoComToast();
  const [publicacao, setPublicacao] = useState<ResumoPublicacaoPeriodo | null>(null);
  const [exclusao, setExclusao] = useState<AvaliacaoExclusao | null>(null);
  const [duplicacao, setDuplicacao] = useState<Sugestao | null>(null);
  const proximo = useRef<AcaoPeriodo | null>(null);
  const aoMudarRef = useRef(aoMudar);
  aoMudarRef.current = aoMudar;

  useEffect(() => {
    let vivo = true;
    const falhou = () => {
      if (!vivo) return;
      mostrar({ texto: "Não foi possível consultar a oferta. Tente de novo.", erro: true });
      aoMudarRef.current(null);
    };
    if (acao === "publicar") prepararPublicacaoPeriodoAction(periodo.id).then((r) => vivo && setPublicacao(r), falhou);
    if (acao === "excluir") avaliarExclusaoPeriodoAction(periodo.id).then((r) => vivo && setExclusao(r), falhou);
    if (acao === "duplicar") prepararDuplicacaoAction(periodo.id).then((r) => vivo && setDuplicacao(r), falhou);
    if (acao === null) {
      setPublicacao(null);
      setExclusao(null);
      setDuplicacao(null);
    }
    return () => {
      vivo = false;
    };
  }, [acao, periodo.id, mostrar]);

  useEffect(() => {
    const p = proximo.current;
    if (acao !== null || !p) return;
    proximo.current = null;
    depoisDoHistorico(() => aoMudarRef.current(p));
  }, [acao]);

  const fechar = () => aoMudar(null);
  const recusaExclusao = exclusao && !exclusao.permitido ? exclusao.recusa : undefined;

  return (
    <>
      <DialogoConsequencia
        aberta={acao === "publicar" && publicacao !== null}
        aoFechar={fechar}
        titulo={`Publicar a oferta ${periodo.nome}?`}
        consequencias={publicacao?.consequencias}
        confirmar="Publicar oferta"
        recusa={publicacao?.recusa ?? undefined}
        tituloRecusa="Não é possível publicar"
        aoConfirmar={() => comToast(() => publicarAction(periodo.id), "periodo.publicado")}
      />
      <DialogoConsequencia
        aberta={acao === "arquivar"}
        aoFechar={fechar}
        titulo={`Arquivar a oferta ${periodo.nome}?`}
        consequencias={CONSEQUENCIAS_ARQUIVAR_PERIODO}
        confirmar="Arquivar oferta"
        aoConfirmar={() => comToast(() => arquivarAction(periodo.id), "periodo.arquivado")}
      />
      <DialogoConsequencia
        aberta={acao === "excluir" && exclusao !== null}
        aoFechar={fechar}
        titulo={`Excluir a oferta ${periodo.nome}?`}
        tom="perigo"
        irreversivel
        confirmar="Excluir oferta"
        consequencias={exclusao?.permitido ? exclusao.consequencias : undefined}
        digitar={exclusao?.permitido ? periodo.nome : undefined}
        recusa={recusaExclusao}
        saida={
          recusaExclusao && periodo.status !== "ARQUIVADO"
            ? {
                rotulo: "Arquivar oferta",
                aoClicar: () => {
                  proximo.current = "arquivar";
                  aoMudar(null);
                },
              }
            : undefined
        }
        aoConfirmar={() =>
          noPeriodo ? excluirAction(periodo.id, true) : comToast(() => excluirAction(periodo.id, false), "periodo.excluido")
        }
      />
      <DialogoDuplicar periodo={periodo} sugestao={acao === "duplicar" ? duplicacao : null} aoFechar={fechar} />
    </>
  );
}

const SEMESTRES = [
  { valor: "1", rotulo: "1º" },
  { valor: "2", rotulo: "2º" },
];

export function DialogoDuplicar({
  periodo,
  sugestao,
  aoFechar,
}: {
  periodo: PeriodoDoCiclo;
  sugestao: Sugestao | null;
  aoFechar: () => void;
}) {
  const { push } = useNavegar();
  const faixa = useFaixa();
  const { mostrar } = useToast();
  const aberta = sugestao !== null;
  const depois = useDepoisDeFechar(aberta);
  const [nome, setNome] = useState("");
  const [nomeEditado, setNomeEditado] = useState(false);
  const [ano, setAno] = useState("");
  const [semestre, setSemestre] = useState("1");
  const [erros, setErros] = useState<Partial<Record<CampoDuplicacao, string>>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    if (!sugestao) return;
    setNome(sugestao.nome);
    setNomeEditado(false);
    setAno(String(sugestao.ano));
    setSemestre(String(sugestao.semestre));
    setErros({});
    setErro(null);
  }, [sugestao]);

  const mudarAno = (v: string) => {
    setAno(v);
    setErros((e) => ({ ...e, novoAno: undefined, novoSemestre: undefined }));
    if (!nomeEditado) setNome(`${v}/${semestre}`);
  };
  const mudarSemestre = (v: string) => {
    setSemestre(v);
    setErros((e) => ({ ...e, novoSemestre: undefined }));
    if (!nomeEditado) setNome(`${ano}/${v}`);
  };

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const dados = { novoNome: nome, novoAno: ano, novoSemestre: semestre };
    const local = periodoDuplicacaoSchema.safeParse(dados);
    if (!local.success) {
      setErros(errosPorCampo<CampoDuplicacao>(local.error));
      return;
    }
    iniciar(async () => {
      setErro(null);
      const r = await duplicarAction(periodo.id, dados);
      if (r.id) {
        const id = r.id;
        mostrar({ texto: MENSAGENS["periodo.duplicado"] });
        depois(() => push(`/coordenacao/horarios/${id}`));
        aoFechar();
        return;
      }
      setErros(r.erros ?? {});
      setErro(r.erro ?? null);
    });
  };

  const total = faixa === "celular";
  const sujo =
    aberta &&
    sugestao !== null &&
    (nome !== sugestao.nome || ano !== String(sugestao.ano) || semestre !== String(sugestao.semestre)) &&
    !pendente;
  return (
    <CamadaFormulario
      aberta={aberta}
      aoFechar={() => !pendente && aoFechar()}
      titulo={`Duplicar a oferta ${periodo.nome}`}
      largura="formulario"
      sujo={sujo}
      botoes={
        <>
          <Botao variante="secundario" larguraTotal={total} onClick={aoFechar} desabilitado={pendente}>
            Cancelar
          </Botao>
          <Botao tipo="submit" form="form-duplicar-periodo" larguraTotal={total} carregando={pendente}>
            Duplicar oferta
          </Botao>
        </>
      }
    >
      <form id="form-duplicar-periodo" className="mz-formulario" onSubmit={enviar} noValidate>
        {sugestao ? <p className="mz-paragrafo">{textoDaDuplicacao(sugestao)}</p> : null}
        {erro ? <Aviso tom="perigo" titulo={erro} /> : null}
        <div className="mz-campos-par">
          <CampoTexto
            rotulo="Ano"
            name="novoAno"
            tipo="numero"
            inputMode="numeric"
            valor={ano}
            aoMudar={mudarAno}
            erro={erros.novoAno}
            required
          />
          <Segmentado
            rotulo="Semestre"
            name="novoSemestre"
            larguraTotal
            opcoes={SEMESTRES}
            valor={semestre}
            aoMudar={mudarSemestre}
            erro={erros.novoSemestre}
          />
        </div>
        <CampoTexto
          rotulo="Nome da nova oferta"
          name="novoNome"
          valor={nome}
          aoMudar={(v) => {
            setNome(v);
            setNomeEditado(true);
            setErros((e) => ({ ...e, novoNome: undefined }));
          }}
          erro={erros.novoNome}
          ajuda="Sugerido pelo ano e pelo semestre."
          maxLength={120}
          autoComplete="off"
          required
        />
      </form>
    </CamadaFormulario>
  );
}
