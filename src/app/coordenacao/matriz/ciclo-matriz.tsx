"use client";

import type { StatusMatriz } from "@prisma/client";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";

import { Botao } from "@/components/ds/botao";
import {
  CamadaFormulario,
  depoisDoHistorico,
  DialogoConsequencia,
  useDepoisDeFechar,
  useFaixa,
} from "@/components/ds/camadas";
import { CampoSelecao, CampoTexto } from "@/components/ds/campos";
import type { ItemMenu } from "@/components/ds/menu";
import { Aviso } from "@/components/ds/retorno";
import { useToast } from "@/components/ds/toast";
import { plural } from "@/lib/contagem";
import { errosPorCampo } from "@/lib/formularios";
import { MENSAGENS } from "@/lib/mensagens";
import { useAcaoComToast } from "@/lib/use-acao-com-toast";
import { useNavegar } from "@/lib/use-transicao-vigiada";
import type { AvaliacaoExclusao } from "@/modules/matrizes/exclusao";
import type { ResumoPublicacao } from "@/modules/matrizes/publicacao";
import { matrizDuplicacaoSchema } from "@/modules/matrizes/schemas";

import {
  arquivarAction,
  avaliarExclusaoMatrizAction,
  criarVersaoAction,
  excluirMatrizAction,
  inserirPeriodoAction,
  prepararPublicacaoAction,
  prepararVersaoAction,
  publicarAction,
  type CampoVersao,
} from "./actions";

export type AcaoCiclo = "publicar" | "arquivar" | "versao" | "excluir" | "periodo";

const ACOES: readonly AcaoCiclo[] = ["publicar", "arquivar", "versao", "excluir", "periodo"];

export function lerAcaoCiclo(valor: string | null | undefined): AcaoCiclo | null {
  return ACOES.includes(valor as AcaoCiclo) ? (valor as AcaoCiclo) : null;
}

export interface MatrizDoCiclo {
  id: string;
  nome: string;
  status: StatusMatriz;
  qtdePeriodos: number;
}

export function acoesDoCiclo(m: MatrizDoCiclo, onde: "lista" | "matriz") {
  const rascunho = m.status === "RASCUNHO";
  return {
    dados: onde === "matriz" || rascunho,
    inserirPeriodo: onde === "matriz" && rascunho,
    publicar: rascunho,
    arquivar: m.status !== "ARQUIVADA",
  };
}

export function itensDoCiclo(
  m: MatrizDoCiclo,
  abrir: (a: AcaoCiclo) => void,
  onde: "lista" | "matriz",
  sem: ReadonlyArray<AcaoCiclo> = [],
): ItemMenu[] {
  const pode = acoesDoCiclo(m, onde);
  const itens: ItemMenu[] = [];
  if (pode.dados) itens.push({ rotulo: "Dados da matriz", icone: "pencil", href: `/coordenacao/matriz/${m.id}/editar` });
  if (pode.inserirPeriodo && !sem.includes("periodo")) {
    itens.push({
      rotulo: "Inserir período",
      icone: "circle-plus",
      motivo: m.qtdePeriodos >= 20 ? "A matriz já tem o máximo de 20 períodos." : undefined,
      aoSelecionar: () => abrir("periodo"),
    });
  }
  if (!sem.includes("versao")) itens.push({ rotulo: "Criar nova versão", icone: "copy", aoSelecionar: () => abrir("versao") });
  if (pode.publicar && !sem.includes("publicar")) itens.push({ rotulo: "Publicar", icone: "circle-check", aoSelecionar: () => abrir("publicar") });
  if (pode.arquivar) itens.push({ rotulo: "Arquivar", icone: "box-archive", aoSelecionar: () => abrir("arquivar") });
  itens.push({ rotulo: "Excluir", icone: "trash-can", perigo: true, aoSelecionar: () => abrir("excluir") });
  return itens;
}

function consequenciasDeArquivar(status: StatusMatriz): string[] {
  return status === "PUBLICADA"
    ? ["a matriz fica somente leitura", "não volta a ser publicada; para mudar, crie uma nova versão", "quem a usa continua vendo o histórico"]
    : ["a matriz fica somente leitura", "não pode mais ser publicada; para aproveitar o que foi feito, crie uma nova versão"];
}

