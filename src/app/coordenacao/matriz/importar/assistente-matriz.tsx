"use client";

import { useRef, useState, type FormEvent } from "react";

import { AvisoSaida } from "@/components/ds/aviso-saida";
import { Selo } from "@/components/ds/base";
import { BarraAcao, Botao, BotaoLink } from "@/components/ds/botao";
import { CamadaFormulario, DialogoDescartar, useDesktop, useFaixa } from "@/components/ds/camadas";
import { CaixaMarcacao, CampoSelecao, CampoTexto } from "@/components/ds/campos";
import {
  CabecalhoTarefa,
  CartaoRevisao,
  EnvioArquivo,
  PassosImportacao,
  type SituacaoRevisaoDs,
} from "@/components/ds/importacao";
import { CabecalhoGrupo, CelulaCodigo, CelulaForte, Chip, LinhaChips, Lista, Tabela } from "@/components/ds/listas";
import { MenuAcoes } from "@/components/ds/menu";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Aviso, Vazio } from "@/components/ds/retorno";
import { useToast } from "@/components/ds/toast";
import { horas, SITUACAO_IMPORTACAO } from "@/components/ds/util";
import { CelulaCarga } from "@/components/matriz/carga-disciplina";
import { comPontos, plural } from "@/lib/contagem";
import { erroDaDivisao } from "@/modules/disciplinas/carga";
import { disciplinaSchema } from "@/modules/disciplinas/schemas";
import {
  agruparRevisao,
  contarFiltros,
  entraNaImportacao,
  marcarExistentes,
  modoDaImportacao,
  nomeSugerido,
  PERIODO_MAX,
  periodosDaImportacao,
  resumoDaLeitura,
  rotuloAplicar,
  situacaoDaLinha,
  type FiltroRevisao,
  type GrupoRevisao,
  type LinhaRevisaoGrade,
  type ModoImportacao,
  type SituacaoRevisao,
} from "@/modules/grade-importacao/revisao";
import type {
  CabecalhoCurriculoGrade,
  CursoCandidato,
  DestinoGrade,
  ResultadoPreviaGrade,
} from "@/modules/grade-importacao/service";
import { sugestaoNovaVersao } from "@/modules/matrizes/lista";
import { matrizSchema } from "@/modules/matrizes/schemas";

import {
  atualizarEquivalenciasAction,
  checarDestinoAction,
  importarMatrizAction,
  previaEquivalenciasAction,
  previaGradeAction,
  type CampoImportacao,
} from "./actions";

const PASSOS = ["Arquivo", "Revisão", "Resultado"];
const LIMITE_PDF = 4 * 1024 * 1024;
const TITULO = "Importar matriz";

export interface AlvoImportacao {
  id: string;
  nome: string;
  cursoId: string;
  cursoNome: string;
  cursoCodigo: string | null;
  anoInicio: number;
}

const SITUACAO: Record<SituacaoRevisao, SituacaoRevisaoDs> = {
  nova: SITUACAO_IMPORTACAO.nova,
  aviso: { rotulo: "Com aviso", icone: "triangle-exclamation", tom: "atencao" },
  "ja-existe": { rotulo: "Já na matriz", icone: "circle-check", tom: "neutro" },
  fora: { rotulo: "Não importar", icone: "ban", tom: "neutro" },
};

const ID_CAMPO: Record<CampoImportacao, string> = {
  cursoId: "importar-curso",
  nome: "importar-nome",
  anoInicio: "importar-ano",
};

type Erros = Partial<Record<CampoImportacao, string>>;

interface Checagem extends DestinoGrade {
  cursoId: string;
  ano: number | null;
}

interface Resultado {
  matrizId: string;
  nome: string;
  modo: ModoImportacao;
  adicionadas: number;
  ignoradas: number;
  preRequisitos: number;
  origem: string | null;
  equivalencias: string | null;
  avisoEquivalencias: string | null;
}

const anoValido = (n: number) => matrizSchema.shape.anoInicio.safeParse(n).success;
const divergencia = (l: LinhaRevisaoGrade) =>
  l.aviso && !l.jaExiste ? (erroDaDivisao(l)?.mensagem ?? `${horas(l.cargaHoraria)}: carga fora do comum`) : null;
const requisitos = (l: LinhaRevisaoGrade) =>
  comPontos([l.preRequisitos?.length ? `Pré-requisitos: ${l.preRequisitos.join(", ")}` : null, l.requisitoTexto]) || null;
const rotuloDoAno = (cab: CabecalhoCurriculoGrade | null, ano: number | null) =>
  cab?.versao && ano !== null && ano === cab.anoInicio ? cab.versao : ano;
const totaisDoGrupo = (g: GrupoRevisao<LinhaRevisaoGrade>) =>
  comPontos([plural(g.quantidade, "disciplina", "disciplinas"), horas(g.horas)]);

