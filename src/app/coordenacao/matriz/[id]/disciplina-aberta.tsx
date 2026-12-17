"use client";

import type { StatusMatriz, TipoDisciplina, TipoPreRequisito } from "@prisma/client";
import { useEffect, useId, useMemo, useState, useTransition, type FormEvent } from "react";

import { Etiqueta, Icone, Marcador, Selo } from "@/components/ds/base";
import { BarraAcao, Botao } from "@/components/ds/botao";
import {
  depoisDoHistorico,
  DialogoConsequencia,
  DialogoDescartar,
  Folha,
  PainelLateral,
  useFaixa,
} from "@/components/ds/camadas";
import { CampoArea, CampoSelecao, CampoTexto, Segmentado, SeletorCor } from "@/components/ds/campos";
import { GrafoFoco, type ItemRelacao } from "@/components/ds/curso";
import { TituloSecao } from "@/components/ds/navegacao";
import { Aviso } from "@/components/ds/retorno";
import { FolhaEscolherDisciplina, SeletorDisciplina, type ItemSeletorDisciplina } from "@/components/ds/seletor-disciplina";
import { useToast } from "@/components/ds/toast";
import { horas, type CorDs, type Relacao } from "@/components/ds/util";
import { SecaoCarga } from "@/components/matriz/carga-disciplina";
import { comPontos } from "@/lib/contagem";
import { nomeDaCor } from "@/lib/cor-disciplina";
import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";
import { MENSAGENS } from "@/lib/mensagens";
import { useRecarregar } from "@/lib/use-recarregar";
import { erroDaDivisao } from "@/modules/disciplinas/carga";
import {
  diferencaPreRequisitos,
  regrasDaDisciplina,
  SEM_EDICAO,
  temDiferenca,
  type CampoDisciplina,
  type PreRequisitoDaFolha,
} from "@/modules/disciplinas/regras";
import { disciplinaSchema } from "@/modules/disciplinas/schemas";
import type { DisciplinaCoordenacao } from "@/modules/matrizes/consultas";
import { efeitoDaExclusaoDisciplina, type AvaliacaoExclusao } from "@/modules/matrizes/exclusao";
import { agruparPorPeriodo, relacoesDaDisciplina, rotuloPeriodo, type RelacaoMatriz } from "@/modules/matrizes/visao";

import {
  avaliarExclusaoDisciplinaAction,
  ementaDaDisciplinaAction,
  excluirDisciplinaAction,
  salvarDisciplinaAction,
  type CampoDisciplinaFolha,
  type DadosDisciplinaFolha,
} from "./actions";

export type AlvoDisciplina =
  | { tipo: "ver"; d: DisciplinaCoordenacao }
  | { tipo: "nova"; periodo: number; optativa: boolean };

export interface MatrizDaFolha {
  id: string;
  status: StatusMatriz;
  qtdePeriodos: number;
}

const RELACAO_DO_TIPO: Record<RelacaoMatriz["tipo"], Relacao> = {
  OBRIGATORIO: "obrigatorio",
  RECOMENDADO: "recomendado",
  CO_REQUISITO: "corequisito",
};

const TIPOS_PRE: Array<{ valor: TipoPreRequisito; rotulo: string }> = [
  { valor: "OBRIGATORIO", rotulo: "Obrigatório" },
  { valor: "RECOMENDADO", rotulo: "Recomendado" },
  { valor: "CO_REQUISITO", rotulo: "Co-requisito" },
];

const AJUDA_PRE =
  "Só disciplinas desta matriz. Obrigatório exige aprovação; recomendado não bloqueia; co-requisito pode ser cursado no mesmo período.";

const FORM = "form-disciplina";

const IDS: Record<CampoDisciplinaFolha, string> = {
  codigo: "disc-codigo",
  nome: "disc-nome",
  cargaHoraria: "disc-carga",
  periodoRecomendado: "disc-periodo",
  chTeorica: "disc-carga-teorica",
  chPratica: "disc-carga-pratica",
  tipo: "disc-tipo",
  cor: "disc-cor",
  ementa: "disc-ementa",
  preRequisitos: "disc-pre",
};

/** Ementa lida quando a folha abre. Se a leitura falhou, salvar não pode tratar isso como ementa vazia. */
type EstadoEmenta = { id: string; texto: string | null; falhou?: boolean };

