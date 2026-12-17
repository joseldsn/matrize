"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type MouseEvent } from "react";

import { Icone, Selo } from "@/components/ds/base";
import { BarraAcao, Botao, BotaoIndisponivel, BotaoLink } from "@/components/ds/botao";
import { CamadaFormulario, Dialogo, DialogoConsequencia, Folha, useDesktop } from "@/components/ds/camadas";
import { CampoTexto } from "@/components/ds/campos";
import { CartaoLinha } from "@/components/ds/cartoes";
import { LinhaTempo } from "@/components/ds/linha-tempo";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { LinhaLista, Lista, Tabela } from "@/components/ds/listas";
import { MenuAcoes } from "@/components/ds/menu";
import { CabecalhoPagina, TituloSecao } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Aviso, Vazio } from "@/components/ds/retorno";
import { useToast } from "@/components/ds/toast";
import { cx, horas } from "@/components/ds/util";
import { comPontos } from "@/lib/contagem";
import { errosPorCampo } from "@/lib/formularios";
import { MENSAGENS, type CodigoMensagem } from "@/lib/mensagens";
import { hrefCom, trocarParametros } from "@/lib/parametros-url";
import { useAcaoComToast } from "@/lib/use-acao-com-toast";
import { useRecarregar } from "@/lib/use-recarregar";
import type { GrupoTempo } from "@/modules/auditoria/descricao";
import type {
  CursoDaInstituicao,
  DetalheDisciplinaExterna,
  DisciplinaDaInstituicao,
  InstituicaoDoCatalogo,
} from "@/modules/catalogo-externo/consultas";
import { codigoDaExterna, rotuloDaExterna } from "@/modules/catalogo-externo/codigo-externa";
import { cursoExternoEdicaoSchema } from "@/modules/catalogo-externo/schemas";
import {
  citacoesDaDisciplina,
  localDaInstituicao,
  metaDaDisciplinaExterna,
  motivoSemNovaDisciplina,
  motivoSemNovoCurso,
  nomeCurtoDaInstituicao,
  resumoDoCurso,
  textosDaAtivacao,
} from "@/modules/catalogo-externo/visao";

import { AcoesInstituicao } from "../acoes-instituicao";
import {
  definirAtivacaoCursoExternoAction,
  definirAtivacaoDisciplinaExternaAction,
  detalheDisciplinaExternaAction,
  salvarCursoExternoAction,
  type CampoCursoExterno,
  type ResultadoCursoExterno,
} from "../actions";

const LISTA = "/coordenacao/equivalencias/instituicoes";

const TRAVADA = "Fundamenta análise já decidida: carga horária e ementa não mudam, e o código só pode ser completado se estiver vazio.";

type Ativacao = { objeto: "curso" | "disciplina"; id: string; nome: string; ativo: boolean };

const MENSAGEM_ATIVACAO: Record<Ativacao["objeto"], { ativar: CodigoMensagem; inativar: CodigoMensagem }> = {
  curso: { ativar: "instituicao.curso-reativado", inativar: "instituicao.curso-inativado" },
  disciplina: { ativar: "instituicao.disciplina-reativada", inativar: "instituicao.disciplina-inativada" },
};

const metaDe = (d: DisciplinaDaInstituicao) => metaDaDisciplinaExterna({ periodo: d.periodo, ano: d.ano, temEmenta: d.temEmenta }) || undefined;

type Detalhe = DetalheDisciplinaExterna | null | "falhou";