function focarPrimeiroErro(e: Erros) {
  const campo = (["cursoId", "nome", "anoInicio"] as const).find((c) => e[c]);
  if (campo) requestAnimationFrame(() => document.getElementById(ID_CAMPO[campo])?.focus());
}

function textoDoResultado(r: Resultado): { titulo: string; texto?: string } {
  const ja =
    r.ignoradas === 1
      ? "1 disciplina já estava na matriz e ficou como estava."
      : `${r.ignoradas} disciplinas já estavam na matriz e ficaram como estavam.`;
  const preRequisitos = r.preRequisitos ? ` e ${plural(r.preRequisitos, "pré-requisito", "pré-requisitos")}` : "";
  if (r.modo === "completar") {
    return {
      titulo: `${plural(r.adicionadas, "disciplina adicionada", "disciplinas adicionadas")}${preRequisitos} ao rascunho ${r.nome}.`,
      texto: r.ignoradas ? ja : undefined,
    };
  }
  if (r.modo === "copia") {
    return {
      titulo: `Cópia ${r.nome} criada em rascunho com ${plural(r.adicionadas, "disciplina nova", "disciplinas novas")}${preRequisitos} do PDF.`,
      texto: `As demais vieram de ${r.origem}, com os pré-requisitos.`,
    };
  }
  return {
    titulo: `Matriz ${r.nome} criada em rascunho com ${plural(r.adicionadas, "disciplina", "disciplinas")}${preRequisitos}.`,
  };
}

function textoDoCurriculo(p: ResultadoPreviaGrade): string {
  const c = p.cabecalho;
  const versao = c.versao ? `Currículo ${c.versao}${c.situacaoVersao ? ` (${c.situacaoVersao.toLowerCase()})` : ""}` : "Currículo";
  const partes = [
    p.carga.total ? `carga exigida de ${horas(p.carga.total)}` : null,
    plural(p.totais.preRequisitos, "pré-requisito", "pré-requisitos"),
  ].filter(Boolean);
  return `${versao}: ${partes.join(", ")}.`;
}

