"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";

import { AvisoSaida } from "@/components/ds/aviso-saida";
import { Icone, Selo } from "@/components/ds/base";
import { BarraAcao, Botao, BotaoLink } from "@/components/ds/botao";
import { CaixaMarcacaoGrupo } from "@/components/ds/caixa-grupo";
import { CamadaFormulario, DialogoDescartar, useDesktop, useFaixa } from "@/components/ds/camadas";
import { CaixaMarcacao, CampoSelecao, CampoTexto, Segmentado } from "@/components/ds/campos";
import { CabecalhoTarefa, EnvioArquivo, PassosImportacao, type SituacaoRevisaoDs } from "@/components/ds/importacao";
import { Chip, LinhaChips, Tabela } from "@/components/ds/listas";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Aviso, Vazio } from "@/components/ds/retorno";
import { useToast } from "@/components/ds/toast";
import { cx, SITUACAO_IMPORTACAO } from "@/components/ds/util";
import { comPontos, plural } from "@/lib/contagem";
import { linhasDeHorario, ocupacaoDaOferta, ocupacaoPorExtenso } from "@/modules/ofertas/visao";
import {
  contarComMudanca,
  contarFiltrosOfertas,
  contarSelecionadas,
  disciplinasDeFora,
  divergenciaDaDisciplina,
  entraNaImportacao,
  existenteDaTurma,
  existentesDe,
  filtrarRevisao,
  FILTROS_OFERTAS,
  itensParaAplicar,
  marcacaoDaDisciplina,
  marcarDisciplina,
  modoDaImportacaoOfertas,
  montarRevisao,
  mudancasDaTurma,
  normalizarTurma,
  opcoesCorrespondencia,
  resumoDaSelecao,
  ROTULO_FILTRO_OFERTAS,
  rotuloAplicarOfertas,
  rotuloRegistrarRelatorio,
  situacaoDaDisciplinaPdf,
  situacaoDaTurma,
  textoDoResultadoOfertas,
  trocarVinculo,
  turmasForaDoRelatorio,
  TURMA_MAX,
  type DisciplinaRevisao,
  type FiltroOfertas,
  type SituacaoTurma,
  type TurmaRevisao,
} from "@/modules/ofertas-importacao/revisao";
import { aplicarOfertasSchema } from "@/modules/ofertas-importacao/schemas";
import type { OfertaExistente, PeriodoExistenteInfo, ResultadoPreviaOfertas } from "@/modules/ofertas-importacao/service";
import {
  descricaoAtualizarExistentes,
  linhasDaTurmaExistente,
  ROTULO_ATUALIZAR_EXISTENTES,
  textoForaDoRelatorio,
} from "@/modules/ofertas-importacao/sincronizar";

import { checarPeriodoDestinoAction, importarOfertasAction, previaOfertasAction, type CampoImportacaoOfertas } from "./actions";

const PASSOS = ["Arquivo", "Revisão", "Resultado"];
const LIMITE_PDF = 4 * 1024 * 1024;
const TITULO = "Importar oferta de PDF";

export interface PeriodoAlvo {
  id: string;
  nome: string;
  cursoId: string;
  cursoNome: string;
  ano: number;
  semestre: number;
}

const SITUACAO_TURMA: Record<SituacaoTurma, SituacaoRevisaoDs> = {
  nova: SITUACAO_IMPORTACAO.nova,
  "sem-vinculo": { rotulo: "Sem vínculo", icone: "ban", tom: "neutro" },
  "ja-existe": { rotulo: "Já na oferta", icone: "circle-check", tom: "neutro" },
};
const SITUACAO_TURMA_CURTA: Record<SituacaoTurma, string> = {
  nova: "nova",
  "sem-vinculo": "sem vínculo",
  "ja-existe": "já na oferta",
};
const SELO_MUDANCA: SituacaoRevisaoDs = { rotulo: "Com mudanças", icone: "arrows-rotate", tom: "atencao" };

const ID_CAMPO: Record<CampoImportacaoOfertas, string> = {
  cursoId: "importar-curso",
  ano: "importar-ano",
  semestre: "importar-semestre",
  nome: "importar-nome",
};
const ORDEM_CAMPOS: readonly CampoImportacaoOfertas[] = ["cursoId", "ano", "semestre", "nome"];

type Erros = Partial<Record<CampoImportacaoOfertas, string>>;