export function DialogosCiclo({
  matriz,
  acao,
  aoMudar,
  naMatriz,
}: {
  matriz: MatrizDoCiclo;
  acao: AcaoCiclo | null;
  aoMudar: (acao: AcaoCiclo | null) => void;
  naMatriz?: boolean;
}) {
  const { mostrar } = useToast();
  const comToast = useAcaoComToast();
  const [publicacao, setPublicacao] = useState<(ResumoPublicacao & { nome: string }) | null>(null);
  const [exclusao, setExclusao] = useState<AvaliacaoExclusao | null>(null);
  const [versao, setVersao] = useState<{ nome: string; ano: number; disciplinas: number } | null>(null);
  const proximo = useRef<AcaoCiclo | null>(null);
  const aoMudarRef = useRef(aoMudar);
  aoMudarRef.current = aoMudar;

  useEffect(() => {
    let vivo = true;
    const falhou = () => {
      if (!vivo) return;
      mostrar({ texto: "Não foi possível consultar a matriz. Tente de novo.", erro: true });
      aoMudarRef.current(null);
    };
    if (acao === "publicar") prepararPublicacaoAction(matriz.id).then((r) => vivo && setPublicacao(r), falhou);
    if (acao === "excluir") avaliarExclusaoMatrizAction(matriz.id).then((r) => vivo && setExclusao(r), falhou);
    if (acao === "versao") prepararVersaoAction(matriz.id).then((r) => vivo && setVersao(r), falhou);
    if (acao === null) {
      setPublicacao(null);
      setExclusao(null);
      setVersao(null);
    }
    return () => {
      vivo = false;
    };
  }, [acao, matriz.id, mostrar]);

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
        titulo={`Publicar a matriz “${matriz.nome}”?`}
        consequencias={publicacao?.consequencias}
        confirmar="Publicar matriz"
        recusa={publicacao?.recusa ?? undefined}
        tituloRecusa="Não é possível publicar"
        aoConfirmar={() => comToast(() => publicarAction(matriz.id), "matriz.publicada")}
      >
        {publicacao?.aviso ? <Aviso tom="atencao" titulo="Pré-requisitos em ciclo" texto={publicacao.aviso} /> : null}
      </DialogoConsequencia>
      <DialogoConsequencia
        aberta={acao === "arquivar"}
        aoFechar={fechar}
        titulo={`Arquivar a matriz “${matriz.nome}”?`}
        consequencias={consequenciasDeArquivar(matriz.status)}
        confirmar="Arquivar matriz"
        aoConfirmar={() => comToast(() => arquivarAction(matriz.id), "matriz.arquivada")}
      />
      <DialogoConsequencia
        aberta={acao === "excluir" && exclusao !== null}
        aoFechar={fechar}
        titulo={`Excluir a matriz “${matriz.nome}”?`}
        tom="perigo"
        irreversivel
        confirmar="Excluir matriz"
        consequencias={exclusao?.permitido ? exclusao.consequencias : undefined}
        digitar={exclusao?.permitido ? matriz.nome : undefined}
        recusa={recusaExclusao}
        saida={
          recusaExclusao && matriz.status !== "ARQUIVADA"
            ? {
                rotulo: "Arquivar matriz",
                aoClicar: () => {
                  proximo.current = "arquivar";
                  aoMudar(null);
                },
              }
            : undefined
        }
        aoConfirmar={() =>
          naMatriz ? excluirMatrizAction(matriz.id, true) : comToast(() => excluirMatrizAction(matriz.id, false), "matriz.excluida")
        }
      />
      <DialogoVersao matriz={matriz} sugestao={acao === "versao" ? versao : null} aoFechar={fechar} />
      <DialogoInserirPeriodo matriz={matriz} aberta={acao === "periodo"} aoFechar={fechar} />
    </>
  );
}