export function tituloDaDisciplina(d: DisciplinaCoordenacao) {
  return { titulo: d.nome, sobre: comPontos([d.codigo, horas(d.cargaHoraria), rotuloPeriodo(d)]) };
}

export function DisciplinaAberta({
  matriz,
  disciplinas,
  relacoes,
  alvo,
  aoFechar,
  aoVoltar,
  aoAbrir,
  hrefDe,
  aoMudarSujo,
  leitura,
}: {
  matriz: MatrizDaFolha;
  disciplinas: DisciplinaCoordenacao[];
  relacoes: RelacaoMatriz[];
  alvo: AlvoDisciplina | null;
  aoFechar: (depois?: () => void) => void;
  aoVoltar?: () => void;
  aoAbrir: (id: string) => void;
  hrefDe: (id: string) => string;
  aoMudarSujo: (sujo: boolean) => void;
  leitura?: { ementa: (disciplinaId: string) => Promise<string | null> };
}) {
  const faixa = useFaixa();
  const toast = useToast();
  const recarregar = useRecarregar();
  const regras = leitura ? SEM_EDICAO : regrasDaDisciplina(matriz.status);
  const d = alvo?.tipo === "ver" ? alvo.d : null;
  const chave = alvo ? (alvo.tipo === "ver" ? alvo.d.id : `nova-${alvo.periodo}-${alvo.optativa ? "opt" : "obr"}`) : null;
  const modoInicial = alvo?.tipo === "nova" ? "editar" : "ver";

  const [estado, setEstado] = useState<{ chave: string | null; modo: "ver" | "editar" }>({ chave, modo: modoInicial });
  if (estado.chave !== chave) setEstado({ chave, modo: modoInicial });
  const modo = estado.chave === chave ? estado.modo : modoInicial;
  const setModo = (m: "ver" | "editar") => setEstado({ chave, modo: m });

  const [sujo, setSujo] = useState(false);
  const [pendente, setPendente] = useState(false);
  const [descartar, setDescartar] = useState<null | "fechar" | "ver">(null);
  useEffect(() => aoMudarSujo(modo === "editar" && sujo), [modo, sujo, aoMudarSujo]);

  const [ementa, setEmenta] = useState<EstadoEmenta | null>(null);
  const idDisciplina = d?.id ?? null;
  const carregarEmenta = leitura?.ementa ?? ementaDaDisciplinaAction;
  useEffect(() => {
    if (!idDisciplina) return;
    let vivo = true;
    carregarEmenta(idDisciplina).then(
      (texto) => vivo && setEmenta({ id: idDisciplina, texto }),
      () => vivo && setEmenta({ id: idDisciplina, texto: null, falhou: true }),
    );
    return () => {
      vivo = false;
    };
  }, [idDisciplina, carregarEmenta]);
  const ementaAtual = d ? (ementa?.id === d.id ? ementa : null) : { id: "nova", texto: null };

  const fecharAgora = () => aoFechar();
  const pedirFechar = () => (modo === "editar" && sujo ? setDescartar("fechar") : fecharAgora());
  const cancelar = () => {
    const destino = alvo?.tipo === "nova" ? "fechar" : "ver";
    if (sujo) setDescartar(destino);
    else if (destino === "fechar") fecharAgora();
    else setModo("ver");
  };
  const descartarAgora = () => {
    const destino = descartar;
    setDescartar(null);
    depoisDoHistorico(() => (destino === "fechar" ? fecharAgora() : setModo("ver")));
  };

  const aoSalvo = (criada: boolean, textoEmenta: string | undefined) => {
    if (d && textoEmenta !== undefined) setEmenta({ id: d.id, texto: textoEmenta.trim() || null });
    toast.mostrar({ texto: MENSAGENS[criada ? "disciplina.criada" : "disciplina.atualizada"] });
    if (criada) {
      aoFechar(recarregar);
    } else {
      setModo("ver");
      recarregar();
    }
  };
  const aoExcluida = () => {
    toast.mostrar({ texto: MENSAGENS["disciplina.excluida"] });
    depoisDoHistorico(() => aoFechar(recarregar));
  };

  const titulo = !alvo ? "" : d ? (modo === "ver" ? d.nome : `Editar ${d.codigo}`) : "Nova disciplina";
  const sobre = !alvo
    ? undefined
    : d
      ? modo === "ver"
        ? tituloDaDisciplina(d).sobre
        : d.nome
      : alvo.tipo === "nova"
        ? alvo.optativa
          ? "Optativa"
          : `${alvo.periodo}º período`
        : undefined;

  const corpo = !alvo ? null : modo === "ver" && d ? (
    <VerDisciplina
      d={d}
      todas={disciplinas}
      relacoes={relacoes}
      ementa={ementaAtual}
      podeEditar={regras.editar}
      aoEditar={() => setModo("editar")}
      aoAbrir={aoAbrir}
      hrefDe={hrefDe}
    />
  ) : (
    <EditarDisciplina
      key={chave}
      matriz={matriz}
      alvo={alvo}
      todas={disciplinas}
      relacoes={relacoes}
      ementa={ementaAtual}
      aoMudarSujo={setSujo}
      aoMudarPendente={setPendente}
      aoSalvo={aoSalvo}
      aoExcluida={aoExcluida}
    />
  );

  const botoes = (
    <BarraAcao>
      <Botao variante="secundario" onClick={cancelar} desabilitado={pendente}>
        Cancelar
      </Botao>
      <Botao tipo="submit" form={FORM} carregando={pendente}>
        Salvar
      </Botao>
    </BarraAcao>
  );
  const painel = faixa === "largo";

  return (
    <>
      {alvo && painel ? (
        <PainelLateral
          titulo={titulo}
          sobre={modo === "editar" ? undefined : sobre}
          aoFechar={pedirFechar}
          rodape={modo === "editar" ? botoes : undefined}
          chave={`${chave}-${modo}`}
        >
          {corpo}
        </PainelLateral>
      ) : null}
      <Folha
        aberta={Boolean(alvo) && faixa !== null && !painel}
        aoFechar={fecharAgora}
        aoVoltar={modo === "ver" ? aoVoltar : undefined}
        titulo={titulo}
        subtitulo={modo === "editar" ? undefined : sobre}
        altura={modo === "editar" ? "cheia" : "meia"}
        alca={modo === "editar" ? false : undefined}
        rodape={modo === "editar" ? botoes : undefined}
        sujo={modo === "editar" && sujo}
        historico={false}
      >
        {painel ? null : corpo}
      </Folha>
      <DialogoDescartar aberta={descartar !== null} aoContinuar={() => setDescartar(null)} aoDescartar={descartarAgora} />
    </>
  );
}