interface Checagem {
  cursoId: string;
  ano: number | null;
  semestre: number | null;
  periodoExistente: PeriodoExistenteInfo | null;
  ofertasExistentes: OfertaExistente[];
}

interface Resultado {
  periodoId: string;
  titulo: string;
  texto?: string;
}

type Leitura = { ok: true } | { ok: false; erro: string; oQueFazer?: string };

const esquemaAno = aplicarOfertasSchema.shape.ano;
const anoValido = (n: number) => esquemaAno.safeParse(n).success;
function erroDoAno(t: string): string | undefined {
  if (!t.trim()) return undefined;
  const v = esquemaAno.safeParse(t);
  return v.success ? undefined : v.error.issues[0]?.message;
}
const semestreDe = (s: string) => (s === "1" ? 1 : s === "2" ? 2 : null);
const semDado = (texto = "sem dado") => <span className="mz-texto-secundario">{texto}</span>;

function focarPrimeiroErro(e: Erros) {
  const campo = ORDEM_CAMPOS.find((c) => e[c]);
  if (!campo) return;
  requestAnimationFrame(() => {
    const el = document.getElementById(ID_CAMPO[campo]);
    if (!el) return;
    const foco = el.matches("input, select") ? el : (el.querySelector<HTMLElement>("input:checked") ?? el.querySelector<HTMLElement>("input"));
    foco?.focus();
  });
}