export function AssistenteImportacaoMatriz({ alvo, voltar }: { alvo: AlvoImportacao | null; voltar: string }) {
  const toast = useToast();
  const desktop = useDesktop();
  const [passo, setPasso] = useState(1);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [lendo, setLendo] = useState(false);
  const [erroArquivo, setErroArquivo] = useState<{ erro: string; oQueFazer?: string } | null>(null);
  const [previa, setPrevia] = useState<ResultadoPreviaGrade | null>(null);
  const [linhas, setLinhas] = useState<LinhaRevisaoGrade[]>([]);
  const [checagem, setChecagem] = useState<Checagem | null>(null);
  const [checando, setChecando] = useState(false);
  const pedido = useRef(0);
  const [cursoId, setCursoId] = useState("");
  const [ano, setAno] = useState("");
  const [nome, setNome] = useState("");
  const [nomeEditado, setNomeEditado] = useState(false);
  const [erros, setErros] = useState<Erros>({});
  const [filtro, setFiltro] = useState<FiltroRevisao>("todas");
  const [corrigindo, setCorrigindo] = useState<string | null>(null);
  const [alterada, setAlterada] = useState(false);
  const [descartar, setDescartar] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [conferindoEquivalencias, setConferindoEquivalencias] = useState(false);
  const [previaEquivalencias, setPreviaEquivalencias] = useState<{ texto: string; novas: number; mudam: boolean } | null>(null);
  const [gravandoEquivalencias, setGravandoEquivalencias] = useState(false);

  const candidatos = previa?.cursosCandidatos ?? [];
  const existente = checagem?.gradeExistente ?? null;
  const modo = modoDaImportacao(existente);
  const incluidas = linhas.filter(entraNaImportacao);
  const leitura = resumoDaLeitura(linhas);
  const contagem = contarFiltros(linhas);
  const grupos = agruparRevisao(linhas, filtro);
  const qtdePeriodos = existente ? existente.qtdePeriodos : periodosDaImportacao(incluidas.map((l) => ({ periodoRecomendado: l.periodo })));
  const curso = candidatos.find((c) => c.id === cursoId);
  const codigoPdf = previa?.cabecalho.cursoCodigo ?? null;
  const outroCurso = Boolean(codigoPdf && curso?.codigo && codigoPdf.toUpperCase() !== curso.codigo.toUpperCase());
  const linhaCorrigida = linhas.find((l) => l.chave === corrigindo) ?? null;

  const aplicarChecagem = (
    c: Checagem,
    lista: CursoCandidato[] = candidatos,
    editado = nomeEditado,
    cab: CabecalhoCurriculoGrade | null = previa?.cabecalho ?? null,
  ) => {
    setChecagem(c);
    setLinhas((ls) => marcarExistentes(ls, c.codigosExistentes));
    setErros({});
    const ge = c.gradeExistente;
    const m = modoDaImportacao(ge);
    if (m === "copia" && ge) {
      const s = sugestaoNovaVersao(ge, c.anosOcupados, ge.anoInicio + 1);
      setAno(String(s.ano));
      setNome(s.nome);
      setNomeEditado(false);
    } else if (m === "criar") {
      setAno(c.ano === null ? "" : String(c.ano));
      if (!editado) setNome(nomeSugerido(lista.find((x) => x.id === c.cursoId)?.sigla, rotuloDoAno(cab, c.ano), c.nomesDoCurso));
    }
  };

  const checar = async (curso: string, anoNum: number | null) => {
    const meu = ++pedido.current;
    if (!curso || anoNum === null) {
      aplicarChecagem({ cursoId: curso, ano: anoNum, gradeExistente: null, codigosExistentes: [], anosOcupados: [], nomesDoCurso: [] });
      return;
    }
    setChecando(true);
    try {
      const r = await checarDestinoAction(curso, anoNum);
      if (meu !== pedido.current) return;
      if (!r.ok) {
        toast.mostrar({ texto: r.erro, erro: true });
        return;
      }
      aplicarChecagem({ ...r.destino, cursoId: curso, ano: anoNum });
    } catch {
      if (meu === pedido.current)
        toast.mostrar({ texto: "Não deu para conferir o destino. Confira a conexão e tente de novo.", erro: true });
    } finally {
      if (meu === pedido.current) setChecando(false);
    }
  };

  const continuar = async () => {
    if (!arquivo) return;
    setErroArquivo(null);
    if (arquivo.size > LIMITE_PDF) {
      setErroArquivo({
        erro: "O arquivo tem mais de 4 MB.",
        oQueFazer: "Envie o PDF original do relatório, sem digitalizar.",
      });
      return;
    }
    const dados = new FormData();
    dados.set("arquivo", arquivo);
    if (alvo) {
      dados.set("cursoId", alvo.cursoId);
      dados.set("ano", String(alvo.anoInicio));
    }
    setLendo(true);
    try {
      const r = await previaGradeAction(dados);
      if (!r.ok) {
        setErroArquivo({ erro: r.erro, oQueFazer: r.oQueFazer });
        return;
      }
      const p = r.previa;
      setPrevia(p);
      setLinhas(
        p.itens.map((i, n) => ({
          chave: `${n}-${i.codigo}`,
          codigo: i.codigo,
          nome: i.nome,
          cargaHoraria: i.cargaHoraria,
          chTeorica: i.chTeorica,
          chPratica: i.chPratica,
          periodo: i.periodoRecomendado,
          preRequisitos: i.preRequisitos,
          requisitoTexto: i.requisitoTexto,
          aviso: i.chSuspeita,
          jaExiste: i.jaExiste,
          incluir: true,
        })),
      );
      const curso = p.cursoResolvido?.id ?? "";
      setCursoId(curso);
      setNomeEditado(false);
      setAlterada(false);
      setFiltro("todas");
      pedido.current += 1;
      setChecando(false);
      aplicarChecagem(
        {
          cursoId: curso,
          ano: p.anoInicio,
          gradeExistente: p.gradeExistente,
          codigosExistentes: p.itens.filter((i) => i.jaExiste).map((i) => i.codigo.toUpperCase()),
          anosOcupados: p.anosOcupados,
          nomesDoCurso: p.nomesDoCurso,
        },
        p.cursosCandidatos,
        false,
        p.cabecalho,
      );
      setPasso(2);
    } catch {
      setErroArquivo({ erro: "Não deu para enviar o arquivo.", oQueFazer: "Confira a conexão e tente de novo." });
    } finally {
      setLendo(false);
    }
  };

  const trocarCurso = (id: string) => {
    setCursoId(id);
    setErros((e) => ({ ...e, cursoId: undefined }));
    const base = checagem?.ano ?? (anoValido(Number(ano)) ? Number(ano) : null);
    void checar(id, base);
  };

  const confirmarAno = () => {
    if (modo === "completar" || !ano.trim()) return;
    const v = matrizSchema.shape.anoInicio.safeParse(ano);
    if (!v.success) {
      setErros((e) => ({ ...e, anoInicio: v.error.issues[0]?.message }));
      return;
    }
    if (modo !== "criar" || (v.data === checagem?.ano && cursoId === checagem?.cursoId)) return;
    void checar(cursoId, v.data);
  };

  const mudar = (chave: string, m: Partial<LinhaRevisaoGrade>) => {
    setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...m } : l)));
    setAlterada(true);
  };

  const irParaArquivo = () => {
    setPasso(1);
    setCorrigindo(null);
    setAlterada(false);
  };
  const voltarAoArquivo = () => (alterada ? setDescartar(true) : irParaArquivo());

  const aplicar = async () => {
    if (!arquivo || !checagem) return;
    const nomeFinal = modo === "completar" && existente ? existente.nome : nome;
    const anoFinal = modo === "completar" && existente ? existente.anoInicio : ano;
    const v = matrizSchema.pick({ nome: true, anoInicio: true }).safeParse({ nome: nomeFinal, anoInicio: anoFinal });
    const e: Erros = {};
    if (!cursoId) e.cursoId = "Escolha o curso.";
    if (!v.success) for (const i of v.error.issues) e[i.path[0] as CampoImportacao] ??= i.message;
    if (e.cursoId || e.nome || e.anoInicio || !v.success) {
      setErros(e);
      focarPrimeiroErro(e);
      return;
    }
    if (!incluidas.length) return;
    const dados = new FormData();
    dados.set("arquivo", arquivo);
    dados.set(
      "dados",
      JSON.stringify({
        cursoId,
        anoInicio: v.data.anoInicio,
        nome: v.data.nome,
        origemId: modo === "copia" && existente ? existente.id : null,
        itens: incluidas.map((l) => ({
          codigo: l.codigo,
          nome: l.nome,
          cargaHoraria: l.cargaHoraria,
          chTeorica: l.chTeorica,
          chPratica: l.chPratica,
          periodoRecomendado: l.periodo,
        })),
      }),
    );
    setAplicando(true);
    try {
      const r = await importarMatrizAction(dados);
      if (!r.ok) {
        if (r.erros) {
          setErros(r.erros);
          focarPrimeiroErro(r.erros);
        } else {
          toast.mostrar({ texto: r.erro ?? "Não deu para importar. Tente de novo.", erro: true });
        }
        return;
      }
      setResultado({
        matrizId: r.matrizId,
        nome: v.data.nome,
        modo,
        adicionadas: r.adicionadas,
        ignoradas: r.ignoradas,
        preRequisitos: r.preRequisitos,
        origem: modo === "copia" && existente ? existente.nome : null,
        equivalencias: r.equivalencias,
        avisoEquivalencias: r.avisoEquivalencias,
      });
      setAlterada(false);
      setPasso(3);
    } catch {
      toast.mostrar({ texto: "Não deu para importar. Confira a conexão e tente de novo.", erro: true });
    } finally {
      setAplicando(false);
    }
  };

  const envioDasEquivalencias = () => {
    const dados = new FormData();
    if (arquivo) dados.set("arquivo", arquivo);
    if (existente) dados.set("matrizId", existente.id);
    return dados;
  };

  const conferirEquivalencias = async () => {
    setConferindoEquivalencias(true);
    try {
      const r = await previaEquivalenciasAction(envioDasEquivalencias());
      if (r.ok) setPreviaEquivalencias(r);
      else toast.mostrar({ texto: r.erro, erro: true });
    } catch {
      toast.mostrar({ texto: "Não deu para conferir as equivalências. Confira a conexão e tente de novo.", erro: true });
    } finally {
      setConferindoEquivalencias(false);
    }
  };

  const gravarEquivalencias = async () => {
    setGravandoEquivalencias(true);
    try {
      const r = await atualizarEquivalenciasAction(envioDasEquivalencias());
      if (!r.ok) {
        toast.mostrar({ texto: r.erro, erro: true });
        return;
      }
      setPreviaEquivalencias(null);
      toast.mostrar({
        texto: r.novas
          ? `${plural(r.novas, "equivalência nova registrada", "equivalências novas registradas")}.`
          : "Equivalências do currículo atualizadas.",
      });
    } catch {
      toast.mostrar({ texto: "Não deu para atualizar as equivalências. Confira a conexão e tente de novo.", erro: true });
    } finally {
      setGravandoEquivalencias(false);
    }
  };

  const botaoEquivalencias = (
    <Botao
      variante="secundario"
      tamanho="compacto"
      aria-label="Atualizar equivalências, sem mudar a matriz"
      onClick={() => void conferirEquivalencias()}
      carregando={conferindoEquivalencias}
    >
      Atualizar equivalências
    </Botao>
  );

  const passos = <PassosImportacao atual={passo} passos={PASSOS} />;
  const cancelar = (
    <BotaoLink variante="terciario" href={voltar}>
      Cancelar
    </BotaoLink>
  );

  const chips = (
    <LinhaChips rotulo="Filtrar disciplinas lidas" rolagem chaveAtivo={filtro}>
      <Chip rotulo="Todas" contagem={contagem.todas} selecionado={filtro === "todas"} aoClicar={() => setFiltro("todas")} />
      <Chip rotulo="Com aviso" contagem={contagem.aviso} selecionado={filtro === "aviso"} aoClicar={() => setFiltro("aviso")} />
      <Chip rotulo="Novas" contagem={contagem.novas} selecionado={filtro === "novas"} aoClicar={() => setFiltro("novas")} />
    </LinhaChips>
  );

  const acoesDaLinha = (l: LinhaRevisaoGrade) =>
    l.jaExiste ? null : (
      <span className="mz-tabela-acoes">
        {l.aviso && l.incluir ? (
          <Botao variante="secundario" tamanho="compacto" onClick={() => setCorrigindo(l.chave)}>
            Corrigir carga
          </Botao>
        ) : null}
        <MenuAcoes
          pequeno
          titulo={`${l.codigo} ${l.nome}`}
          rotulo={`Ações de ${l.codigo}`}
          itens={[
            { rotulo: "Corrigir", icone: "pencil", aoSelecionar: () => setCorrigindo(l.chave) },
            l.incluir
              ? { rotulo: "Não importar", icone: "ban", aoSelecionar: () => mudar(l.chave, { incluir: false }) }
              : { rotulo: "Importar", icone: "circle-plus", aoSelecionar: () => mudar(l.chave, { incluir: true }) },
          ]}
        />
      </span>
    );

  const vazioDoFiltro =
    filtro === "aviso" ? "Nenhuma disciplina com aviso." : "Nenhuma disciplina nova: todas já estão na matriz.";

  return (
    <>
      <BarraSuperior
        titulo={TITULO}
        fechar={passo === 2 ? undefined : voltar}
        aoVoltar={passo === 2 ? voltarAoArquivo : undefined}
      >
        {passos}
      </BarraSuperior>
      <div className="mz-tarefa">
        <CabecalhoTarefa
          titulo={TITULO}
          passos={passos}
          acoes={
            passo === 2 ? (
              <>
                <Botao variante="secundario" icone="arrow-left" onClick={voltarAoArquivo}>
                  Voltar
                </Botao>
                {cancelar}
              </>
            ) : passo === 1 ? (
              cancelar
            ) : (
              <BotaoLink variante="terciario" href={voltar}>
                Fechar
              </BotaoLink>
            )
          }
        />

        {passo === 1 ? (
          <>
            <div className="mz-conteudo" style={{ gap: 20 }}>
              <div className="mz-pilha">
                <p className="mz-texto">
                  Envie o relatório Currículo dos Cursos (11.02.01.99.13), em PDF. Entram na matriz o código, o
                  nome, a carga horária, o período e os pré-requisitos de cada disciplina.
                </p>
                <p className="mz-texto-secundario">Disciplinas sem período entram como optativas.</p>
              </div>
              {alvo ? (
                <p className="mz-texto">
                  As disciplinas novas entram no rascunho <strong>{alvo.nome}</strong> ({alvo.cursoNome}, {alvo.anoInicio}).
                </p>
              ) : null}
              <EnvioArquivo
                arquivo={arquivo}
                lendo={lendo}
                area={desktop === true}
                ajuda="PDF de até 4 MB, com texto selecionável e sem senha."
                aoEscolher={(f) => {
                  setArquivo(f);
                  setErroArquivo(null);
                }}
              />
              {erroArquivo ? <Aviso tom="perigo" titulo={erroArquivo.erro} texto={erroArquivo.oQueFazer} /> : null}
              <Aviso tom="info" texto="O Histórico Visual não serve aqui: é documento de aluno." />
            </div>
            <BarraAcao fixa resumo={arquivo ? undefined : "Escolha um PDF para continuar."}>
              <Botao variante="primario" onClick={continuar} carregando={lendo} desabilitado={!arquivo}>
                Continuar
              </Botao>
            </BarraAcao>
          </>
        ) : null}

        {passo === 2 ? (
          <>
            <div className="mz-importar-destino">
              <aside className="mz-importar-lateral" aria-label="Destino e resumo">
                <div className="mz-importar-lateral-conteudo">
                  {candidatos.length === 0 ? (
                    <Aviso
                      tom="perigo"
                      titulo="Nenhum curso ativo para importar."
                      texto="Peça ao administrador do sistema para ativar o curso que você coordena."
                    />
                  ) : null}
                  <CampoSelecao
                    id={ID_CAMPO.cursoId}
                    rotulo="Curso"
                    valor={cursoId}
                    aoMudar={trocarCurso}
                    placeholder="Escolha o curso"
                    opcoes={candidatos.map((c) => ({ valor: c.id, rotulo: c.nome }))}
                    erro={erros.cursoId}
                    bloqueado={alvo ? "Curso do rascunho de destino." : null}
                  />
                  <CampoTexto
                    id={ID_CAMPO.nome}
                    rotulo="Nome"
                    valor={modo === "completar" && existente ? existente.nome : nome}
                    aoMudar={(v) => {
                      setNome(v);
                      setNomeEditado(true);
                      setErros((e) => ({ ...e, nome: undefined }));
                    }}
                    erro={erros.nome}
                    bloqueado={modo === "completar" ? "Nome do rascunho de destino." : null}
                  />
                  <div className="mz-importar-ano">
                    <CampoTexto
                      id={ID_CAMPO.anoInicio}
                      rotulo="Ano"
                      tipo="numero"
                      valor={modo === "completar" && existente ? String(existente.anoInicio) : ano}
                      aoMudar={(v) => {
                        setAno(v);
                        setErros((e) => ({ ...e, anoInicio: undefined }));
                      }}
                      onBlur={confirmarAno}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") confirmarAno();
                      }}
                      erro={erros.anoInicio}
                      ajuda={modo === "copia" ? "Precisa ser um ano sem matriz neste curso." : undefined}
                      bloqueado={modo === "completar" ? "Ano do rascunho de destino." : null}
                    />
                    <p className="mz-texto">Períodos:&nbsp;{qtdePeriodos}</p>
                  </div>
                  {outroCurso ? (
                    <Aviso tom="atencao" texto={`O PDF parece ser de outro curso (código ${codigoPdf}). Confira.`} />
                  ) : null}
                  {modo === "completar" && existente ? (
                    <Aviso
                      tom="info"
                      acao={botaoEquivalencias}
                      texto={`Já existe o rascunho ${existente.nome} neste curso e ano. Só entram as disciplinas que ainda não estão nele.`}
                    />
                  ) : modo === "copia" && existente ? (
                    <Aviso
                      tom="atencao"
                      acao={botaoEquivalencias}
                      texto={`A matriz ${existente.nome} (${existente.anoInicio}) está ${existente.status === "PUBLICADA" ? "publicada" : "arquivada"} e não recebe disciplinas. A importação vai para uma cópia em rascunho, em outro ano.`}
                    />
                  ) : null}
                  <p className="mz-texto" aria-live="polite">
                    {plural(leitura.total, "disciplina", "disciplinas")}: {plural(leitura.obrigatorias, "obrigatória", "obrigatórias")},{" "}
                    {plural(leitura.optativas, "optativa", "optativas")} (sem período)
                  </p>
                  {previa ? <p className="mz-texto-secundario">{textoDoCurriculo(previa)}</p> : null}
                  {previa?.avisos.length ? (
                    <Aviso
                      tom="atencao"
                      titulo={plural(previa.avisos.length, "aviso da leitura", "avisos da leitura")}
                      texto={previa.avisos.join(" ")}
                    />
                  ) : null}
                  {chips}
                </div>
              </aside>
              <div className="mz-importar-tabela">
                {grupos.length === 0 ? <Vazio texto={vazioDoFiltro} /> : null}
                <div className="mz-so-celular">
                  {grupos.map((g) => (
                    <section key={g.chave} aria-labelledby={`importar-${g.chave}`}>
                      <CabecalhoGrupo id={`importar-${g.chave}`} titulo={g.titulo} totais={totaisDoGrupo(g)} />
                      <Lista rotulo={g.titulo}>
                        {g.linhas.map((l) => (
                          <CartaoRevisao
                            key={l.chave}
                            codigo={l.codigo}
                            nome={l.nome}
                            horas={l.cargaHoraria}
                            situacao={SITUACAO[situacaoDaLinha(l)]}
                            divergencia={divergencia(l)}
                            inativa={!entraNaImportacao(l)}
                            marcacao={
                              <CaixaMarcacao
                                rotulo={`Importar ${l.codigo}`}
                                visivel={false}
                                marcada={entraNaImportacao(l)}
                                desabilitada={l.jaExiste}
                                aoMudar={(x) => mudar(l.chave, { incluir: x })}
                              />
                            }
                            aoClicar={l.jaExiste ? undefined : () => setCorrigindo(l.chave)}
                          />
                        ))}
                      </Lista>
                    </section>
                  ))}
                </div>
                {grupos.length ? (
                  <div className="mz-so-desktop">
                    <Tabela
                      rotulo="Disciplinas lidas no relatório, por período"
                      densa
                      colunas={[
                        { rotulo: "Código", largura: 140 },
                        { rotulo: "Disciplina" },
                        { rotulo: "Carga", largura: 120, alinhar: "right" },
                        { rotulo: "Situação", largura: 160 },
                        { rotulo: "Ações", oculto: true, largura: 200, alinhar: "right" },
                      ]}
                      grupos={grupos.map((g) => ({
                        chave: g.chave,
                        titulo: g.titulo,
                        celulas: [
                          <span key="t" className="mz-tabela-grupo-totais">
                            {totaisDoGrupo(g)}
                          </span>,
                          null,
                          null,
                          null,
                        ],
                        linhas: g.linhas.map((l) => ({
                          chave: l.chave,
                          inativa: !entraNaImportacao(l),
                          celulas: [
                            <CelulaCodigo key="c" codigo={l.codigo} />,
                            divergencia(l) ? (
                              <CelulaForte key="n" texto={l.nome} sub={divergencia(l)} />
                            ) : (
                              <span key="n">
                                {l.nome}
                                {requisitos(l) ? <span className="mz-celula-sub">{requisitos(l)}</span> : null}
                              </span>
                            ),
                            <CelulaCarga key="h" d={l} />,
                            <Selo key="s" {...SITUACAO[situacaoDaLinha(l)]} prefixo="Situação: " />,
                            acoesDaLinha(l),
                          ],
                        })),
                      }))}
                    />
                  </div>
                ) : null}
              </div>
            </div>
            <BarraAcao
              fixa
              resumo={
                checando
                  ? "Conferindo o destino."
                  : incluidas.length
                    ? undefined
                    : "Nenhuma disciplina nova para importar."
              }
            >
              <Botao
                variante="primario"
                onClick={aplicar}
                carregando={aplicando}
                desabilitado={!incluidas.length || checando || candidatos.length === 0}
              >
                {rotuloAplicar(modo, incluidas.length)}
              </Botao>
            </BarraAcao>
            <FolhaCorrecao
              key={corrigindo ?? "nenhuma"}
              linha={linhaCorrigida}
              periodoMax={existente ? existente.qtdePeriodos : PERIODO_MAX}
              aoFechar={() => setCorrigindo(null)}
              aoSalvar={(m) => {
                if (linhaCorrigida) mudar(linhaCorrigida.chave, { ...m, aviso: false });
                setCorrigindo(null);
              }}
            />
            <DialogoDescartar
              aberta={descartar}
              aoContinuar={() => setDescartar(false)}
              aoDescartar={() => {
                setDescartar(false);
                irParaArquivo();
              }}
            />
            <CamadaFormulario
              aberta={previaEquivalencias !== null}
              aoFechar={() => !gravandoEquivalencias && setPreviaEquivalencias(null)}
              titulo={`Equivalências de ${existente?.nome ?? "a matriz"}`}
              largura="confirmacao"
              botoes={
                previaEquivalencias?.mudam ? (
                  <>
                    <Botao variante="secundario" onClick={() => setPreviaEquivalencias(null)} desabilitado={gravandoEquivalencias}>
                      Cancelar
                    </Botao>
                    <Botao onClick={() => void gravarEquivalencias()} carregando={gravandoEquivalencias}>
                      Atualizar equivalências
                    </Botao>
                  </>
                ) : (
                  <Botao variante="secundario" onClick={() => setPreviaEquivalencias(null)}>
                    Fechar
                  </Botao>
                )
              }
            >
              <div className="mz-pilha">
                <p className="mz-texto">{previaEquivalencias?.texto}</p>
                <p className="mz-texto-secundario">
                  {!previaEquivalencias?.mudam
                    ? "Nada muda desde o último envio."
                    : previaEquivalencias.novas
                      ? "As novas já aparecem para os alunos. Disciplinas e pré-requisitos não mudam."
                      : "Disciplinas e pré-requisitos não mudam."}
                </p>
              </div>
            </CamadaFormulario>
            <AvisoSaida sujo={alterada && !aplicando} />
          </>
        ) : null}

        {passo === 3 && resultado ? (
          <>
            <div className="mz-conteudo" style={{ gap: 20 }}>
              <Aviso tom="sucesso" {...textoDoResultado(resultado)} />
              {resultado.equivalencias ? <p className="mz-texto">{resultado.equivalencias}</p> : null}
              {resultado.avisoEquivalencias ? <Aviso tom="atencao" texto={resultado.avisoEquivalencias} /> : null}
              <Aviso tom="info" texto="Confira a matriz e marque como conferida antes de publicar." />
            </div>
            <BarraAcao fixa>
              <BotaoLink variante="primario" href={`/coordenacao/matriz/${resultado.matrizId}?visao=lista`}>
                Abrir matriz
              </BotaoLink>
            </BarraAcao>
          </>
        ) : null}
      </div>
    </>
  );
}