function VerDisciplina({
  d,
  todas,
  relacoes,
  ementa,
  podeEditar,
  aoEditar,
  aoAbrir,
  hrefDe,
}: {
  d: DisciplinaCoordenacao;
  todas: DisciplinaCoordenacao[];
  relacoes: RelacaoMatriz[];
  ementa: EstadoEmenta | null;
  podeEditar: boolean;
  aoEditar: () => void;
  aoAbrir: (id: string) => void;
  hrefDe: (id: string) => string;
}) {
  const vizinhos = relacoesDaDisciplina(d.id, todas, relacoes);
  const item = (x: DisciplinaCoordenacao, tipo?: RelacaoMatriz["tipo"]): ItemRelacao => ({
    chave: x.id,
    codigo: x.codigo,
    nome: x.nome,
    cor: x.cor,
    relacao: tipo ? RELACAO_DO_TIPO[tipo] : undefined,
    meta: rotuloPeriodo(x),
    href: hrefDe(x.id),
    aoClicar: () => aoAbrir(x.id),
  });
  return (
    <>
      <div className="mz-pilha" style={{ gap: 12 }}>
        <div className="mz-disc-etiquetas">
          <Etiqueta>{d.optativa ? "Optativa" : "Obrigatória"}</Etiqueta>
          <span className="mz-fila">
            <Marcador cor={d.cor} inativa={!d.ativa} />
            <span className="mz-texto-secundario">{nomeDaCor(d.corEscolhida)}</span>
          </span>
          {d.ativa ? null : <Selo status="inativa" />}
        </div>
        {podeEditar ? (
          <Botao variante="secundario" icone="pencil" tamanho="compacto" onClick={aoEditar}>
            Editar
          </Botao>
        ) : null}
      </div>
      <GrafoFoco
        antes={vizinhos.antes.map((x) => item(x.disciplina, x.tipo))}
        foco={{ ...item(d), href: undefined, aoClicar: undefined }}
        depois={vizinhos.depois.map((x) => item(x.disciplina, x.tipo))}
        semFoco
      />
      <SecaoCarga d={d} semDivisao="Teórica e prática não informadas." />
      <section className="mz-secao">
        <TituloSecao titulo="Ementa" nivel={3} />
        {ementa === null ? (
          <p className="mz-texto-secundario">Carregando a ementa.</p>
        ) : ementa.falhou ? (
          <p className="mz-texto-secundario">Não foi possível carregar a ementa.</p>
        ) : ementa.texto ? (
          <p className="mz-texto-ementa">{ementa.texto}</p>
        ) : (
          <p className="mz-texto-secundario">Não cadastrada.</p>
        )}
      </section>
    </>
  );
}

