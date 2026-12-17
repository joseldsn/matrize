"use client";

import { useState } from "react";

import { AvisoSaida } from "@/components/ds/aviso-saida";
import { Selo } from "@/components/ds/base";
import { BarraAcao, Botao, BotaoLink } from "@/components/ds/botao";
import { useDesktop } from "@/components/ds/camadas";
import { CaixaMarcacao, CampoSelecao, CampoTexto } from "@/components/ds/campos";
import { CabecalhoTarefa, EnvioArquivo, PassosImportacao } from "@/components/ds/importacao";
import { CabecalhoGrupo, CelulaCodigo, Chip, LinhaChips, LinhaLista, Lista, SecaoRecolhivel, Tabela } from "@/components/ds/listas";
import { TituloSecao } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Aviso, Vazio } from "@/components/ds/retorno";
import { useToast } from "@/components/ds/toast";
import type { Tom } from "@/components/ds/util";
import { CelulaCarga } from "@/components/matriz/carga-disciplina";
import { comPontos, listaPorExtenso, plural } from "@/lib/contagem";
import { linhasDeHorario, ocupacaoDaOferta } from "@/modules/ofertas/visao";
import {
  contarTurmas,
  detalheDaDisciplina,
  filtrarTurmas,
  FILTROS_TURMAS,
  gruposDaMatriz,
  motivoSemImportacao,
  resumoDaMatriz,
  resumoDoPlano,
  ROTULO_FILTRO_TURMAS,
  ROTULO_NATUREZA,
  ROTULO_SITUACAO_TURMA,
  rotuloDoBotao,
  textoDaCarga,
  textoDasEquivalencias,
  textoDoLimiteSemestre,
  textoDoResultado,
  type FiltroTurmas,
} from "@/modules/importacao-sie/revisao";
import type { PreviaSie, ResultadoSie, SituacaoTurmaSie, TurmaPrevia } from "@/modules/importacao-sie/service";
import {
  descricaoAtualizarExistentes,
  linhasDaTurmaExistente,
  ROTULO_ATUALIZAR_EXISTENTES,
  textoForaDoRelatorio,
} from "@/modules/ofertas-importacao/sincronizar";

import { importarSieAction, previaSieAction } from "./actions";

const PASSOS = ["Arquivos", "Prévia", "Resultado"];
const TITULO = "Importar relatórios";
const LIMITE_TOTAL = 4 * 1024 * 1024;
const MAX_ARQUIVOS = 2;
const CURSO_NOVO = "novo";
const VOLTAR = "/admin/cursos";

const TOM_SITUACAO: Record<SituacaoTurmaSie, Tom> = {
  nova: "info",
  "ja-existe": "neutro",
  "sem-disciplina": "atencao",
  "sem-turma": "atencao",
};

const STATUS_MATRIZ: Record<string, string> = { RASCUNHO: "Em rascunho", PUBLICADA: "Publicada", ARQUIVADA: "Arquivada" };
const STATUS_PERIODO: Record<string, string> = { RASCUNHO: "em rascunho", PUBLICADO: "publicada", ARQUIVADO: "arquivada" };

type Recusa = { erro: string; oQueFazer?: string };

export interface UniversidadeOpcao {
  id: string;
  sigla: string;
  nome: string;
}

const semDado = (texto = "sem dado") => <span className="mz-texto-secundario">{texto}</span>;