type CampoCorrecao = "nome" | "chTeorica" | "chPratica";

const ID_CORRECAO: Record<CampoCorrecao, string> = {
  nome: "corrigir-nome",
  chTeorica: "corrigir-teorica",
  chPratica: "corrigir-pratica",
};

const textoDaParte = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));

function FolhaCorrecao({
  linha,
  periodoMax,
  aoFechar,
  aoSalvar,
}: {
  linha: LinhaRevisaoGrade | null;
  periodoMax: number;
  aoFechar: () => void;
  aoSalvar: (m: Pick<LinhaRevisaoGrade, "nome" | "cargaHoraria" | "chTeorica" | "chPratica" | "periodo">) => void;
}) {
  const total = useFaixa() === "celular";
  const [nome, setNome] = useState(linha?.nome ?? "");
  const [teorica, setTeorica] = useState(textoDaParte(linha?.chTeorica));
  const [pratica, setPratica] = useState(textoDaParte(linha?.chPratica));
  const [periodo, setPeriodo] = useState(linha?.periodo ? String(linha.periodo) : "");
  const [erros, setErros] = useState<Partial<Record<CampoCorrecao, string>>>({});
  if (!linha) return null;
  const sujo =
    nome !== linha.nome ||
    teorica !== textoDaParte(linha.chTeorica) ||
    pratica !== textoDaParte(linha.chPratica) ||
    periodo !== (linha.periodo ? String(linha.periodo) : "");
  const ate = Math.max(periodoMax, linha.periodo ?? 0);
  const opcoes = [
    { valor: "", rotulo: "Sem período (optativa)" },
    ...Array.from({ length: ate }, (_, i) => ({ valor: String(i + 1), rotulo: `${i + 1}º período` })),
  ];
  const soma = /^\d+$/.test(teorica.trim()) && /^\d+$/.test(pratica.trim()) ? Number(teorica) + Number(pratica) : null;

  const salvar = (e: FormEvent) => {
    e.preventDefault();
    const r = disciplinaSchema
      .pick({ nome: true, chTeorica: true, chPratica: true })
      .safeParse({ nome, chTeorica: teorica, chPratica: pratica });
    const novos: Partial<Record<CampoCorrecao, string>> = {};
    if (!r.success) {
      for (const i of r.error.issues) novos[i.path[0] as CampoCorrecao] ??= i.message;
    } else {
      const t = r.data.chTeorica ?? null;
      const p = r.data.chPratica ?? null;
      const falta =
        t === null && p === null
          ? { campo: "chTeorica" as const, mensagem: "Informe a carga teórica e a prática." }
          : erroDaDivisao({ cargaHoraria: (t ?? 0) + (p ?? 0), chTeorica: t, chPratica: p });
      if (falta) novos[falta.campo] = falta.mensagem;
      else if ((t ?? 0) + (p ?? 0) === 0) novos.chTeorica = "Carga horária precisa ser maior que zero.";
      else {
        aoSalvar({
          nome: r.data.nome,
          cargaHoraria: t! + p!,
          chTeorica: t,
          chPratica: p,
          periodo: periodo ? Number(periodo) : null,
        });
        return;
      }
    }
    setErros(novos);
    const campo = (Object.keys(ID_CORRECAO) as CampoCorrecao[]).find((c) => novos[c]);
    if (campo) requestAnimationFrame(() => document.getElementById(ID_CORRECAO[campo])?.focus());
  };

  return (
    <CamadaFormulario
      aberta
      aoFechar={aoFechar}
      titulo={`Corrigir ${linha.codigo}`}
      largura="formulario"
      sujo={sujo}
      botoes={
        <>
          <Botao variante="secundario" larguraTotal={total} onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao tipo="submit" form="form-corrigir" larguraTotal={total}>
            Salvar correção
          </Botao>
        </>
      }
    >
      <form id="form-corrigir" className="mz-pilha" style={{ gap: 16 }} onSubmit={salvar} noValidate>
        {linha.aviso ? (
          <Aviso tom="atencao" titulo={divergencia(linha) ?? undefined} texto="Confira no relatório e corrija teórica e prática." />
        ) : null}
        <CampoTexto
          id="corrigir-nome"
          rotulo="Nome"
          valor={nome}
          aoMudar={(v) => {
            setNome(v);
            setErros((x) => ({ ...x, nome: undefined }));
          }}
          erro={erros.nome}
        />
        <div className="mz-pilha" style={{ gap: 8 }}>
          <div className="mz-campos-par">
            <CampoTexto
              id={ID_CORRECAO.chTeorica}
              rotulo="Carga teórica"
              tipo="numero"
              sufixo="h"
              valor={teorica}
              aoMudar={(v) => {
                setTeorica(v);
                setErros((x) => ({ ...x, chTeorica: undefined }));
              }}
              erro={erros.chTeorica}
            />
            <CampoTexto
              id={ID_CORRECAO.chPratica}
              rotulo="Carga prática"
              tipo="numero"
              sufixo="h"
              valor={pratica}
              aoMudar={(v) => {
                setPratica(v);
                setErros((x) => ({ ...x, chPratica: undefined }));
              }}
              erro={erros.chPratica}
            />
          </div>
          {soma ? <p className="mz-texto-secundario">Carga horária: {horas(soma)}.</p> : null}
        </div>
        <CampoSelecao
          id="corrigir-periodo"
          rotulo="Período"
          valor={periodo}
          aoMudar={setPeriodo}
          placeholder={null}
          opcoes={opcoes}
          ajuda="Sem período, a disciplina entra como optativa."
        />
      </form>
    </CamadaFormulario>
  );
}