interface Valores {
  codigo: string;
  nome: string;
  cargaHoraria: string;
  chTeorica: string;
  chPratica: string;
  periodo: string;
  tipo: TipoDisciplina;
  cor: CorDs | "";
}

const textoDaParte = (v: number | null) => (v === null ? "" : String(v));
const inteiro = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : null);

function focarPrimeiro(erros: ErrosCampos<CampoDisciplinaFolha>) {
  const campo = (Object.keys(IDS) as CampoDisciplinaFolha[]).find((c) => erros[c]);
  if (campo) document.getElementById(IDS[campo])?.focus();
}

function SelecaoTipoPre({ codigo, valor, aoMudar }: { codigo: string; valor: TipoPreRequisito; aoMudar: (t: TipoPreRequisito) => void }) {
  const id = useId();
  return (
    <>
      <label htmlFor={id} className="mz-vh">
        Tipo do pré-requisito {codigo}
      </label>
      <span className="mz-campo-caixa mz-campo-caixa--compacta">
        <select id={id} className="mz-campo-controle mz-campo-select" value={valor} onChange={(e) => aoMudar(e.target.value as TipoPreRequisito)}>
          {TIPOS_PRE.map((t) => (
            <option key={t.valor} value={t.valor}>
              {t.rotulo}
            </option>
          ))}
        </select>
        <span className="mz-campo-chevron">
          <Icone nome="chevron-down" tamanho={18} />
        </span>
      </span>
    </>
  );
}