export function AssistenteImportacaoSie({
  universidades,
  universidadeInicial,
}: {
  universidades: UniversidadeOpcao[];
  universidadeInicial: string | null;
}) {
  const toast = useToast();
  const desktop = useDesktop();
  const [passo, setPasso] = useState(1);
  const [universidadeId, setUniversidadeId] = useState(universidadeInicial ?? (universidades.length === 1 ? universidades[0]!.id : ""));
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [lendo, setLendo] = useState(false);
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const [previa, setPrevia] = useState<PreviaSie | null>(null);
  const [nomeMatriz, setNomeMatriz] = useState("");
  const [erroNome, setErroNome] = useState<string | undefined>();
  const [filtro, setFiltro] = useState<FiltroTurmas>("todas");
  const [atualizar, setAtualizar] = useState(false);
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [aplicando, setAplicando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoSie | null>(null);

  const escolher = (novos: File[]) => {
    setRecusa(null);
    setArquivos((atuais) => {
      const todos = [...atuais, ...novos];
      if (todos.length > MAX_ARQUIVOS)
        setRecusa({ erro: "Envie no máximo dois PDFs.", oQueFazer: "Um relatório de currículo e um de oferta, do mesmo curso." });
      return todos.slice(0, MAX_ARQUIVOS);
    });
  };
  const trocar = (i: number, f: File | null) => {
    if (!f) return;
    setRecusa(null);
    setArquivos((atuais) => atuais.map((a, j) => (j === i ? f : a)));
  };
  const remover = (i: number) => {
    setRecusa(null);
    setArquivos((atuais) => atuais.filter((_, j) => j !== i));
  };

  const ler = async (curso: string) => {
    const dados = new FormData();
    for (const a of arquivos) dados.append("arquivos", a);
    dados.set("universidadeId", universidadeId);
    dados.set("curso", curso);
    setLendo(true);
    try {
      const r = await previaSieAction(dados);
      if (!r.ok) {
        if (passo === 1) setRecusa({ erro: r.erro, oQueFazer: r.oQueFazer });
        else toast.mostrar({ texto: r.erro, erro: true });
        return;
      }
      setPrevia(r.previa);
      setNomeMatriz((atual) => (passo === 2 && atual.trim() ? atual : (r.previa.matriz?.nomeSugerido ?? "")));
      setErroNome(undefined);
      setFiltro("todas");
      setAtualizar(false);
      setPasso(2);
    } catch {
      const texto = "Não deu para ler os PDFs. Confira a conexão e tente de novo.";
      if (passo === 1) setRecusa({ erro: texto });
      else toast.mostrar({ texto, erro: true });
    } finally {
      setLendo(false);
    }
  };

  const continuar = () => {
    if (!universidadeId) {
      setRecusa({ erro: "Escolha a universidade." });
      return;
    }
    if (arquivos.length === 0) return;
    if (arquivos.reduce((n, a) => n + a.size, 0) > LIMITE_TOTAL) {
      setRecusa({
        erro: "Os arquivos passam de 4 MB juntos.",
        oQueFazer: "Envie os PDFs originais dos relatórios, sem digitalizar, ou um por vez.",
      });
      return;
    }
    void ler("");
  };

  const voltarAosArquivos = () => {
    setPasso(1);
    setPrevia(null);
  };

  const plano = previa?.plano ?? null;
  const curso = previa?.curso ?? null;
  const matriz = previa?.matriz ?? null;
  const horarios = previa?.horarios ?? null;
  const cursoNovo = curso?.escolha === CURSO_NOVO;
  const nomeDoCurso = cursoNovo ? (curso?.doRelatorio.nome ?? "") : (curso?.opcoes.find((c) => c.id === curso.escolha)?.nome ?? "");
  const turmasVisiveis = horarios ? filtrarTurmas(horarios.turmas, filtro) : [];
  const contagem = horarios ? contarTurmas(horarios.turmas) : null;
  const grupos = matriz && !matriz.existente ? gruposDaMatriz(matriz.disciplinas) : [];
  const semImportacao = plano ? motivoSemImportacao(plano, atualizar) : null;

  const aplicar = async () => {
    if (!previa || !plano || semImportacao) return;
    if (plano.criarMatriz && nomeMatriz.trim().length < 2) {
      setErroNome("Dê um nome à matriz, com ao menos 2 caracteres.");
      requestAnimationFrame(() => document.getElementById("importar-nome-matriz")?.focus());
      return;
    }
    const dados = new FormData();
    for (const a of arquivos) dados.append("arquivos", a);
    dados.set(
      "dados",
      JSON.stringify({
        universidadeId,
        curso: previa.curso.escolha,
        nomeMatriz: plano.criarMatriz ? nomeMatriz.trim() : undefined,
        atualizarExistentes: atualizar,
        assinatura: previa.assinatura,
      }),
    );
    setAplicando(true);
    try {
      const r = await importarSieAction(dados);
      if (!r.ok) {
        toast.mostrar({ texto: r.oQueFazer ? `${r.erro} ${r.oQueFazer}` : r.erro, erro: true });
        return;
      }
      setResultado(r.resultado);
      setPasso(3);
    } catch {
      toast.mostrar({ texto: "Não deu para importar. Confira a conexão e tente de novo.", erro: true });
    } finally {
      setAplicando(false);
    }
  };

  const alternarGrupo = (chave: string) =>
    setAbertos((atual) => {
      const novo = new Set(atual);
      if (novo.has(chave)) novo.delete(chave);
      else novo.add(chave);
      return novo;
    });

  const passos = <PassosImportacao atual={passo} passos={PASSOS} />;
  const cancelar = (
    <BotaoLink variante="terciario" href={VOLTAR}>
      Cancelar
    </BotaoLink>
  );

  const ajudaCurso = (() => {
    if (!curso) return undefined;
    const codigo = curso.doRelatorio.codigo;
    if (curso.como === "codigo") return `Achado pelo código ${codigo} do curso.`;
    if (curso.como === "nome") return "Achado pelo nome do curso.";
    if (curso.como === "ambiguo")
      return codigo ? `Mais de um curso casa com o código ${codigo}. Escolha um.` : "Mais de um curso casa com o nome. Escolha um.";
    if (curso.como === "nenhum" && cursoNovo) {
      return `Nenhum curso da ${previa?.universidade.sigla} tem ${codigo ? `o código ${codigo}` : "este nome"}: ele será criado.`;
    }
    if (curso.como === "nenhum" && !curso.podeCriar && curso.doRelatorio.nome) {
      return `Um curso inativo já usa o nome ${curso.doRelatorio.nome}. Reative-o em Cursos ou escolha outro.`;
    }
    return undefined;
  })();

  const codigoDiferente = (() => {
    const doCurso = curso?.opcoes.find((c) => c.id === curso.escolha)?.codigo?.toUpperCase();
    const doRelatorio = curso?.doRelatorio.codigo;
    return doCurso && doRelatorio && doCurso !== doRelatorio ? { doCurso, doRelatorio } : null;
  })();

  const lateral =
    previa && curso && plano ? (
      <aside className="mz-importar-lateral" aria-label="Destino da importação">
        <div className="mz-importar-lateral-conteudo">
          <CampoSelecao
            id="importar-curso"
            rotulo="Curso"
            valor={curso.escolha}
            aoMudar={(v) => {
              if (v !== curso.escolha) void ler(v);
            }}
            placeholder={curso.escolha ? null : "Escolha o curso"}
            opcoes={curso.podeCriar ? [{ valor: CURSO_NOVO, rotulo: `Criar o curso ${curso.doRelatorio.nome}` }] : []}
            grupos={[
              {
                rotulo: `Cursos da ${previa.universidade.sigla}`,
                opcoes: curso.opcoes.map((c) => ({ valor: c.id, rotulo: c.codigo ? `${c.nome} (${c.codigo})` : c.nome })),
              },
            ]}
            ajuda={ajudaCurso}
            bloqueado={lendo ? "Lendo os PDFs de novo." : null}
          />
          {cursoNovo ? (
            <p className="mz-texto-secundario">
              {comPontos([
                curso.doRelatorio.codigo ? `Código ${curso.doRelatorio.codigo}` : null,
                curso.doRelatorio.grau,
                curso.doRelatorio.turno,
                curso.doRelatorio.campus,
              ]) || "Sem código, grau, turno nem campus no relatório."}
            </p>
          ) : null}
          {codigoDiferente ? (
            <Aviso
              tom="atencao"
              texto={`O curso escolhido tem o código ${codigoDiferente.doCurso}, e o relatório é do ${codigoDiferente.doRelatorio}. Confira se é o mesmo curso.`}
            />
          ) : null}
          {cursoNovo ? (
            <Aviso tom="info" texto="Depois da importação, vincule a coordenação do curso em Coordenações." />
          ) : curso.escolha && curso.coordenacao.length === 0 ? (
            <Aviso
              tom="atencao"
              texto="O curso não tem coordenação ativa. Vincule uma para conferir e publicar o que entrar."
              acao={
                <BotaoLink variante="secundario" tamanho="compacto" href="/admin/coordenacoes/nova">
                  Vincular coordenação
                </BotaoLink>
              }
            />
          ) : curso.escolha ? (
            <p className="mz-texto">Coordenação: {listaPorExtenso(curso.coordenacao)}</p>
          ) : null}
          {plano.criarMatriz ? (
            <CampoTexto
              id="importar-nome-matriz"
              rotulo="Nome da matriz"
              valor={nomeMatriz}
              aoMudar={(v) => {
                setNomeMatriz(v);
                setErroNome(undefined);
              }}
              erro={erroNome}
              ajuda={matriz?.nomeSugerido === nomeMatriz.trim() ? "Sugerido pela versão do currículo." : undefined}
              maxLength={255}
            />
          ) : null}
          <Lista rotulo="Arquivos lidos">
            {matriz ? <LinhaLista icone="file-lines" titulo={matriz.arquivo} meta={`Currículo ${matriz.versao ?? "sem versão"}`} /> : null}
            {horarios ? (
              <LinhaLista
                icone="file-lines"
                titulo={horarios.arquivo}
                meta={comPontos([
                  `Oferta ${horarios.nome || "sem semestre"}`,
                  horarios.dataRelatorio ? `de ${horarios.dataRelatorio}` : null,
                ])}
              />
            ) : null}
          </Lista>
        </div>
      </aside>
    ) : null;

  const linhaDisciplina = (d: (typeof grupos)[number]["disciplinas"][number]) => (
    <LinhaLista
      key={d.codigo}
      codigo={d.codigo}
      titulo={d.nome}
      meta={detalheDaDisciplina(d)}
      meta2={
        d.natureza !== "OBRIGATORIA" && d.natureza !== "OPTATIVA" ? (
          <Selo rotulo={ROTULO_NATUREZA[d.natureza]} tom="neutro" prefixo="Natureza: " />
        ) : undefined
      }
    />
  );

  const secaoMatriz = (
    <section className="mz-secao" aria-labelledby="secao-matriz">
      <TituloSecao titulo="Matriz curricular" id="secao-matriz" />
      {!matriz ? (
        <Aviso tom="info" texto="Sem relatório de currículo: a matriz não muda." />
      ) : matriz.existente ? (
        <>
          <Aviso
            tom="info"
            titulo={`A matriz ${matriz.existente.nome} já existe neste curso.`}
            texto={`${STATUS_MATRIZ[matriz.existente.status] ?? matriz.existente.status}, com ${plural(matriz.existente.qtdeDisciplinas, "disciplina", "disciplinas")}. Disciplinas e pré-requisitos não mudam${horarios ? ": os horários entram nas disciplinas dela" : ""}.`}
          />
          <p className="mz-texto-secundario">{textoDasEquivalencias(matriz)}</p>
        </>
      ) : matriz.impedimentos.length ? (
        <Aviso tom="perigo" titulo="A matriz não pode ser criada com este relatório." texto={matriz.impedimentos.join(" ")} />
      ) : !curso?.escolha ? (
        <Aviso tom="atencao" texto="Escolha o curso para conferir se a matriz já existe." />
      ) : (
        <>
          <p className="mz-texto">
            Matriz nova, em rascunho e pendente de conferência: currículo {matriz.versao}
            {matriz.situacaoVersao ? ` (${matriz.situacaoVersao.toLowerCase()})` : ""}, {resumoDaMatriz(matriz)}.
          </p>
          {textoDaCarga(matriz.carga) ? <p className="mz-texto-secundario">Carga exigida: {textoDaCarga(matriz.carga)}.</p> : null}
          {textoDoLimiteSemestre(matriz.chMaximaSemestre) ? (
            <p className="mz-texto-secundario">{textoDoLimiteSemestre(matriz.chMaximaSemestre)}</p>
          ) : null}
          <p className="mz-texto-secundario">{textoDasEquivalencias(matriz)}</p>
          {matriz.avisos.length ? (
            <SecaoRecolhivel
              id="avisos-matriz"
              titulo="Avisos da leitura"
              contagem={plural(matriz.avisos.length, "aviso", "avisos")}
              aberta={abertos.has("avisos")}
              aoAlternar={() => alternarGrupo("avisos")}
            >
              <div className="mz-pilha mz-pilha--justa">
                {matriz.avisos.map((a) => (
                  <p key={a} className="mz-texto-secundario">
                    {a}
                  </p>
                ))}
              </div>
            </SecaoRecolhivel>
          ) : null}
          <div className="mz-so-celular">
            {grupos.map((g) => (
              <section key={g.chave} aria-labelledby={`matriz-${g.chave}`}>
                <CabecalhoGrupo id={`matriz-${g.chave}`} titulo={g.titulo} totais={g.totais} nivel={3} />
                <Lista rotulo={g.titulo}>{g.disciplinas.map(linhaDisciplina)}</Lista>
              </section>
            ))}
          </div>
          <div className="mz-so-desktop">
            <Tabela
              rotulo="Disciplinas lidas no relatório, por período"
              densa
              colunas={[
                { rotulo: "Código", largura: 140 },
                { rotulo: "Disciplina" },
                { rotulo: "Carga", largura: 120, alinhar: "right" },
                { rotulo: "Unidade", largura: 96 },
                { rotulo: "Pré-requisitos" },
              ]}
              grupos={grupos.map((g) => ({
                chave: g.chave,
                titulo: g.titulo,
                celulas: [
                  <span key="t" className="mz-tabela-grupo-totais">
                    {g.totais}
                  </span>,
                  null,
                  null,
                  null,
                ],
                linhas: g.disciplinas.map((d) => ({
                  chave: d.codigo,
                  celulas: [
                    <CelulaCodigo key="c" codigo={d.codigo} />,
                    <span key="n">
                      {d.nome}
                      {d.natureza !== "OBRIGATORIA" && d.natureza !== "OPTATIVA" ? (
                        <>
                          {" "}
                          <Selo rotulo={ROTULO_NATUREZA[d.natureza]} tom="neutro" prefixo="Natureza: " />
                        </>
                      ) : null}
                    </span>,
                    <CelulaCarga key="h" d={d} />,
                    d.unidade ?? semDado(),
                    d.preRequisitos.length || d.requisitoTexto
                      ? comPontos([d.preRequisitos.length ? d.preRequisitos.join(", ") : null, d.requisitoTexto])
                      : semDado("nenhum"),
                  ],
                })),
              }))}
            />
          </div>
        </>
      )}
    </section>
  );

  const textoTurma = (t: TurmaPrevia) => {
    const aulas = linhasDeHorario(t.horarios).join(", ");
    const ocupacao = ocupacaoDaOferta(t.vagas, t.vagasOcupadas);
    return comPontos([
      t.turma ? `Turma ${t.turma}` : "Sem código de turma",
      aulas || "sem horário",
      t.sala ? `Sala ${t.sala}` : null,
      ocupacao?.texto,
      t.docentes,
    ]);
  };

  const selosTurma = (t: TurmaPrevia) => (
    <>
      <Selo rotulo={ROTULO_SITUACAO_TURMA[t.situacao]} tom={TOM_SITUACAO[t.situacao]} prefixo="Situação: " />
      {t.mudancas.length ? (
        <>
          {" "}
          <Selo rotulo="Com mudanças" tom="atencao" />
        </>
      ) : null}
    </>
  );

  const mudancasDaTurma = (t: TurmaPrevia) =>
    linhasDaTurmaExistente(t.mudancas, t.alunosNaSemana).map((l) => (
      <span key={l} className="mz-celula-sub">
        {l}
      </span>
    ));
  const foraDoRelatorio = horarios ? textoForaDoRelatorio(horarios.foraDoRelatorio) : null;

  const secaoHorarios = (
    <section className="mz-secao" aria-labelledby="secao-horarios">
      <TituloSecao titulo={horarios?.nome ? `Horários de ${horarios.nome}` : "Horários"} id="secao-horarios" />
      {!horarios ? (
        <Aviso
          tom="info"
          titulo="Os PDFs enviados não trazem horários nem salas."
          texto="Para importar os horários do semestre, envie também o relatório Oferta de Disciplinas UFU (por Curso), o 11.02.03.99.02."
        />
      ) : (
        <>
          {horarios.existente?.status === "ARQUIVADO" ? (
            <Aviso tom="perigo" titulo={`A oferta ${horarios.existente.nome} está arquivada e não recebe turmas.`} />
          ) : horarios.existente ? (
            <>
              <Aviso
                tom="info"
                texto={`A oferta ${horarios.existente.nome} já existe (${STATUS_PERIODO[horarios.existente.status] ?? horarios.existente.status}, ${plural(horarios.existente.qtdeOfertas, "turma", "turmas")}): ${plano?.turmasComMudanca ? "as turmas que faltam entram." : "só as turmas que faltam entram."}`}
              />
              {plano?.turmasComMudanca ? (
                <CaixaMarcacao
                  rotulo={ROTULO_ATUALIZAR_EXISTENTES}
                  descricao={descricaoAtualizarExistentes(plano.turmasComMudanca)}
                  marcada={atualizar}
                  aoMudar={setAtualizar}
                />
              ) : null}
              {foraDoRelatorio ? <Aviso tom="atencao" texto={foraDoRelatorio} /> : null}
            </>
          ) : horarios.ano !== null && horarios.semestre !== null && curso?.escolha ? (
            <p className="mz-texto">
              Oferta nova, em rascunho e pendente de conferência:{" "}
              {comPontos([horarios.nome, horarios.campus, horarios.dataRelatorio ? `relatório de ${horarios.dataRelatorio}` : null])}.
            </p>
          ) : null}
          {horarios.ano === null || horarios.semestre === null ? (
            <Aviso tom="perigo" texto="O relatório de oferta não diz o semestre das turmas." />
          ) : null}
          {horarios.avisos.length ? <Aviso tom="atencao" titulo="Avisos da leitura" texto={horarios.avisos.join(" ")} /> : null}
          {contagem && contagem.fora > 0 ? (
            <p className="mz-texto-secundario">
              {plural(contagem.fora, "turma fica", "turmas ficam")} de fora: a disciplina não está em nenhuma matriz do curso, ou a turma
              não tem código.
              {contagem.fora === contagem.todas && !matriz ? " Envie também o relatório de currículo para criar a matriz do curso." : ""}
            </p>
          ) : null}
          {contagem ? (
            <LinhaChips rotulo="Filtrar turmas lidas" chaveAtivo={filtro}>
              {FILTROS_TURMAS.filter((f) => f === "todas" || contagem[f] > 0).map((f) => (
                <Chip
                  key={f}
                  rotulo={ROTULO_FILTRO_TURMAS[f]}
                  contagem={contagem[f]}
                  selecionado={filtro === f}
                  aoClicar={() => setFiltro(f)}
                />
              ))}
            </LinhaChips>
          ) : null}
          {turmasVisiveis.length === 0 ? (
            <Vazio texto="Nenhuma turma neste filtro." />
          ) : (
            <>
              <div className="mz-so-celular">
                <Lista rotulo="Turmas lidas no relatório">
                  {turmasVisiveis.map((t) => (
                    <LinhaLista
                      key={t.chave}
                      codigo={t.codigo}
                      titulo={t.nome}
                      meta={textoTurma(t)}
                      meta2={
                        <>
                          {selosTurma(t)}
                          {t.matriz ? ` Matriz ${t.matriz}` : null}
                          {mudancasDaTurma(t)}
                        </>
                      }
                    />
                  ))}
                </Lista>
              </div>
              <div className="mz-so-desktop">
                <Tabela
                  rotulo="Turmas lidas no relatório"
                  densa
                  colunas={[
                    { rotulo: "Código", largura: 132 },
                    { rotulo: "Disciplina" },
                    { rotulo: "Turma", largura: 96 },
                    { rotulo: "Horários", largura: 200 },
                    { rotulo: "Sala", largura: 112 },
                    { rotulo: "Docente", visivelDesde: 1440 },
                    { rotulo: "Situação", largura: 160 },
                  ]}
                  linhas={turmasVisiveis.map((t) => {
                    const aulas = linhasDeHorario(t.horarios);
                    return {
                      chave: t.chave,
                      inativa: t.situacao !== "nova" && !(atualizar && t.mudancas.length > 0),
                      celulas: [
                        <CelulaCodigo key="c" codigo={t.codigo} />,
                        <span key="n">
                          {t.nome}
                          {t.matriz ? <span className="mz-celula-sub">{t.matriz}</span> : null}
                          {mudancasDaTurma(t)}
                        </span>,
                        t.turma ? <span className="mz-mono">{t.turma}</span> : semDado("sem turma"),
                        aulas.length ? (
                          <span key="h" className="mz-mono">
                            {aulas.map((l) => (
                              <span key={l} style={{ display: "block", whiteSpace: "nowrap" }}>
                                {l}
                              </span>
                            ))}
                          </span>
                        ) : (
                          semDado("sem horário")
                        ),
                        t.sala ?? semDado(),
                        t.docentes ?? semDado(),
                        selosTurma(t),
                      ],
                    };
                  })}
                />
              </div>
            </>
          )}
        </>
      )}
    </section>
  );

  const resumoBarra = lendo
    ? "Lendo os PDFs de novo para o curso escolhido."
    : plano
      ? (semImportacao ??
        resumoDoPlano(
          plano,
          {
            curso: nomeDoCurso,
            matriz: nomeMatriz.trim() || (matriz?.nomeSugerido ?? ""),
            periodo: horarios?.nome ?? "",
          },
          atualizar,
        ))
      : undefined;
  const textoFinal = resultado ? textoDoResultado(resultado) : null;

  return (
    <>
      <BarraSuperior titulo={TITULO} fechar={passo === 2 ? undefined : VOLTAR} aoVoltar={passo === 2 ? voltarAosArquivos : undefined}>
        {passos}
      </BarraSuperior>
      <div className="mz-tarefa">
        <CabecalhoTarefa
          titulo={TITULO}
          passos={passos}
          acoes={
            passo === 2 ? (
              <>
                <Botao variante="secundario" icone="arrow-left" onClick={voltarAosArquivos}>
                  Voltar
                </Botao>
                {cancelar}
              </>
            ) : passo === 1 ? (
              cancelar
            ) : (
              <BotaoLink variante="terciario" href={VOLTAR}>
                Fechar
              </BotaoLink>
            )
          }
        />

        {passo === 1 ? (
          <>
            <div className="mz-conteudo" style={{ gap: 20 }}>
              <p className="mz-texto">
                Envie os relatórios da UFU em PDF. O Currículo dos Cursos (11.02.01.99.13) cria a matriz do curso. A Oferta de Disciplinas
                UFU por Curso (11.02.03.99.02) traz as turmas, os horários e as salas do semestre. Pode enviar um ou os dois.
              </p>
              {universidades.length === 0 ? (
                <Aviso
                  tom="atencao"
                  texto="Cadastre ou ative uma universidade antes de importar."
                  acao={
                    <BotaoLink variante="secundario" tamanho="compacto" href="/admin/universidades">
                      Ir para Universidades
                    </BotaoLink>
                  }
                />
              ) : (
                <CampoSelecao
                  id="importar-universidade"
                  rotulo="Universidade"
                  valor={universidadeId}
                  aoMudar={(v) => {
                    setUniversidadeId(v);
                    setRecusa(null);
                  }}
                  placeholder={universidadeId ? null : "Escolha a universidade"}
                  opcoes={universidades.map((u) => ({ valor: u.id, rotulo: `${u.sigla} · ${u.nome}` }))}
                  largura={480}
                />
              )}
              {arquivos.map((a, i) => (
                <EnvioArquivo
                  key={`${a.name}-${i}`}
                  arquivo={a}
                  lendo={lendo}
                  aoEscolher={(f) => trocar(i, f)}
                  aoRemover={() => remover(i)}
                />
              ))}
              {arquivos.length < MAX_ARQUIVOS ? (
                <EnvioArquivo
                  lendo={lendo}
                  area={desktop === true}
                  rotulo={arquivos.length ? "Adicionar outro PDF" : "Escolher PDFs"}
                  ajuda={
                    arquivos.length
                      ? "Opcional: o outro relatório do mesmo curso."
                      : "Até dois PDFs, 4 MB juntos, com texto selecionável e sem senha."
                  }
                  aoEscolher={(f) => f && escolher([f])}
                  aoEscolherVarios={escolher}
                />
              ) : null}
              {recusa ? <Aviso tom="perigo" titulo={recusa.erro} texto={recusa.oQueFazer} /> : null}
            </div>
            <BarraAcao fixa resumo={arquivos.length ? undefined : "Escolha ao menos um PDF para continuar."}>
              <Botao
                variante="primario"
                onClick={continuar}
                carregando={lendo}
                desabilitado={arquivos.length === 0 || universidades.length === 0}
              >
                Continuar
              </Botao>
            </BarraAcao>
          </>
        ) : null}

        {passo === 2 && previa && plano ? (
          <>
            <div className="mz-importar-destino">
              {lateral}
              <div className="mz-importar-tabela mz-conteudo">
                {secaoMatriz}
                {secaoHorarios}
              </div>
            </div>
            <BarraAcao fixa resumo={resumoBarra ?? undefined}>
              <Botao variante="primario" onClick={aplicar} carregando={aplicando} desabilitado={Boolean(semImportacao) || lendo}>
                {rotuloDoBotao(plano, atualizar)}
              </Botao>
            </BarraAcao>
            <AvisoSaida sujo={!aplicando && !plano.nadaAFazer} />
          </>
        ) : null}

        {passo === 3 && resultado && textoFinal ? (
          <>
            <div className="mz-conteudo" style={{ gap: 20 }}>
              <Aviso
                tom="sucesso"
                titulo={textoFinal.titulo}
                texto={textoFinal.texto}
                acao={
                  resultado.matriz || resultado.periodo ? (
                    <div className="mz-fila">
                      {resultado.matriz ? (
                        <BotaoLink variante="secundario" tamanho="compacto" href={`/admin/matrizes/${resultado.matriz.id}`}>
                          Ver matriz
                        </BotaoLink>
                      ) : null}
                      {resultado.periodo ? (
                        <BotaoLink variante="secundario" tamanho="compacto" href={`/admin/periodos/${resultado.periodo.id}`}>
                          Ver oferta
                        </BotaoLink>
                      ) : null}
                    </div>
                  ) : undefined
                }
              />
              <Aviso
                tom="info"
                titulo="Pendente de conferência"
                texto={
                  resultado.matriz && resultado.periodo
                    ? "A coordenação do curso confere a matriz e a oferta, publica a matriz e depois a oferta."
                    : resultado.matriz
                      ? "A coordenação do curso confere a matriz e a publica."
                      : "A coordenação do curso confere as turmas na tela da oferta e a publica."
                }
              />
            </div>
            <BarraAcao fixa>
              <Botao
                variante="secundario"
                onClick={() => {
                  setArquivos([]);
                  setPrevia(null);
                  setResultado(null);
                  setPasso(1);
                }}
              >
                Importar outros
              </Botao>
              <BotaoLink variante="primario" href={`/admin/cursos/${resultado.cursoId}`}>
                Abrir curso
              </BotaoLink>
            </BarraAcao>
          </>
        ) : null}
      </div>
    </>
  );
}