export function TelaInstituicao({
  instituicao: inst,
  analises,
  historico,
  inicial,
}: {
  instituicao: InstituicaoDoCatalogo;
  analises: number;
  historico: GrupoTempo[];
  inicial: DetalheDisciplinaExterna | null;
}) {
  const params = useSearchParams();
  const desktop = useDesktop();
  const comToast = useAcaoComToast();
  const recarregar = useRecarregar();
  const { mostrar } = useToast();
  const id = useId();
  const base = `${LISTA}/${inst.id}`;
  const nome = nomeCurtoDaInstituicao(inst);
  const local = localDaInstituicao(inst.cidade, inst.estado);

  const porId = useMemo(
    () => new Map(inst.cursos.flatMap((c) => c.disciplinas.map((d) => [d.id, { d, c }] as const))),
    [inst.cursos],
  );

  const [escolhido, setEscolhido] = useState<string | undefined>(() => {
    const curso = params.get("curso");
    if (curso && inst.cursos.some((c) => c.id === curso)) return curso;
    const disciplina = params.get("disciplina");
    return (disciplina ? porId.get(disciplina)?.c.id : undefined) ?? inst.cursos[0]?.id;
  });
  const [abertos, setAbertos] = useState<ReadonlySet<string>>(() => new Set(escolhido ? [escolhido] : []));
  const cursoEscolhido = inst.cursos.find((c) => c.id === escolhido) ?? inst.cursos[0];

  const escolher = (cursoId: string) => {
    setEscolhido(cursoId);
    trocarParametros({ curso: cursoId });
  };
  const alternar = (cursoId: string) => {
    const abrir = !abertos.has(cursoId);
    setAbertos((atual) => {
      const novo = new Set(atual);
      if (abrir) novo.add(cursoId);
      else novo.delete(cursoId);
      return novo;
    });
    if (abrir) escolher(cursoId);
  };

  const abertaId = params.get("disciplina");
  const [detalhes, setDetalhes] = useState<Record<string, Detalhe>>(() => (inicial ? { [inicial.id]: inicial } : {}));
  const pedidos = useRef(new Set<string>(inicial ? [inicial.id] : []));
  useEffect(() => {
    if (!abertaId || !porId.has(abertaId) || pedidos.current.has(abertaId)) return;
    pedidos.current.add(abertaId);
    detalheDisciplinaExternaAction(abertaId)
      .then((d) => setDetalhes((atual) => ({ ...atual, [abertaId]: d })))
      .catch(() => {
        pedidos.current.delete(abertaId);
        setDetalhes((atual) => ({ ...atual, [abertaId]: "falhou" }));
      });
  }, [abertaId, porId]);

  const abertaPorNos = useRef(false);
  useEffect(() => {
    if (!abertaId) abertaPorNos.current = false;
  }, [abertaId]);
  const abrir = useCallback((disciplinaId: string) => {
    const atual = new URLSearchParams(window.location.search).get("disciplina");
    if (atual === disciplinaId) return;
    if (atual) trocarParametros({ disciplina: disciplinaId });
    else {
      abertaPorNos.current = true;
      trocarParametros({ disciplina: disciplinaId }, "push");
    }
  }, []);
  const fechar = useCallback(() => {
    if (abertaPorNos.current) {
      abertaPorNos.current = false;
      window.history.back();
    } else trocarParametros({ disciplina: null });
  }, []);
  const hrefDe = (disciplinaId: string) => hrefCom(base, params, { disciplina: disciplinaId });
  const abrirPeloLink = (disciplinaId: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    abrir(disciplinaId);
  };

  const [ativacao, setAtivacao] = useState<Ativacao | null>(null);
  const [ativacaoAberta, setAtivacaoAberta] = useState(false);
  const pedirAtivacao = (a: Ativacao) => {
    setAtivacao(a);
    setAtivacaoAberta(true);
  };
  const textosAtivacao = ativacao ? textosDaAtivacao(ativacao.objeto, ativacao.nome, !ativacao.ativo) : null;
  const confirmarAtivacao = () => {
    if (!ativacao) return undefined;
    const { objeto, id: alvo, ativo } = ativacao;
    const acao = objeto === "curso" ? definirAtivacaoCursoExternoAction : definirAtivacaoDisciplinaExternaAction;
    return comToast(() => acao(alvo, !ativo), MENSAGEM_ATIVACAO[objeto][ativo ? "inativar" : "ativar"]);
  };

  const [formCurso, setFormCurso] = useState<{ cursoId: string | null; aberto: boolean }>({ cursoId: null, aberto: false });
  const [valoresCurso, setValoresCurso] = useState<Record<CampoCursoExterno, string>>({ nome: "", grau: "" });
  const iniciaisCurso = useRef<Record<CampoCursoExterno, string>>({ nome: "", grau: "" });
  const [resultadoCurso, setResultadoCurso] = useState<ResultadoCursoExterno>({});
  const [salvandoCurso, setSalvandoCurso] = useState(false);
  const idFormCurso = `${id}-form-curso`;

  const abrirFormCurso = (c: CursoDaInstituicao | null) => {
    const valores = { nome: c?.nome ?? "", grau: c?.grau ?? "" };
    iniciaisCurso.current = valores;
    setValoresCurso(valores);
    setResultadoCurso({});
    setFormCurso({ cursoId: c?.id ?? null, aberto: true });
  };
  const fecharFormCurso = () => setFormCurso((f) => ({ ...f, aberto: false }));
  const salvarCurso = async () => {
    const validado = cursoExternoEdicaoSchema.safeParse(valoresCurso);
    if (!validado.success) {
      setResultadoCurso({ erros: errosPorCampo<CampoCursoExterno>(validado.error) });
      return;
    }
    setSalvandoCurso(true);
    try {
      const r = await salvarCursoExternoAction(inst.id, formCurso.cursoId, valoresCurso);
      setResultadoCurso(r);
      if (r.ok) {
        fecharFormCurso();
        mostrar({ texto: MENSAGENS[formCurso.cursoId ? "instituicao.curso-atualizado" : "instituicao.curso-criado"] });
        recarregar();
      }
    } catch {
      setResultadoCurso({ erro: "Não foi possível salvar. Tente de novo." });
    } finally {
      setSalvandoCurso(false);
    }
  };
  const errosCurso = resultadoCurso.erros ?? {};
  const mudarCurso = (campo: CampoCursoExterno) => (v: string) => setValoresCurso((x) => ({ ...x, [campo]: v }));

  const [historicoAberto, setHistoricoAberto] = useState(false);

  const menuInstituicao = <AcoesInstituicao id={inst.id} nome={nome} ativa={inst.ativa} aoHistorico={() => setHistoricoAberto(true)} />;
  const verAnalises =
    analises > 0 ? (
      <Link href={`/coordenacao/equivalencias/externas?instituicao=${inst.id}`} className="mz-link mz-link--alvo">
        Ver análises ({analises})
      </Link>
    ) : null;

  const menuDoCurso = (c: CursoDaInstituicao) => (
    <MenuAcoes
      titulo={c.nome}
      rotulo={`Ações de ${c.nome}`}
      itens={[
        { rotulo: "Renomear curso ou ajustar grau", icone: "pencil", aoSelecionar: () => abrirFormCurso(c) },
        c.ativo
          ? { rotulo: "Inativar", icone: "ban", aoSelecionar: () => pedirAtivacao({ objeto: "curso", id: c.id, nome: c.nome, ativo: true }) }
          : {
              rotulo: "Reativar",
              icone: "arrow-rotate-left",
              aoSelecionar: () => pedirAtivacao({ objeto: "curso", id: c.id, nome: c.nome, ativo: false }),
            },
      ]}
    />
  );

  const novoCurso = (onde: string) => {
    const motivo = motivoSemNovoCurso(inst.ativa);
    return motivo ? (
      <BotaoIndisponivel variante="secundario" icone="plus" tamanho="compacto" motivo={motivo} idMotivo={`${id}-${onde}-novo-curso`}>
        Novo curso
      </BotaoIndisponivel>
    ) : (
      <Botao variante="secundario" icone="plus" tamanho="compacto" onClick={() => abrirFormCurso(null)}>
        Novo curso
      </Botao>
    );
  };
  const novaDisciplina = (c: CursoDaInstituicao, onde: string) => {
    const motivo = motivoSemNovaDisciplina(inst.ativa, c.ativo);
    return motivo ? (
      <BotaoIndisponivel variante="secundario" icone="plus" tamanho="compacto" motivo={motivo} idMotivo={`${id}-${onde}-${c.id}`}>
        Disciplina neste curso
      </BotaoIndisponivel>
    ) : (
      <BotaoLink variante="secundario" icone="plus" tamanho="compacto" href={`${base}/disciplinas/nova?curso=${c.id}`}>
        Disciplina neste curso
      </BotaoLink>
    );
  };

  const aberta = abertaId ? porId.get(abertaId) : undefined;
  const detalhe = abertaId ? detalhes[abertaId] : undefined;
  const lida = detalhe && detalhe !== "falhou" ? detalhe : null;
  const conteudoFolha = aberta ? (
    <div className="mz-pilha">
      <div className="mz-disc-etiquetas">
        <Selo status={aberta.d.ativa ? "ativa" : "inativa"} forma="preenchido" />
        <span className="mz-texto-secundario">{horas(aberta.d.horas)}</span>
      </div>
      <div className="mz-oferta-dados">
        <p>{aberta.d.periodo ? `${aberta.d.periodo}º período` : "Período não informado"}</p>
        <p>{aberta.d.ano ? `Ano de referência ${aberta.d.ano}` : "Ano de referência não informado"}</p>
        <p>{citacoesDaDisciplina(aberta.d.analises)}</p>
      </div>
      {lida?.travada ? <Aviso tom="info" icone="lock" texto={TRAVADA} /> : null}
      <section className="mz-secao" aria-labelledby={`${id}-ementa`}>
        <TituloSecao id={`${id}-ementa`} titulo="Ementa" nivel={3} />
        {detalhe === undefined ? (
          <p className="mz-texto-secundario">Carregando a ementa.</p>
        ) : detalhe === "falhou" ? (
          <p className="mz-texto-secundario">Não foi possível carregar a ementa. Feche e abra de novo.</p>
        ) : detalhe?.ementa ? (
          <p className="mz-texto-ementa">{detalhe.ementa}</p>
        ) : (
          <p className="mz-texto-secundario">Não cadastrada.</p>
        )}
      </section>
    </div>
  ) : abertaId ? (
    <Vazio texto="Esta disciplina não está nesta instituição." detalhe="Confira o link ou escolha a disciplina na lista." />
  ) : null;
  const rodapeFolha = aberta ? (
    <BarraAcao>
      <Botao
        variante="secundario"
        icone={aberta.d.ativa ? "ban" : "arrow-rotate-left"}
        onClick={() => pedirAtivacao({ objeto: "disciplina", id: aberta.d.id, nome: rotuloDaExterna(aberta.d), ativo: aberta.d.ativa })}
      >
        {aberta.d.ativa ? "Inativar" : "Reativar"}
      </Botao>
      <BotaoLink icone="pencil" href={`${base}/disciplinas/${aberta.d.id}/editar`}>
        Editar
      </BotaoLink>
    </BarraAcao>
  ) : undefined;

  const semCursos = inst.cursos.length === 0;
  const historicoCompleto = historico.length ? (
    <LinhaTempo grupos={historico} nivel={3} />
  ) : (
    <p className="mz-texto-secundario">Sem registros.</p>
  );

  return (
    <>
      <BarraSuperior voltar={LISTA} titulo={nome} subtitulo={inst.sigla ? inst.nome : undefined} acoes={menuInstituicao}>
        {local ? <p className="mz-texto-secundario">{local}</p> : null}
        <div className="mz-fila mz-fila--folgada">
          <Selo status={inst.ativa ? "ativa" : "inativa"} forma="preenchido" />
          {verAnalises}
        </div>
        {inst.observacoes ? <p className="mz-texto-secundario mz-texto-livre">{inst.observacoes}</p> : null}
      </BarraSuperior>
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[{ rotulo: "Instituições externas", href: LISTA }, { rotulo: nome }]}
        titulo={nome}
        selo={inst.ativa ? "ativa" : "inativa"}
        contexto={comPontos([inst.sigla ? inst.nome : null, local])}
        acoes={
          <>
            {verAnalises}
            {menuInstituicao}
          </>
        }
      />
      <div className="mz-conteudo">
        {inst.observacoes ? <p className="mz-texto-secundario mz-texto-livre mz-so-desktop">{inst.observacoes}</p> : null}

        <div className="mz-so-celular mz-pilha">
          {semCursos ? (
            <Vazio texto="Nenhum curso cadastrado nesta instituição." detalhe="Adicione o curso para cadastrar as disciplinas." />
          ) : (
            <ul className="mz-lista" aria-label="Cursos da instituição">
              {inst.cursos.map((c) => {
                const aberto = abertos.has(c.id);
                const painel = `${id}-curso-${c.id}`;
                return (
                  <li key={c.id} className={cx(!c.ativo && "mz-curso--inativo")}>
                    <div className="mz-curso-cabeca">
                      <button type="button" className="mz-curso-alternar" aria-expanded={aberto} aria-controls={painel} onClick={() => alternar(c.id)}>
                        <span className="mz-curso-textos">
                          <span className="mz-curso-nome">{c.nome}</span>
                          <span className="mz-linha-meta">{resumoDoCurso(c.grau, c.disciplinas.length)}</span>
                        </span>
                        {c.ativo ? null : <Selo status="inativo" />}
                        <span className="mz-curso-chevron">
                          <Icone nome={aberto ? "chevron-down" : "chevron-right"} tamanho={20} />
                        </span>
                      </button>
                      {menuDoCurso(c)}
                    </div>
                    <div id={painel} hidden={!aberto}>
                      {c.disciplinas.length ? (
                        <ul className="mz-lista mz-lista--plena mz-curso-disciplinas" aria-label={`Disciplinas de ${c.nome}`}>
                          {c.disciplinas.map((d) => (
                            <li key={d.id}>
                              <CartaoLinha
                                codigo={codigoDaExterna(d.codigo)}
                                nome={d.nome}
                                horas={d.horas}
                                cor="slate"
                                meta={metaDe(d)}
                                inativa={!d.ativa}
                                href={hrefDe(d.id)}
                                scroll={false}
                                aoClicar={() => abrir(d.id)}
                                selecionada={abertaId === d.id}
                              />
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mz-curso-vazio">Nenhuma disciplina neste curso.</p>
                      )}
                      <div className="mz-curso-rodape">{novaDisciplina(c, "celular")}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div>{novoCurso("celular")}</div>
        </div>

        <div className="mz-so-desktop mz-instituicao-grade">
          <section className="mz-instituicao-coluna" aria-labelledby={`${id}-cursos`}>
            <TituloSecao id={`${id}-cursos`} titulo="Cursos" contagem={inst.cursos.length || undefined} />
            {semCursos ? (
              <p className="mz-texto-secundario">Nenhum curso cadastrado nesta instituição.</p>
            ) : (
              <Lista rotulo="Cursos da instituição">
                {inst.cursos.map((c) => (
                  <LinhaLista
                    key={c.id}
                    titulo={c.nome}
                    meta={resumoDoCurso(c.grau, c.disciplinas.length)}
                    inativa={!c.ativo}
                    selos={c.ativo ? null : <Selo status="inativo" />}
                    aoClicar={() => escolher(c.id)}
                    atual={c.id === cursoEscolhido?.id}
                    menu={menuDoCurso(c)}
                  />
                ))}
              </Lista>
            )}
            <div>{novoCurso("desktop")}</div>
          </section>
          <section className="mz-instituicao-coluna" aria-labelledby={`${id}-disciplinas`}>
            {cursoEscolhido ? (
              <>
                <div className="mz-instituicao-curso-cabeca">
                  <div className="mz-pilha mz-pilha--justa">
                    <h2 className="mz-titulo-secao-texto" id={`${id}-disciplinas`}>
                      {cursoEscolhido.nome}
                    </h2>
                    <p className="mz-texto-secundario">
                      {comPontos([resumoDoCurso(cursoEscolhido.grau, cursoEscolhido.disciplinas.length), cursoEscolhido.ativo ? null : "inativo"])}
                    </p>
                  </div>
                  {novaDisciplina(cursoEscolhido, "desktop")}
                </div>
                {cursoEscolhido.disciplinas.length ? (
                  <Tabela
                    rotulo={`Disciplinas de ${cursoEscolhido.nome}`}
                    colunas={[
                      { rotulo: "Código", largura: 96 },
                      { rotulo: "Nome" },
                      { rotulo: "Carga", largura: 64, alinhar: "right" },
                      { rotulo: "Período", largura: 80, visivelDesde: 1440 },
                      { rotulo: "Ano", largura: 64, visivelDesde: 1440 },
                      { rotulo: "Ementa", largura: 112 },
                      { rotulo: "Status", largura: 88 },
                      { rotulo: "Análises", largura: 80, alinhar: "right" },
                    ]}
                    linhas={cursoEscolhido.disciplinas.map((d) => ({
                      chave: d.id,
                      inativa: !d.ativa,
                      selecionada: abertaId === d.id,
                      celulas: [
                        <span key="codigo" className="mz-codigo">
                          {codigoDaExterna(d.codigo)}
                        </span>,
                        <Link key="nome" href={hrefDe(d.id)} scroll={false} onClick={abrirPeloLink(d.id)} className="mz-link mz-forte">
                          {d.nome}
                        </Link>,
                        horas(d.horas),
                        d.periodo ? `${d.periodo}º` : "",
                        d.ano ?? "",
                        d.temEmenta ? "Cadastrada" : "Sem ementa",
                        <Selo key="status" status={d.ativa ? "ativa" : "inativa"} />,
                        d.analises,
                      ],
                    }))}
                  />
                ) : (
                  <Vazio texto="Nenhuma disciplina neste curso." />
                )}
              </>
            ) : (
              <>
                <h2 className="mz-vh" id={`${id}-disciplinas`}>
                  Disciplinas
                </h2>
                <Vazio texto="Adicione o curso para cadastrar as disciplinas." />
              </>
            )}
          </section>
        </div>
      </div>

      <Folha
        aberta={Boolean(abertaId) && desktop !== null}
        aoFechar={fechar}
        titulo={aberta ? aberta.d.nome : "Disciplina externa"}
        subtitulo={aberta ? comPontos([codigoDaExterna(aberta.d.codigo), aberta.c.nome]) : undefined}
        rodape={rodapeFolha}
        historico={false}
      >
        {conteudoFolha}
      </Folha>
      <DialogoConsequencia
        aberta={ativacaoAberta && textosAtivacao !== null}
        aoFechar={() => setAtivacaoAberta(false)}
        titulo={textosAtivacao?.titulo ?? ""}
        consequencias={textosAtivacao?.consequencias}
        confirmar={textosAtivacao?.confirmar ?? ""}
        aoConfirmar={confirmarAtivacao}
      />
      <CamadaFormulario
        aberta={formCurso.aberto}
        aoFechar={() => !salvandoCurso && fecharFormCurso()}
        titulo={formCurso.cursoId ? "Editar curso" : "Novo curso"}
        largura="formulario"
        sujo={!salvandoCurso && JSON.stringify(valoresCurso) !== JSON.stringify(iniciaisCurso.current)}
        botoes={
          <>
            <Botao variante="secundario" onClick={fecharFormCurso} desabilitado={salvandoCurso}>
              Cancelar
            </Botao>
            <Botao tipo="submit" form={idFormCurso} carregando={salvandoCurso}>
              {formCurso.cursoId ? "Salvar" : "Adicionar curso"}
            </Botao>
          </>
        }
      >
        <form
          id={idFormCurso}
          className="mz-formulario"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void salvarCurso();
          }}
        >
          {resultadoCurso.erro ? <Aviso tom="perigo" titulo={resultadoCurso.erro} /> : null}
          <p className="mz-texto-secundario">{nome}</p>
          <CampoTexto
            rotulo="Nome do curso"
            valor={valoresCurso.nome}
            aoMudar={mudarCurso("nome")}
            erro={errosCurso.nome}
            maxLength={255}
            autoComplete="off"
          />
          <CampoTexto rotulo="Grau" opcional valor={valoresCurso.grau} aoMudar={mudarCurso("grau")} erro={errosCurso.grau} maxLength={60} />
        </form>
      </CamadaFormulario>
      {desktop ? (
        <Dialogo aberta={historicoAberto} aoFechar={() => setHistoricoAberto(false)} titulo="Histórico de alterações" largura="detalhe">
          {historicoCompleto}
        </Dialogo>
      ) : (
        <Folha aberta={historicoAberto} aoFechar={() => setHistoricoAberto(false)} titulo="Histórico de alterações" altura="cheia">
          {historicoCompleto}
        </Folha>
      )}
    </>
  );
}