function EditarDisciplina({
  matriz,
  alvo,
  todas,
  relacoes,
  ementa,
  aoMudarSujo,
  aoMudarPendente,
  aoSalvo,
  aoExcluida,
}: {
  matriz: MatrizDaFolha;
  alvo: AlvoDisciplina;
  todas: DisciplinaCoordenacao[];
  relacoes: RelacaoMatriz[];
  ementa: EstadoEmenta | null;
  aoMudarSujo: (sujo: boolean) => void;
  aoMudarPendente: (pendente: boolean) => void;
  aoSalvo: (criada: boolean, ementa: string | undefined) => void;
  aoExcluida: () => void;
}) {
  const toast = useToast();
  const regras = regrasDaDisciplina(matriz.status);
  const d = alvo.tipo === "ver" ? alvo.d : null;
  const travado = (c: CampoDisciplina) => (d === null || regras.editaveis.includes(c) ? undefined : (regras.motivoBloqueio ?? undefined));
  const porId = useMemo(() => new Map(todas.map((x) => [x.id, x])), [todas]);
  const ordem = useMemo(() => new Map(todas.map((x, i) => [x.id, i])), [todas]);

  const [inicial] = useState<Valores>(() =>
    d
      ? {
          codigo: d.codigo,
          nome: d.nome,
          cargaHoraria: String(d.cargaHoraria),
          chTeorica: textoDaParte(d.chTeorica),
          chPratica: textoDaParte(d.chPratica),
          periodo: String(d.periodo),
          tipo: d.tipo,
          cor: d.corEscolhida ? (d.corEscolhida.toLowerCase() as CorDs) : "",
        }
      : {
          codigo: "",
          nome: "",
          cargaHoraria: "",
          chTeorica: "",
          chPratica: "",
          periodo: String(alvo.tipo === "nova" ? alvo.periodo : 1),
          tipo: alvo.tipo === "nova" && alvo.optativa ? "OPTATIVA" : "OBRIGATORIA",
          cor: "",
        },
  );
  const [valores, setValores] = useState(inicial);
  const mudar =
    <K extends keyof Valores>(k: K) =>
    (v: Valores[K]) =>
      setValores((x) => ({ ...x, [k]: v }));
  const somaLivre = travado("cargaHoraria") === undefined;
  const mudarParte = (k: "chTeorica" | "chPratica") => (v: string) =>
    setValores((x) => {
      const novo = { ...x, [k]: v };
      const t = inteiro(novo.chTeorica);
      const p = inteiro(novo.chPratica);
      return somaLivre && t !== null && p !== null && t + p > 0 ? { ...novo, cargaHoraria: String(t + p) } : novo;
    });

  const [inicialPre] = useState<PreRequisitoDaFolha[]>(() =>
    d
      ? relacoes
          .filter((r) => r.destinoId === d.id)
          .map((r) => ({ origemId: r.origemId, tipo: r.tipo }))
          .sort((a, b) => (ordem.get(a.origemId) ?? 0) - (ordem.get(b.origemId) ?? 0))
      : [],
  );
  const [pre, setPre] = useState(inicialPre);

  const ementaInicial = ementa && !ementa.falhou ? (ementa.texto ?? "") : null;
  const [ementaTexto, setEmentaTexto] = useState<string | null>(ementaInicial);
  useEffect(() => {
    if (ementaInicial !== null) setEmentaTexto((t) => (t === null ? ementaInicial : t));
  }, [ementaInicial]);

  const sujo =
    (Object.keys(inicial) as Array<keyof Valores>).some((k) => valores[k] !== inicial[k]) ||
    temDiferenca(diferencaPreRequisitos(inicialPre, pre)) ||
    (ementaTexto !== null && ementaInicial !== null && ementaTexto !== ementaInicial);
  useEffect(() => aoMudarSujo(sujo), [sujo, aoMudarSujo]);
  useEffect(() => () => aoMudarSujo(false), [aoMudarSujo]);

  const [erros, setErros] = useState<ErrosCampos<CampoDisciplinaFolha>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  useEffect(() => aoMudarPendente(pendente), [pendente, aoMudarPendente]);
  useEffect(() => () => aoMudarPendente(false), [aoMudarPendente]);

  const editaPre = travado("preRequisitos") === undefined;
  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const dados: DadosDisciplinaFolha = {
      codigo: valores.codigo,
      nome: valores.nome,
      cargaHoraria: valores.cargaHoraria,
      chTeorica: valores.chTeorica,
      chPratica: valores.chPratica,
      periodoRecomendado: valores.periodo,
      tipo: valores.tipo,
      cor: valores.cor ? valores.cor.toUpperCase() : "",
      ementa: ementaTexto ?? undefined,
      preRequisitos: editaPre ? pre.map((p) => ({ origemId: p.origemId, tipo: p.tipo })) : undefined,
    };
    const local = disciplinaSchema.safeParse(dados);
    if (!local.success) {
      const locais = errosPorCampo<CampoDisciplinaFolha>(local.error);
      setErros(locais);
      focarPrimeiro(locais);
      return;
    }
    const mudouCarga = d === null || (["cargaHoraria", "chTeorica", "chPratica"] as const).some((k) => valores[k] !== inicial[k]);
    const divisao = mudouCarga
      ? erroDaDivisao({
          cargaHoraria: local.data.cargaHoraria,
          chTeorica: local.data.chTeorica ?? null,
          chPratica: local.data.chPratica ?? null,
        })
      : null;
    if (divisao) {
      const locais = { [divisao.campo]: divisao.mensagem };
      setErros(locais);
      focarPrimeiro(locais);
      return;
    }
    iniciar(async () => {
      setErro(null);
      const r = await salvarDisciplinaAction(matriz.id, d?.id ?? null, dados);
      if (r.id) {
        aoSalvo(d === null, ementaTexto ?? undefined);
        return;
      }
      setErros(r.erros ?? {});
      setErro(r.erro ?? null);
      if (r.erros) focarPrimeiro(r.erros);
    });
  };

  const [escolher, setEscolher] = useState(false);
  const remover = (origemId: string) => {
    const i = pre.findIndex((p) => p.origemId === origemId);
    const removido = pre[i];
    if (!removido) return;
    setPre((l) => l.filter((p) => p.origemId !== origemId));
    toast.mostrar({
      texto: `Pré-requisito ${porId.get(origemId)?.codigo ?? ""} removido.`,
      acao: {
        rotulo: "Desfazer",
        aoClicar: () => setPre((l) => (l.some((p) => p.origemId === origemId) ? l : [...l.slice(0, i), removido, ...l.slice(i)])),
      },
    });
  };
  const itensPre: ItemSeletorDisciplina[] = pre.map((p) => {
    const x = porId.get(p.origemId);
    const codigo = x?.codigo ?? "";
    return {
      chave: p.origemId,
      codigo,
      nome: x?.nome ?? "",
      cor: x?.cor,
      inativa: x ? !x.ativa : false,
      tipo: editaPre ? (
        <SelecaoTipoPre
          codigo={codigo}
          valor={p.tipo}
          aoMudar={(t) => setPre((l) => l.map((y) => (y.origemId === p.origemId ? { ...y, tipo: t } : y)))}
        />
      ) : (
        TIPOS_PRE.find((t) => t.valor === p.tipo)?.rotulo
      ),
    };
  });
  const gruposEscolha = useMemo(() => {
    const escolhidas = new Set(pre.map((p) => p.origemId));
    const disponiveis = todas.filter((x) => x.id !== d?.id && !escolhidas.has(x.id));
    return agruparPorPeriodo(disponiveis).map((g) => ({
      chave: g.chave,
      titulo: g.rotulo,
      opcoes: g.disciplinas.map((x) => ({
        chave: x.id,
        codigo: x.codigo,
        nome: x.nome,
        horas: x.cargaHoraria,
        cor: x.cor,
        inativa: !x.ativa,
      })),
    }));
  }, [todas, pre, d]);

  const atualFora = Number(inicial.periodo) > matriz.qtdePeriodos ? Number(inicial.periodo) : null;
  const opcoesPeriodo = [...Array.from({ length: matriz.qtdePeriodos }, (_, i) => i + 1), ...(atualFora ? [atualFora] : [])].map((n) => ({
    valor: String(n),
    rotulo: `${n}º período`,
  }));
  const motivoTipo = travado("tipo");

  return (
    <>
      <form id={FORM} className="mz-formulario" onSubmit={enviar} noValidate>
        {erro ? <Aviso tom="perigo" titulo={erro} /> : null}
        <CampoTexto
          id={IDS.codigo}
          rotulo="Código"
          valor={valores.codigo}
          aoMudar={mudar("codigo")}
          erro={erros.codigo}
          bloqueado={travado("codigo")}
          maxLength={50}
          autoComplete="off"
          required
        />
        <CampoTexto
          id={IDS.nome}
          rotulo="Nome"
          valor={valores.nome}
          aoMudar={mudar("nome")}
          erro={erros.nome}
          bloqueado={travado("nome")}
          maxLength={255}
          autoComplete="off"
          required
        />
        <div className="mz-campos-par">
          <CampoTexto
            id={IDS.cargaHoraria}
            rotulo="Carga horária"
            tipo="numero"
            inputMode="numeric"
            sufixo="h"
            valor={valores.cargaHoraria}
            aoMudar={mudar("cargaHoraria")}
            erro={erros.cargaHoraria}
            bloqueado={travado("cargaHoraria")}
            required
          />
          <CampoSelecao
            id={IDS.periodoRecomendado}
            rotulo="Período"
            opcoes={opcoesPeriodo}
            valor={valores.periodo}
            aoMudar={mudar("periodo")}
            placeholder={null}
            erro={erros.periodoRecomendado}
            bloqueado={travado("periodo")}
          />
        </div>
        <div className="mz-campos-par">
          <CampoTexto
            id={IDS.chTeorica}
            rotulo="Teórica"
            opcional
            tipo="numero"
            inputMode="numeric"
            sufixo="h"
            valor={valores.chTeorica}
            aoMudar={mudarParte("chTeorica")}
            erro={erros.chTeorica}
            bloqueado={travado("divisaoCarga")}
          />
          <CampoTexto
            id={IDS.chPratica}
            rotulo="Prática"
            opcional
            tipo="numero"
            inputMode="numeric"
            sufixo="h"
            valor={valores.chPratica}
            aoMudar={mudarParte("chPratica")}
            erro={erros.chPratica}
            bloqueado={travado("divisaoCarga")}
          />
        </div>
        <div className="mz-pilha" style={{ gap: 4 }}>
          <Segmentado
            rotulo="Tipo"
            name={IDS.tipo}
            opcoes={[
              { valor: "OBRIGATORIA", rotulo: "Obrigatória", desabilitada: Boolean(motivoTipo) },
              { valor: "OPTATIVA", rotulo: "Optativa", desabilitada: Boolean(motivoTipo) },
            ]}
            valor={valores.tipo}
            aoMudar={(v) => mudar("tipo")(v as TipoDisciplina)}
          />
          {motivoTipo ? (
            <span className="mz-campo-ajuda">
              <Icone nome="lock" tamanho={14} />
              {motivoTipo}
            </span>
          ) : null}
        </div>
        <SeletorCor name={IDS.cor} valor={valores.cor} aoMudar={mudar("cor")} />
        <CampoArea
          id={IDS.ementa}
          rotulo="Ementa"
          opcional
          linhas={4}
          placeholder="Objetivos, conteúdo e bibliografia"
          valor={ementaTexto ?? ""}
          aoMudar={setEmentaTexto}
          disabled={ementaTexto === null}
          ajuda={
            ementaTexto === null
              ? ementa?.falhou
                ? "Não foi possível carregar a ementa. Ela fica como está."
                : "Carregando a ementa."
              : undefined
          }
          erro={erros.ementa}
          bloqueado={travado("ementa")}
          maxLength={20000}
        />
        <div id={IDS.preRequisitos} tabIndex={-1}>
          <SeletorDisciplina
            rotulo={pre.length ? `Pré-requisitos (${pre.length})` : "Pré-requisitos"}
            itens={itensPre}
            acao="Adicionar pré-requisito"
            vazio={editaPre ? undefined : "Nenhum pré-requisito."}
            ajuda={AJUDA_PRE}
            erro={erros.preRequisitos}
            bloqueado={travado("preRequisitos")}
            aoAdicionar={() => setEscolher(true)}
            aoRemover={remover}
          />
        </div>
      </form>
      {d && regras.excluir ? <SecaoExcluir matrizId={matriz.id} d={d} relacoes={relacoes} aoExcluida={aoExcluida} /> : null}
      <FolhaEscolherDisciplina
        aberta={escolher}
        aoFechar={() => setEscolher(false)}
        titulo="Adicionar pré-requisito"
        grupos={gruposEscolha}
        aoEscolher={(id) => {
          setPre((l) => [...l, { origemId: id, tipo: "OBRIGATORIO" }]);
          setEscolher(false);
        }}
        vazio="As outras disciplinas da matriz já são pré-requisito desta."
      />
    </>
  );
}