export function AssistenteImportacaoOfertas({ alvo, voltar }: { alvo: PeriodoAlvo | null; voltar: string }) {
  const toast = useToast();
  const desktop = useDesktop();
  const [passo, setPasso] = useState(1);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [lendo, setLendo] = useState(false);
  const [erroArquivo, setErroArquivo] = useState<{ erro: string; oQueFazer?: string } | null>(null);
  const [previa, setPrevia] = useState<ResultadoPreviaOfertas | null>(null);
  const [disciplinas, setDisciplinas] = useState<DisciplinaRevisao[]>([]);
  const [checagem, setChecagem] = useState<Checagem | null>(null);
  const [checando, setChecando] = useState(false);
  const pedido = useRef(0);
  const [cursoId, setCursoId] = useState("");
  const [ano, setAno] = useState("");
  const [anoConfirmado, setAnoConfirmado] = useState("");
  const [semestre, setSemestre] = useState("");
  const [nome, setNome] = useState("");
  const [nomeEditado, setNomeEditado] = useState(false);
  const [erros, setErros] = useState<Erros>({});
  const [filtro, setFiltro] = useState<FiltroOfertas>("todas");
  const [atualizarExistentes, setAtualizarExistentes] = useState(true);
  const [renomeando, setRenomeando] = useState<{ codigo: string; chave: string } | null>(null);
  const [alterada, setAlterada] = useState(false);
  const [descartar, setDescartar] = useState<null | (() => void)>(null);
  const [aplicando, setAplicando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const candidatos = previa?.cursosCandidatos ?? [];
  const existente = checagem?.periodoExistente ?? null;
  const modo = modoDaImportacaoOfertas(existente);
  const existentes = useMemo(() => existentesDe(checagem?.ofertasExistentes ?? []), [checagem]);
  const porCodigo = useMemo(() => new Map(disciplinas.map((d) => [d.codigo, d])), [disciplinas]);
  const comMudanca = modo === "complementar" ? contarComMudanca(disciplinas, existentes) : 0;
  const atualizar = modo === "complementar" && atualizarExistentes;
  const atualizando = atualizar ? comMudanca : 0;
  const selecionadas = contarSelecionadas(disciplinas, existentes);
  const itens = itensParaAplicar(disciplinas, existentes, atualizar);
  const soRegistra = atualizar && itens.length === 0;
  const contagem = contarFiltrosOfertas(disciplinas, existentes);
  const visiveis = filtrarRevisao(disciplinas, filtro, existentes);
  const foraDoRelatorio =
    modo === "complementar" ? textoForaDoRelatorio(turmasForaDoRelatorio(disciplinas, checagem?.ofertasExistentes ?? [])) : null;
  const pool = previa?.disciplinasOfertaveis ?? [];
  const cabecalho = previa?.cabecalho ?? null;
  const curso = candidatos.find((c) => c.id === cursoId);
  const codigoPdf = cabecalho?.cursoCodigo ?? null;
  const outroCurso = Boolean(codigoPdf && curso?.codigo && codigoPdf.toUpperCase() !== curso.codigo.toUpperCase());
  const periodoPdf = cabecalho?.ano && cabecalho.semestre ? `${cabecalho.ano}/${cabecalho.semestre}` : null;
  const outroPeriodo =
    periodoPdf && checagem && (checagem.ano !== cabecalho?.ano || checagem.semestre !== cabecalho?.semestre) ? periodoPdf : null;
  const disciplinaRenomeada = renomeando ? (porCodigo.get(renomeando.codigo) ?? null) : null;
  const turmaRenomeada = disciplinaRenomeada?.turmas.find((t) => t.chave === renomeando?.chave) ?? null;

  const aplicarChecagem = (c: Checagem) => {
    setChecagem(c);
    setErros({});
    if (!c.periodoExistente && !nomeEditado) setNome(c.ano !== null && c.semestre !== null ? `${c.ano}/${c.semestre}` : "");
  };

  const checar = async (cursoAlvo: string, anoNum: number | null, sem: number | null) => {
    const meu = ++pedido.current;
    if (!cursoAlvo || anoNum === null || sem === null) {
      aplicarChecagem({ cursoId: cursoAlvo, ano: anoNum, semestre: sem, periodoExistente: null, ofertasExistentes: [] });
      return;
    }
    setChecando(true);
    try {
      const r = await checarPeriodoDestinoAction(cursoAlvo, anoNum, sem);
      if (meu !== pedido.current) return;
      if (!r.ok) {
        toast.mostrar({ texto: r.erro, erro: true });
        return;
      }
      aplicarChecagem({
        cursoId: cursoAlvo,
        ano: anoNum,
        semestre: sem,
        periodoExistente: r.periodoExistente,
        ofertasExistentes: r.ofertasExistentes,
      });
    } catch {
      if (meu === pedido.current)
        toast.mostrar({ texto: "Não deu para conferir a oferta de destino. Confira a conexão e tente de novo.", erro: true });
    } finally {
      if (meu === pedido.current) setChecando(false);
    }
  };

  const ler = async (forcado: { cursoId?: string; ano?: number | null; semestre?: number | null }): Promise<Leitura> => {
    if (!arquivo) return { ok: false, erro: "Escolha o PDF da oferta de disciplinas." };
    const dados = new FormData();
    dados.set("arquivo", arquivo);
    if (forcado.cursoId) dados.set("cursoId", forcado.cursoId);
    if (forcado.ano) dados.set("ano", String(forcado.ano));
    if (forcado.semestre) dados.set("semestre", String(forcado.semestre));
    setLendo(true);
    try {
      const r = await previaOfertasAction(dados);
      if (!r.ok) return r;
      const p = r.previa;
      const c = p.cursoResolvido?.id ?? "";
      setPrevia(p);
      setDisciplinas(montarRevisao(p.itens));
      setCursoId(c);
      setAno(p.ano === null ? "" : String(p.ano));
      setAnoConfirmado("");
      setSemestre(p.semestre === null ? "" : String(p.semestre));
      setNome(p.nomeSugerido);
      setNomeEditado(false);
      setErros({});
      setFiltro("todas");
      setAtualizarExistentes(true);
      setAlterada(false);
      pedido.current += 1;
      setChecando(false);
      setChecagem({
        cursoId: c,
        ano: p.ano,
        semestre: p.semestre,
        periodoExistente: p.periodoExistente,
        ofertasExistentes: p.ofertasExistentes,
      });
      return { ok: true };
    } catch {
      return { ok: false, erro: "Não deu para enviar o arquivo.", oQueFazer: "Confira a conexão e tente de novo." };
    } finally {
      setLendo(false);
    }
  };

  const continuar = async () => {
    if (!arquivo) return;
    setErroArquivo(null);
    if (arquivo.size > LIMITE_PDF) {
      setErroArquivo({ erro: "O arquivo tem mais de 4 MB.", oQueFazer: "Envie o PDF original do relatório, sem digitalizar." });
      return;
    }
    const r = await ler(alvo ? { cursoId: alvo.cursoId, ano: alvo.ano, semestre: alvo.semestre } : {});
    if (r.ok) setPasso(2);
    else setErroArquivo({ erro: r.erro, oQueFazer: r.oQueFazer });
  };

  const trocarCurso = (id: string) => {
    const refazer = async () => {
      setCursoId(id);
      const n = Number(ano);
      const r = await ler({ cursoId: id, ano: anoValido(n) ? n : null, semestre: semestreDe(semestre) });
      if (!r.ok) toast.mostrar({ texto: r.oQueFazer ? `${r.erro} ${r.oQueFazer}` : r.erro, erro: true });
    };
    if (alterada) setDescartar(() => refazer);
    else void refazer();
  };

  const trocarSemestre = (s: string) => {
    setSemestre(s);
    const n = Number(ano);
    void checar(cursoId, anoValido(n) ? n : null, semestreDe(s));
  };

  const confirmarAno = () => {
    setAnoConfirmado(ano);
    const n = Number(ano);
    const a = anoValido(n) ? n : null;
    const s = semestreDe(semestre);
    if (checagem && a === checagem.ano && s === checagem.semestre && cursoId === checagem.cursoId) return;
    void checar(cursoId, a, s);
  };

  const mudarDisciplina = (codigo: string, fn: (d: DisciplinaRevisao) => DisciplinaRevisao) => {
    setDisciplinas((ds) => ds.map((d) => (d.codigo === codigo ? fn(d) : d)));
    setAlterada(true);
  };
  const mudarTurma = (codigo: string, chave: string, m: Partial<TurmaRevisao>) =>
    mudarDisciplina(codigo, (d) => ({ ...d, turmas: d.turmas.map((t) => (t.chave === chave ? { ...t, ...m } : t)) }));

  const irParaArquivo = () => {
    setPasso(1);
    setRenomeando(null);
    setAlterada(false);
  };
  const voltarAoArquivo = () => (alterada ? setDescartar(() => irParaArquivo) : irParaArquivo());

  const aplicar = async () => {
    if (!arquivo || !checagem || !previa || modo === "arquivado") return;
    const anoNum = Number(ano);
    const sem = semestreDe(semestre);
    if (checagem.cursoId !== cursoId || checagem.ano !== (anoValido(anoNum) ? anoNum : null) || checagem.semestre !== sem) {
      await checar(cursoId, anoValido(anoNum) ? anoNum : null, sem);
      return;
    }
    const nomeFinal = modo === "complementar" && existente ? existente.nome : nome;
    const e: Erros = {};
    if (!cursoId) e.cursoId = "Escolha o curso.";
    if (!ano.trim()) e.ano = "Informe o ano.";
    if (!sem) e.semestre = "Escolha o semestre.";
    const v = aplicarOfertasSchema
      .pick({ cursoId: true, ano: true, semestre: true, nome: true })
      .safeParse({ cursoId, ano, semestre, nome: nomeFinal });
    if (!v.success) for (const i of v.error.issues) e[i.path[0] as CampoImportacaoOfertas] ??= i.message;
    if (Object.values(e).some(Boolean) || !v.success) {
      setErros(e);
      focarPrimeiroErro(e);
      return;
    }
    if (!itens.length && !soRegistra) return;
    const dados = new FormData();
    dados.set("arquivo", arquivo);
    dados.set(
      "dados",
      JSON.stringify({
        cursoId: v.data.cursoId,
        ano: v.data.ano,
        semestre: v.data.semestre,
        nome: v.data.nome,
        modo: modo === "complementar" ? "complementar" : "criar",
        atualizarExistentes: atualizar,
        campus: previa.cabecalho.campus,
        dataRelatorio: previa.cabecalho.dataRelatorio,
        itens,
      }),
    );
    setAplicando(true);
    try {
      const r = await importarOfertasAction(dados);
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
        periodoId: r.periodoId,
        ...textoDoResultadoOfertas({
          modo: modo === "complementar" ? "complementar" : "criar",
          nome: v.data.nome,
          criadas: r.ofertasCriadas,
          deFora: disciplinasDeFora(disciplinas, existentes),
          turmasAtualizadas: r.turmasAtualizadas,
          vagasDe: r.vagasDe,
        }),
      });
      setAlterada(false);
      setPasso(3);
    } catch {
      toast.mostrar({ texto: "Não deu para importar. Confira a conexão e tente de novo.", erro: true });
    } finally {
      setAplicando(false);
    }
  };

  const passos = <PassosImportacao atual={passo} passos={PASSOS} />;
  const cancelar = (
    <BotaoLink variante="terciario" href={voltar}>
      Cancelar
    </BotaoLink>
  );

  const chips = (
    <LinhaChips rotulo="Filtrar turmas lidas" chaveAtivo={filtro}>
      {FILTROS_OFERTAS.filter((f) => f === "todas" || contagem[f] > 0).map((f) => (
        <Chip key={f} rotulo={ROTULO_FILTRO_OFERTAS[f]} contagem={contagem[f]} selecionado={filtro === f} aoClicar={() => setFiltro(f)} />
      ))}
    </LinhaChips>
  );

  const botaoTurma = (d: DisciplinaRevisao, t: TurmaRevisao) => {
    const nomeTurma = t.turma.trim();
    return (
      <button
        type="button"
        className="mz-revisao-turma-nome"
        aria-label={`Renomear ${nomeTurma ? `Turma ${nomeTurma}` : "turma sem nome"} de ${d.codigo}`}
        onClick={() => setRenomeando({ codigo: d.codigo, chave: t.chave })}
      >
        {nomeTurma ? <span className="mz-mono">{nomeTurma}</span> : "sem nome"}
        <Icone nome="pencil" tamanho={14} />
      </button>
    );
  };
  const caixaTurma = (d: DisciplinaRevisao, t: TurmaRevisao) => (
    <CaixaMarcacao
      rotulo={`Importar ${t.turma.trim() ? `Turma ${t.turma}` : "turma sem nome"} de ${d.codigo}`}
      visivel={false}
      marcada={entraNaImportacao(d, t, existentes)}
      desabilitada={situacaoDaTurma(d, t, existentes) !== "nova" || !t.turma.trim()}
      aoMudar={(x) => mudarTurma(d.codigo, t.chave, { incluir: x })}
    />
  );
  const avisosDa = (t: TurmaRevisao) =>
    t.avisos.map((a) => (
      <span key={a} className="mz-revisao-turma-aviso">
        <Icone nome="triangle-exclamation" tamanho={14} />
        {a}
      </span>
    ));
  const mudancasDa = (d: DisciplinaRevisao, t: TurmaRevisao) => {
    const hoje = existenteDaTurma(d, t, existentes);
    if (!hoje) return null;
    return linhasDaTurmaExistente(mudancasDaTurma(d, t, existentes), hoje.alunosNaSemana).map((l) => (
      <span key={l} className="mz-celula-sub">
        {l}
      </span>
    ));
  };
  const comMudancas = (d: DisciplinaRevisao, t: TurmaRevisao) => mudancasDaTurma(d, t, existentes).length > 0;

  const linhaTurma = (d: DisciplinaRevisao, t: TurmaRevisao) => {
    const horarios = linhasDeHorario(t.horarios).join(", ");
    const resto = comPontos([ocupacaoPorExtenso(t.vagas, t.vagasOcupadas), t.sala ? `Sala ${t.sala}` : null, `Docente: ${t.professor ?? "sem dado"}`]);
    return (
      <span>
        Turma {botaoTurma(d, t)} ({SITUACAO_TURMA_CURTA[situacaoDaTurma(d, t, existentes)]}) ·{" "}
        {horarios ? <span className="mz-mono">{horarios}</span> : "sem horário"} · {resto}
      </span>
    );
  };

  const cartaoDisciplina = (vis: DisciplinaRevisao) => {
    const d = porCodigo.get(vis.codigo) ?? vis;
    const marcacao = marcacaoDaDisciplina(d, existentes);
    const situacao = SITUACAO_IMPORTACAO[situacaoDaDisciplinaPdf(d.status)];
    const semHorario = d.turmas.every((t) => t.horarios.length === 0);
    const divergencia = divergenciaDaDisciplina(d);
    const correspondencia = opcoesCorrespondencia(d, pool);
    const varias = d.turmas.length > 1;
    return (
      <section key={d.codigo} className="mz-revisao-disciplina" aria-labelledby={`pdf-${d.codigo}`}>
        <div className={cx("mz-revisao", marcacao !== "todas" && marcacao !== "algumas" && "mz-inativa")}>
          <CaixaMarcacaoGrupo
            rotulo={varias ? `Importar todas as turmas de ${d.codigo}` : `Importar ${d.codigo}`}
            marcada={marcacao === "todas"}
            mista={marcacao === "algumas"}
            desabilitada={marcacao === "indisponivel"}
            aoMudar={(x) => mudarDisciplina(d.codigo, (dd) => marcarDisciplina(dd, existentes, x))}
          />
          <div className="mz-revisao-corpo">
            <span className="mz-cartao-linha-topo">
              <span className="mz-codigo">{d.codigo}</span>
              <span className="mz-revisao-selos">
                <Selo rotulo={situacao.rotulo} icone={situacao.icone} tom={situacao.tom} prefixo="Situação: " />
                {semHorario ? <Selo {...SITUACAO_IMPORTACAO["sem-horario"]} /> : null}
              </span>
            </span>
            <h2 className="mz-revisao-nome" id={`pdf-${d.codigo}`}>
              {d.nome}
            </h2>
            {divergencia ? (
              <span className="mz-revisao-divergencia">
                <Icone nome="triangle-exclamation" tamanho={16} />
                {divergencia}
              </span>
            ) : null}
            <ul className="mz-revisao-turmas mz-so-celular">
              {vis.turmas.map((t) => (
                <li key={t.chave} className="mz-revisao-turma">
                  {varias ? caixaTurma(d, t) : null}
                  <span className="mz-revisao-turma-texto">
                    {linhaTurma(d, t)}
                    {avisosDa(t)}
                    {mudancasDa(d, t)}
                  </span>
                </li>
              ))}
            </ul>
            <CampoSelecao
              id={`corresp-${d.codigo}`}
              className="mz-revisao-corresp"
              rotulo="Corresponde a"
              placeholder={null}
              valor={d.vinculo}
              aoMudar={(v) => mudarDisciplina(d.codigo, (dd) => trocarVinculo(dd, v, existentes))}
              opcoes={correspondencia.opcoes}
              grupos={correspondencia.grupos}
            />
          </div>
        </div>
        <div className="mz-so-desktop">
          <Tabela
            rotulo={`Turmas de ${d.codigo}`}
            colunas={[
              { rotulo: "Importar", oculto: true, largura: 56 },
              { rotulo: "Turma", largura: 112 },
              { rotulo: "Horários" },
              { rotulo: "Matriculados", alinhar: "right", largura: 120 },
              { rotulo: "Sala", largura: 112 },
              { rotulo: "Docente" },
              { rotulo: "Situação", largura: 152 },
            ]}
            linhas={vis.turmas.map((t) => {
              const horarios = linhasDeHorario(t.horarios).join(", ");
              const ocupacao = ocupacaoDaOferta(t.vagas, t.vagasOcupadas);
              return {
                chave: t.chave,
                inativa: !entraNaImportacao(d, t, existentes) && !(atualizar && comMudancas(d, t)),
                celulas: [
                  caixaTurma(d, t),
                  botaoTurma(d, t),
                  <span key="h" className="mz-revisao-turma-horarios">
                    {horarios ? <span className="mz-mono">{horarios}</span> : semDado("sem horário")}
                    {avisosDa(t)}
                    {mudancasDa(d, t)}
                  </span>,
                  ocupacao ? <span className="mz-mono">{ocupacao.texto}</span> : semDado(),
                  t.sala ?? semDado(),
                  t.professor ?? semDado(),
                  <span key="s" className="mz-fila">
                    <Selo {...SITUACAO_TURMA[situacaoDaTurma(d, t, existentes)]} prefixo="Situação: " />
                    {comMudancas(d, t) ? <Selo {...SELO_MUDANCA} /> : null}
                  </span>,
                ],
              };
            })}
          />
        </div>
      </section>
    );
  };

  const resumoBarra = lendo
    ? "Lendo o PDF de novo para o curso escolhido."
    : checando
      ? "Conferindo a oferta de destino."
      : modo === "arquivado"
        ? "Oferta arquivada não recebe turmas."
        : soRegistra
          ? "Nenhuma turma muda: só registra a data das vagas."
          : itens.length === 0
            ? "Nenhuma turma selecionada."
            : resumoDaSelecao(selecionadas, atualizando, Boolean(desktop));

  return (
    <>
      <BarraSuperior titulo={TITULO} fechar={passo === 2 ? undefined : voltar} aoVoltar={passo === 2 ? voltarAoArquivo : undefined}>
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
              <p className="mz-texto">
                Envie o relatório Oferta de Disciplinas UFU (por Curso) em PDF. Entram as turmas com horários, salas, docentes e
                matriculados.
              </p>
              {alvo ? (
                <p className="mz-texto">
                  As turmas entram na oferta <strong>{alvo.nome}</strong> ({alvo.cursoNome}).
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
            </div>
            <BarraAcao fixa resumo={arquivo ? undefined : "Escolha um PDF para continuar."}>
              <Botao variante="primario" onClick={continuar} carregando={lendo} desabilitado={!arquivo}>
                Continuar
              </Botao>
            </BarraAcao>
          </>
        ) : null}

        {passo === 2 && previa ? (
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
                  />
                  <div className="mz-campos-par">
                    <CampoTexto
                      id={ID_CAMPO.ano}
                      rotulo="Ano"
                      tipo="numero"
                      valor={ano}
                      aoMudar={(v) => {
                        setAno(v);
                        setAnoConfirmado("");
                        setErros((x) => ({ ...x, ano: undefined }));
                      }}
                      onBlur={confirmarAno}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") confirmarAno();
                      }}
                      erro={erros.ano ?? erroDoAno(anoConfirmado)}
                    />
                    <Segmentado
                      id={ID_CAMPO.semestre}
                      rotulo="Semestre"
                      name="importar-semestre"
                      larguraTotal
                      valor={semestre}
                      aoMudar={(s) => {
                        setErros((x) => ({ ...x, semestre: undefined }));
                        trocarSemestre(s);
                      }}
                      opcoes={[
                        { valor: "1", rotulo: "1º" },
                        { valor: "2", rotulo: "2º" },
                      ]}
                      erro={erros.semestre}
                    />
                  </div>
                  <CampoTexto
                    id={ID_CAMPO.nome}
                    rotulo="Nome da oferta"
                    valor={modo !== "criar" && existente ? existente.nome : nome}
                    aoMudar={(v) => {
                      setNome(v);
                      setNomeEditado(true);
                      setErros((x) => ({ ...x, nome: undefined }));
                    }}
                    erro={erros.nome}
                    ajuda={modo === "criar" && !nomeEditado ? "Sugerido pelo ano e pelo semestre." : undefined}
                    bloqueado={modo !== "criar" ? "Nome da oferta de destino." : null}
                    maxLength={120}
                  />
                  {outroCurso ? (
                    <Aviso tom="atencao" texto={`O PDF parece ser de outro curso (código ${codigoPdf}). Confira.`} />
                  ) : null}
                  {outroPeriodo ? (
                    <Aviso tom="atencao" texto={`O PDF parece ser de ${outroPeriodo}. Confira o ano e o semestre.`} />
                  ) : null}
                  {modo === "complementar" && existente ? (
                    <>
                      <Aviso
                        tom="info"
                        texto={`A oferta ${existente.nome} já existe (${existente.status === "PUBLICADO" ? "publicada" : "rascunho"}, ${plural(existente.qtdeOfertas, "turma", "turmas")}): ${comMudanca ? "as turmas que faltam serão adicionadas." : "só as turmas que faltam serão adicionadas."}`}
                      />
                      {comMudanca ? (
                        <CaixaMarcacao
                          rotulo={ROTULO_ATUALIZAR_EXISTENTES}
                          descricao={descricaoAtualizarExistentes(comMudanca)}
                          marcada={atualizarExistentes}
                          aoMudar={(x) => {
                            setAtualizarExistentes(x);
                            setAlterada(true);
                          }}
                        />
                      ) : null}
                      {foraDoRelatorio ? <Aviso tom="atencao" texto={foraDoRelatorio} /> : null}
                    </>
                  ) : null}
                  {modo === "arquivado" && existente ? (
                    <Aviso
                      tom="perigo"
                      titulo={`A oferta ${existente.nome} está arquivada e não recebe turmas.`}
                      texto="Duplique-a na tela da oferta e importe na cópia."
                      acao={
                        <BotaoLink variante="secundario" tamanho="compacto" href={`/coordenacao/horarios/${existente.id}?acao=duplicar`}>
                          Duplicar oferta
                        </BotaoLink>
                      }
                    />
                  ) : null}
                  {previa.avisos.length ? <Aviso tom="atencao" titulo="Avisos da leitura" texto={previa.avisos.join(" ")} /> : null}
                  {cabecalho?.dataRelatorio ? <p className="mz-texto-secundario">Relatório de {cabecalho.dataRelatorio}</p> : null}
                  {chips}
                </div>
              </aside>
              <div className="mz-importar-tabela">
                {visiveis.length ? (
                  <div className="mz-revisao-disciplinas">{visiveis.map(cartaoDisciplina)}</div>
                ) : (
                  <Vazio texto="Nenhuma turma neste filtro." />
                )}
              </div>
            </div>
            <BarraAcao fixa resumo={resumoBarra}>
              <Botao
                variante="primario"
                onClick={aplicar}
                carregando={aplicando}
                desabilitado={(!itens.length && !soRegistra) || checando || lendo || modo === "arquivado" || candidatos.length === 0}
              >
                {soRegistra
                  ? rotuloRegistrarRelatorio(cabecalho?.dataRelatorio ?? null)
                  : rotuloAplicarOfertas(
                      modo === "arquivado" ? "complementar" : modo,
                      desktop ? selecionadas : 0,
                      selecionadas === 0 ? atualizando : 0,
                    )}
              </Botao>
            </BarraAcao>
            <FolhaTurma
              key={renomeando ? `${renomeando.codigo}-${renomeando.chave}` : "nenhuma"}
              disciplina={disciplinaRenomeada}
              turma={turmaRenomeada}
              aoFechar={() => setRenomeando(null)}
              aoSalvar={(v) => {
                if (disciplinaRenomeada && turmaRenomeada) mudarTurma(disciplinaRenomeada.codigo, turmaRenomeada.chave, { turma: v });
                setRenomeando(null);
              }}
            />
            <AvisoSaida sujo={alterada && !aplicando} />
          </>
        ) : null}

        {passo === 3 && resultado ? (
          <>
            <div className="mz-conteudo" style={{ gap: 20 }}>
              <Aviso tom="sucesso" titulo={resultado.titulo} texto={resultado.texto} />
              <Aviso
                tom="info"
                titulo="Turmas pendentes de conferência"
                texto="Na tela da oferta, confira as turmas com o relatório e marque como conferidas."
              />
            </div>
            <BarraAcao fixa>
              <BotaoLink variante="primario" href={`/coordenacao/horarios/${resultado.periodoId}`}>
                Abrir oferta
              </BotaoLink>
            </BarraAcao>
          </>
        ) : null}
      </div>
      <DialogoDescartar
        aberta={descartar !== null}
        aoContinuar={() => setDescartar(null)}
        aoDescartar={() => {
          const fn = descartar;
          setDescartar(null);
          fn?.();
        }}
      />
    </>
  );
}