function DialogoVersao({
  matriz,
  sugestao,
  aoFechar,
}: {
  matriz: MatrizDoCiclo;
  sugestao: { nome: string; ano: number; disciplinas: number } | null;
  aoFechar: () => void;
}) {
  const { push } = useNavegar();
  const faixa = useFaixa();
  const { mostrar } = useToast();
  const aberta = sugestao !== null;
  const depois = useDepoisDeFechar(aberta);
  const [nome, setNome] = useState("");
  const [ano, setAno] = useState("");
  const [erros, setErros] = useState<Partial<Record<CampoVersao, string>>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    if (!sugestao) return;
    setNome(sugestao.nome);
    setAno(String(sugestao.ano));
    setErros({});
    setErro(null);
  }, [sugestao]);

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const dados = { novoNome: nome, novoAnoInicio: ano };
    const local = matrizDuplicacaoSchema.safeParse(dados);
    if (!local.success) {
      setErros(errosPorCampo<CampoVersao>(local.error));
      return;
    }
    iniciar(async () => {
      setErro(null);
      const r = await criarVersaoAction(matriz.id, dados);
      if (r.id) {
        const id = r.id;
        mostrar({ texto: MENSAGENS["matriz.versao-criada"] });
        depois(() => push(`/coordenacao/matriz/${id}`));
        aoFechar();
        return;
      }
      setErros(r.erros ?? {});
      setErro(r.erro ?? null);
    });
  };

  const total = faixa === "celular";
  return (
    <CamadaFormulario
      aberta={aberta}
      aoFechar={() => !pendente && aoFechar()}
      titulo="Criar nova versão"
      largura="formulario"
      sujo={aberta && sugestao !== null && (nome !== sugestao.nome || ano !== String(sugestao.ano)) && !pendente}
      botoes={
        <>
          <Botao variante="secundario" larguraTotal={total} onClick={aoFechar} desabilitado={pendente}>
            Cancelar
          </Botao>
          <Botao tipo="submit" form="form-nova-versao" larguraTotal={total} carregando={pendente}>
            Criar nova versão
          </Botao>
        </>
      }
    >
      <form id="form-nova-versao" className="mz-formulario" onSubmit={enviar} noValidate>
        <p className="mz-paragrafo">
          Cópia de {matriz.nome} em rascunho, no mesmo curso: {plural(sugestao?.disciplinas ?? 0, "disciplina", "disciplinas")} com a
          posição no quadro, a cor, a situação ativa, a ementa e os pré-requisitos. Turmas e histórico de alunos ficam na matriz de
          origem.
        </p>
        {erro ? <Aviso tom="perigo" titulo={erro} /> : null}
        <CampoTexto rotulo="Nome da nova matriz" valor={nome} aoMudar={setNome} erro={erros.novoNome} maxLength={255} autoComplete="off" required />
        <CampoTexto
          rotulo="Ano de início"
          tipo="numero"
          inputMode="numeric"
          valor={ano}
          aoMudar={setAno}
          erro={erros.novoAnoInicio}
          ajuda="Precisa ser um ano sem matriz neste curso."
          largura={160}
          required
        />
      </form>
    </CamadaFormulario>
  );
}

function DialogoInserirPeriodo({ matriz, aberta, aoFechar }: { matriz: MatrizDoCiclo; aberta: boolean; aoFechar: () => void }) {
  const faixa = useFaixa();
  const comToast = useAcaoComToast();
  const ultimo = matriz.qtdePeriodos + 1;
  const [posicao, setPosicao] = useState(String(ultimo));
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    if (aberta) {
      setPosicao(String(ultimo));
      setErro(null);
    }
  }, [aberta, ultimo]);

  const p = Number(posicao);
  const ajuda =
    p > matriz.qtdePeriodos
      ? `O novo período vira o ${ultimo}º, sem mover disciplinas.`
      : `O novo período vira o ${p}º; as disciplinas do ${p}º período em diante passam para o período seguinte.`;
  const opcoes = Array.from({ length: ultimo }, (_, i) => {
    const n = i + 1;
    return { valor: String(n), rotulo: n > matriz.qtdePeriodos ? `Depois do ${matriz.qtdePeriodos}º período` : `Antes do ${n}º período` };
  });
  const total = faixa === "celular";
  const inserir = () =>
    iniciar(async () => {
      setErro(null);
      const r = await comToast(() => inserirPeriodoAction(matriz.id, p), "matriz.periodo-inserido");
      if (r && r.erro) setErro(r.erro);
      else aoFechar();
    });
  return (
    <CamadaFormulario
      aberta={aberta}
      aoFechar={() => !pendente && aoFechar()}
      titulo="Inserir período"
      largura="confirmacao"
      botoes={
        <>
          <Botao variante="secundario" larguraTotal={total} onClick={aoFechar} desabilitado={pendente}>
            Cancelar
          </Botao>
          <Botao larguraTotal={total} carregando={pendente} onClick={inserir}>
            Inserir período
          </Botao>
        </>
      }
    >
      <CampoSelecao rotulo="Posição do novo período" opcoes={opcoes} valor={posicao} aoMudar={setPosicao} placeholder={null} ajuda={ajuda} />
      {erro ? <Aviso tom="perigo" titulo={erro} /> : null}
    </CamadaFormulario>
  );
}