/** Fica fora do formulário da folha para que o diálogo de exclusão não envie esse formulário. */
function SecaoExcluir({
  matrizId,
  d,
  relacoes,
  aoExcluida,
}: {
  matrizId: string;
  d: DisciplinaCoordenacao;
  relacoes: RelacaoMatriz[];
  aoExcluida: () => void;
}) {
  const [avaliacao, setAvaliacao] = useState<AvaliacaoExclusao | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    let vivo = true;
    avaliarExclusaoDisciplinaAction(d.id).then(
      (a) => vivo && setAvaliacao(a),
      () => vivo && setFalhou(true),
    );
    return () => {
      vivo = false;
    };
  }, [d.id]);
  const ligacoes = relacoes.filter((r) => r.origemId === d.id || r.destinoId === d.id).length;

  return (
    <section className="mz-secao mz-secao--divisoria">
      <TituloSecao titulo="Excluir disciplina" nivel={3} />
      {falhou ? (
        <p className="mz-texto-secundario">Não foi possível conferir se a disciplina pode ser excluída.</p>
      ) : avaliacao === null ? (
        <p className="mz-texto-secundario">Conferindo turmas e históricos da disciplina.</p>
      ) : avaliacao.permitido ? (
        <>
          <p className="mz-texto-secundario">{efeitoDaExclusaoDisciplina(ligacoes)}</p>
          <Botao variante="perigo-secundario" icone="trash-can" tamanho="compacto" onClick={() => setAberto(true)}>
            Excluir {d.codigo}
          </Botao>
        </>
      ) : (
        <Aviso tom="atencao" titulo="Não é possível excluir" texto={avaliacao.recusa} />
      )}
      <DialogoConsequencia
        aberta={aberto && avaliacao?.permitido === true}
        aoFechar={() => setAberto(false)}
        titulo={`Excluir a disciplina “${d.codigo} ${d.nome}”?`}
        tom="perigo"
        irreversivel
        consequencias={avaliacao?.permitido ? avaliacao.consequencias : undefined}
        digitar={d.codigo}
        confirmar="Excluir disciplina"
        aoConfirmar={async () => {
          const r = await excluirDisciplinaAction(matrizId, d.id);
          if (r.ok) aoExcluida();
          return r;
        }}
      />
    </section>
  );
}