function FolhaTurma({
  disciplina,
  turma,
  aoFechar,
  aoSalvar,
}: {
  disciplina: DisciplinaRevisao | null;
  turma: TurmaRevisao | null;
  aoFechar: () => void;
  aoSalvar: (turma: string) => void;
}) {
  const total = useFaixa() === "celular";
  const [valor, setValor] = useState(turma?.turma ?? "");
  const [erro, setErro] = useState<string | null>(null);
  if (!disciplina || !turma) return null;

  const salvar = (e: FormEvent) => {
    e.preventDefault();
    const v = normalizarTurma(valor.trim());
    const repetida = disciplina.turmas.some((t) => t.chave !== turma.chave && t.turma.trim().toUpperCase() === v);
    const problema = !v ? "Informe o código da turma." : repetida ? `Já existe a turma ${v} em ${disciplina.codigo}.` : null;
    if (problema) {
      setErro(problema);
      requestAnimationFrame(() => document.getElementById("turma-nome")?.focus());
      return;
    }
    aoSalvar(v);
  };

  return (
    <CamadaFormulario
      aberta
      aoFechar={aoFechar}
      titulo={`Renomear turma de ${disciplina.codigo}`}
      largura="confirmacao"
      sujo={valor !== turma.turma}
      botoes={
        <>
          <Botao variante="secundario" larguraTotal={total} onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao tipo="submit" form="form-turma" larguraTotal={total}>
            Salvar
          </Botao>
        </>
      }
    >
      <form id="form-turma" className="mz-pilha" onSubmit={salvar} noValidate>
        <CampoTexto
          id="turma-nome"
          rotulo="Código da turma"
          valor={valor}
          aoMudar={(v) => {
            setValor(normalizarTurma(v));
            setErro(null);
          }}
          erro={erro ?? undefined}
          ajuda="Maiúsculas, até 20 caracteres."
          maxLength={TURMA_MAX}
          autoComplete="off"
        />
      </form>
    </CamadaFormulario>
  );
}
