"use client";

import { useSearchParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";

import { Agenda, ItemConflito, type BlocoAgenda } from "@/components/ds/agenda";
import { Etiqueta, Selo } from "@/components/ds/base";
import { BarraAcao, Botao, BotaoLink } from "@/components/ds/botao";
import { BuscaAdiada } from "@/components/ds/busca-adiada";
import { BotaoFlutuante } from "@/components/ds/botao-flutuante";
import { DialogoConsequencia, Folha, PainelLateral, useFaixa } from "@/components/ds/camadas";
import { CaixaMarcacao, CampoSelecao } from "@/components/ds/campos";
import { CartaoOferta } from "@/components/ds/cartoes";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { CabecalhoGrupo, CelulaCodigo, Chip, LinhaChips, LinhaLista, Lista, Tabela } from "@/components/ds/listas";
import { MenuAcoes, type ItemMenu } from "@/components/ds/menu";
import { Abas, CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Aviso, FaixaEstado, Vazio } from "@/components/ds/retorno";
import { useToast } from "@/components/ds/toast";
import { horasDaGrade, type Dia } from "@/components/ds/util";
import type { ConflitoRecurso } from "@/lib/conflito-recurso";
import { comPontos, plural } from "@/lib/contagem";
import { dataCurta } from "@/lib/datas";
import { hrefCom, trocarParametros } from "@/lib/parametros-url";
import { DIA_SEMANA_CURTO } from "@/lib/rotulos";
import { useAcaoComToast } from "@/lib/use-acao-com-toast";
import type { FilaDaOferta } from "@/modules/fila-espera/consultas";
import { avisoDaListaDaCoordenacao, FILA_DA_OFERTA_VAZIA, quantidadeNaFila } from "@/modules/fila-espera/visao";
import {
  agruparConflitos,
  agruparOfertas,
  conflitosDaOferta,
  consequenciasDesativarOferta,
  filtrarOfertas,
  FILTROS_MODALIDADE,
  fraseDoConflito,
  janelasPorExtenso,
  linhasDeHorario,
  marcaDeConflito,
  ocupacaoDaOferta,
  ocupacaoPorExtenso,
  ofertasDaSemana,
  ofertasEmConflito,
  opcoesDaSemana,
  ROTULO_MODALIDADE,
  type FiltroModalidade,
  type FiltroSemana,
} from "@/modules/ofertas/visao";
import type { OfertaDaCoordenacao, PeriodoDaCoordenacao } from "@/modules/periodos/consultas";
import { textoDaFaixaPeriodo, totaisDoPeriodo } from "@/modules/periodos/lista";

import { conferirPeriodoAction } from "../actions";
import { acoesDoPeriodo, DialogosPeriodo, itensDoPeriodo, lerAcaoPeriodo, type AcaoPeriodo } from "../ciclo-periodo";
import { SELO_DO_PERIODO } from "../selo";
import { FilaNaGaveta } from "./fila-da-turma";
import { alternarOfertaAction } from "./ofertas/actions";

type Oferta = OfertaDaCoordenacao;
type Aba = "ofertas" | "conflitos" | "semana" | "fila";

const lerAba = (v: string | null): Aba => (v === "conflitos" || v === "semana" || v === "fila" ? v : "ofertas");

export interface LeituraPeriodo {
  lista: string;
  faixa?: ReactNode;
}

const SEM_FILTRO_SEMANA: FiltroSemana = { periodo: "", sala: "", professor: "" };

function linhaDaMatriz(o: Oferta) {
  const periodo = o.disciplina.optativa || o.disciplina.periodoRecomendado <= 0 ? "Optativa" : `${o.disciplina.periodoRecomendado}º período`;
  if (!o.matrizNome) return periodo;
  const matriz = /^matriz\b/i.test(o.matrizNome) ? o.matrizNome : `Matriz ${o.matrizNome}`;
  return `${matriz} · ${periodo}`;
}

const rotuloOferta = (o: Oferta) => `${o.disciplina.codigo} · Turma ${o.turma}`;

const semDado = <span className="mz-texto-secundario mz-nowrap">sem dado</span>;

/** Deixa a sala, como "Bloco 1B-101", quebrar entre as palavras e nunca no hífen. */
const semQuebraNoHifen = (texto: string) =>
  texto.split(" ").map((p, i) => (
    <Fragment key={i}>
      {i ? " " : null}
      <span className="mz-nowrap">{p}</span>
    </Fragment>
  ));

export function TelaPeriodo({
  periodo,
  ofertas,
  conflitos,
  filas,
  leitura,
}: {
  periodo: PeriodoDaCoordenacao;
  ofertas: Oferta[];
  conflitos: ConflitoRecurso[];
  /**
   * Filas com nome e email dos alunos (filasDaOferta). Só a página da coordenação passa este dado, e
   * sem ele a aba da fila não aparece.
   */
  filas?: FilaDaOferta[];
  leitura?: LeituraPeriodo;
}) {
  const params = useSearchParams();
  const faixa = useFaixa();
  const comToast = useAcaoComToast();
  const { mostrar } = useToast();
  const lista = leitura?.lista ?? "/coordenacao/horarios";
  const base = `${lista}/${periodo.id}`;
  const rascunho = periodo.status === "RASCUNHO";
  const arquivado = periodo.status === "ARQUIVADO";
  const editavel = !arquivado && !leitura;
  const ciclo = useMemo(() => ({ id: periodo.id, nome: periodo.nome, status: periodo.status }), [periodo.id, periodo.nome, periodo.status]);

  const [acao, setAcao] = useState<AcaoPeriodo | null>(null);
  useEffect(() => {
    const busca = new URLSearchParams(window.location.search);
    if (leitura || !busca.has("acao")) return;
    const pedida = lerAcaoPeriodo(busca.get("acao"));
    trocarParametros({ acao: null });
    if (!pedida) return;
    const pode = acoesDoPeriodo(ciclo);
    const permitida = pedida === "publicar" ? pode.publicar : pedida === "arquivar" ? pode.arquivar : true;
    if (permitida) setAcao(pedida);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const comFila = filas !== undefined && !leitura;
  const pedida = lerAba(params.get("aba"));
  const aba: Aba = pedida === "fila" && !comFila ? "ofertas" : pedida;
  const param = params.get("oferta");
  const porId = useMemo(() => new Map(ofertas.map((o) => [o.id, o])), [ofertas]);
  const aberta = param ? (porId.get(param) ?? null) : null;

  const hrefDe = useCallback((id: string) => hrefCom(base, params, { oferta: id }), [base, params]);
  const hrefAba = (a: Aba) => hrefCom(base, params, { aba: a === "ofertas" ? null : a, oferta: null });

  const abertaPorNos = useRef(false);
  useEffect(() => {
    if (!param) abertaPorNos.current = false;
  }, [param]);
  const abrir = (id: string) => {
    const atual = new URLSearchParams(window.location.search).get("oferta");
    if (atual === id) return;
    if (atual) {
      trocarParametros({ oferta: id });
    } else {
      abertaPorNos.current = true;
      trocarParametros({ oferta: id }, "push");
    }
  };
  const fechar = useCallback(() => {
    if (abertaPorNos.current) {
      abertaPorNos.current = false;
      window.history.back();
    } else {
      // A folha veio de um link de fora, e voltar no histórico sairia do app, então só limpa o parâmetro.
      trocarParametros({ oferta: null });
    }
  }, []);
  const abrirPeloLink = (id: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    abrir(id);
  };

  const conflitosAtivos = useMemo(() => (arquivado ? [] : conflitos), [arquivado, conflitos]);
  const emConflito = useMemo(() => ofertasEmConflito(conflitosAtivos), [conflitosAtivos]);
  const codigoDe = useCallback((id: string) => porId.get(id)?.disciplina.codigo ?? "outra turma", [porId]);
  const marcaDe = (o: Oferta) => marcaDeConflito(conflitosDaOferta(o.id, conflitosAtivos), codigoDe);

  const [desativar, setDesativar] = useState<{ oferta: Oferta; aberto: boolean } | null>(null);
  const alternar = async (o: Oferta) => {
    if (o.ativa) {
      setDesativar({ oferta: o, aberto: true });
      return;
    }
    const r = await comToast(() => alternarOfertaAction(o.id), "oferta.ativada");
    if (r?.erro) mostrar({ texto: r.erro, erro: true });
  };
  const itensDaOferta = (o: Oferta): ItemMenu[] => [
    { rotulo: "Editar turma", icone: "pencil", href: `${base}/ofertas/${o.id}` },
    o.ativa
      ? { rotulo: "Desativar turma", icone: "ban", aoSelecionar: () => void alternar(o) }
      : { rotulo: "Ativar turma", icone: "circle-check", aoSelecionar: () => void alternar(o) },
  ];

  const [busca, setBusca] = useState("");
  const [modalidade, setModalidade] = useState<FiltroModalidade>("todas");
  const [inativas, setInativas] = useState(true);
  const [filtroSemana, setFiltroSemana] = useState<FiltroSemana>(SEM_FILTRO_SEMANA);
  const gruposCelular = agruparOfertas(filtrarOfertas(ofertas, { busca, modalidade }));
  const gruposDesktop = agruparOfertas(filtrarOfertas(ofertas, { busca, modalidade, inativas }));
  const limparFiltros = () => {
    setBusca("");
    setModalidade("todas");
    setInativas(true);
  };
  const vazioFiltro = (
    <Vazio
      texto={busca.trim() ? `Nenhuma turma com "${busca.trim()}".` : "Nenhuma turma com esses filtros."}
      acoes={
        <Botao variante="secundario" onClick={limparFiltros}>
          {busca.trim() && modalidade === "todas" && inativas ? "Limpar busca" : "Limpar filtros"}
        </Botao>
      }
    />
  );

  const totais = totaisDoPeriodo(periodo.ofertas, periodo.ofertasAtivas);
  const selo = SELO_DO_PERIODO[periodo.status];
  const textoFaixa = textoDaFaixaPeriodo(periodo);
  const faixaEstado = textoFaixa ? (
    <FaixaEstado
      tom={rascunho ? "atencao" : "neutro"}
      icone={rascunho ? "pencil" : "box-archive"}
      acao={
        rascunho && !leitura ? (
          <span className="mz-so-celular">
            <Botao variante="secundario" tamanho="compacto" onClick={() => setAcao("publicar")}>
              Publicar
            </Botao>
          </span>
        ) : undefined
      }
    >
      {textoFaixa}
    </FaixaEstado>
  ) : null;

  const [conferindo, setConferindo] = useState(false);
  const { proveniencia } = periodo;
  const faixaProveniencia =
    proveniencia.status === "PENDENTE_CONFERENCIA" && !arquivado ? (
      <FaixaEstado
        tom="info"
        icone="file-lines"
        acao={
          leitura ? undefined : (
            <Botao
              variante="terciario"
              tamanho="compacto"
              carregando={conferindo}
              onClick={async () => {
                setConferindo(true);
                const r = await comToast(() => conferirPeriodoAction(periodo.id), "periodo.conferido");
                if (r?.erro) mostrar({ texto: r.erro, erro: true });
                setConferindo(false);
              }}
            >
              Marcar como conferida
            </Botao>
          )
        }
      >
        {`Turmas importadas${proveniencia.fonteDocumento ? ` de ${proveniencia.fonteDocumento}` : ""}${
          proveniencia.coletadoEm ? ` em ${dataCurta(proveniencia.coletadoEm)}` : ""
        }, ainda não conferidas com o documento.`}
      </FaixaEstado>
    ) : null;

  const menu = (sem: AcaoPeriodo[]) =>
    leitura ? undefined : (
      <MenuAcoes titulo={periodo.nome} rotulo="Ações da oferta" itens={itensDoPeriodo(ciclo, setAcao, "periodo", sem)} />
    );

  const chipsModalidade = (
    <LinhaChips rolagem rotulo="Modalidade" chaveAtivo={modalidade}>
      {FILTROS_MODALIDADE.map((m) => (
        <Chip key={m} rotulo={ROTULO_MODALIDADE[m]} selecionado={modalidade === m} aoClicar={() => setModalidade(m)} />
      ))}
    </LinhaChips>
  );
  const buscaOfertas = (
    <BuscaAdiada rotulo="Buscar turma" placeholder="Buscar por código ou nome" valor={busca} aoMudar={setBusca} />
  );
  const horariosDoCartao = (o: Oferta) => {
    const linhas = linhasDeHorario(o.horarios);
    if (!linhas.length) return "Sem horário";
    return linhas.map((l) => (
      <span key={l} className="mz-linha-horario">
        {l}
      </span>
    ));
  };
  const listaCelular = (
    <div className="mz-so-celular">
      <div className="mz-conteudo mz-matriz-topo">
        {buscaOfertas}
        {chipsModalidade}
      </div>
      {gruposCelular.length ? (
        <div className="mz-matriz-grupos">
          {gruposCelular.map((g) => (
            <section key={g.chave} aria-labelledby={`${g.chave}-titulo`}>
              <CabecalhoGrupo id={`${g.chave}-titulo`} titulo={g.titulo} totais={plural(g.ofertas.length, "turma", "turmas")} />
              <Lista rotulo={g.titulo}>
                {g.ofertas.map((o) => (
                  <CartaoOferta
                    key={o.id}
                    codigo={o.disciplina.codigo}
                    turma={o.turma}
                    nome={o.disciplina.nome}
                    cor={o.disciplina.cor}
                    inativa={!o.ativa}
                    horarios={horariosDoCartao(o)}
                    sala={o.sala}
                    docente={o.professor}
                    campus={o.campus}
                    ocupacao={ocupacaoDaOferta(o.vagas, o.vagasOcupadas)?.texto ?? null}
                    conflito={marcaDe(o)}
                    selecionada={aberta?.id === o.id}
                    href={hrefDe(o.id)}
                    aoClicar={() => abrir(o.id)}
                    scroll={false}
                  />
                ))}
              </Lista>
            </section>
          ))}
        </div>
      ) : (
        <div className="mz-conteudo">{vazioFiltro}</div>
      )}
    </div>
  );

  const comPainel = faixa === "largo" && aberta !== null;
  const statusDa = (o: Oferta) =>
    emConflito.has(o.id) ? <Selo status="conflito" forma="preenchido" /> : <Selo status={o.ativa ? "ativa" : "inativa"} />;
  const nomeDa = (o: Oferta) => (
    <Link href={hrefDe(o.id)} scroll={false} className="mz-link mz-forte" onClick={abrirPeloLink(o.id)}>
      {o.disciplina.nome}
    </Link>
  );
  const horariosDa = (o: Oferta) => {
    const linhas = linhasDeHorario(o.horarios);
    if (!linhas.length) return semDado;
    return (
      <span className="mz-mono">
        {linhas.map((l) => {
          const corte = l.lastIndexOf(" ");
          return (
            <span key={l} className="mz-linha-horario">
              <span className="mz-nowrap">{l.slice(0, corte)}</span> <span className="mz-nowrap">{l.slice(corte + 1)}</span>
            </span>
          );
        })}
      </span>
    );
  };
  const acoesDa = (o: Oferta) => (
    <MenuAcoes pequeno titulo={rotuloOferta(o)} rotulo={`Ações de ${rotuloOferta(o)}`} itens={itensDaOferta(o)} />
  );
  const colunasCompletas = [
    { rotulo: "Código", largura: 128, ordem: "asc" as const },
    { rotulo: "Disciplina" },
    { rotulo: "Turma", largura: 72 },
    { rotulo: "Horários" },
    { rotulo: "Sala", visivelDesde: 1280 as const },
    { rotulo: "Campus", visivelDesde: 1440 as const },
    { rotulo: "Professor(a)", visivelDesde: 1280 as const },
    { rotulo: "Modalidade", visivelDesde: 1440 as const },
    { rotulo: "Matric./Vagas", alinhar: "right" as const, visivelDesde: 1280 as const },
    { rotulo: "Status", largura: 128 },
  ];
  const colunasEstreitas = [
    { rotulo: "Código", largura: 128, ordem: "asc" as const },
    { rotulo: "Disciplina" },
    { rotulo: "Turma", largura: 72 },
    { rotulo: "Horários" },
    { rotulo: "Status", largura: 128 },
  ];
  const colunaAcoes = { rotulo: "Ações", oculto: true, largura: 56 };
  const celulasDa = (o: Oferta): ReactNode[] => {
    const codigo = <CelulaCodigo key="c" codigo={o.disciplina.codigo} cor={o.disciplina.cor} inativa={!o.ativa} />;
    const celulas: ReactNode[] = comPainel
      ? [codigo, nomeDa(o), o.turma, horariosDa(o), statusDa(o)]
      : [
          codigo,
          nomeDa(o),
          o.turma,
          horariosDa(o),
          o.sala ? semQuebraNoHifen(o.sala) : semDado,
          o.campus ?? semDado,
          o.professor ?? semDado,
          o.modalidade ? ROTULO_MODALIDADE[o.modalidade] : semDado,
          ocupacaoDaOferta(o.vagas, o.vagasOcupadas)?.texto ?? semDado,
          statusDa(o),
        ];
    return editavel ? [...celulas, acoesDa(o)] : celulas;
  };
  const tabela = (
    <Tabela
      rotulo="Turmas da oferta por período recomendado"
      colunas={[...(comPainel ? colunasEstreitas : colunasCompletas), ...(editavel ? [colunaAcoes] : [])]}
      grupos={gruposDesktop.map((g) => ({
        chave: g.chave,
        titulo: g.titulo,
        totais: plural(g.ofertas.length, "turma", "turmas"),
        linhas: g.ofertas.map((o) => ({
          chave: o.id,
          selecionada: aberta?.id === o.id,
          inativa: !o.ativa,
          celulas: celulasDa(o),
        })),
      }))}
    />
  );
  const ofertasDesktop = (
    <div className="mz-so-desktop">
      <div className="mz-conteudo mz-matriz-topo">
        <div className="mz-periodo-filtros">
          {buscaOfertas}
          <CampoSelecao
            id="filtro-modalidade"
            rotulo="Modalidade"
            placeholder={null}
            valor={modalidade}
            aoMudar={(v) => setModalidade(v as FiltroModalidade)}
            opcoes={FILTROS_MODALIDADE.map((m) => ({ valor: m, rotulo: ROTULO_MODALIDADE[m] }))}
          />
          <CaixaMarcacao rotulo="Inativas" marcada={inativas} aoMudar={setInativas} />
        </div>
        {gruposDesktop.length ? tabela : vazioFiltro}
      </div>
    </div>
  );

  const { salas, professores } = agruparConflitos(conflitosAtivos);
  const itemConflito = (c: ConflitoRecurso) => (
    <ItemConflito
      key={c.chave}
      tipo={c.tipo}
      recurso={c.recurso}
      quando={janelasPorExtenso(c.intersecoes)}
      ofertas={[c.ofertaA, c.ofertaB].map((x) => {
        const o = porId.get(x.id);
        if (!o) return { chave: x.id, codigo: x.rotulo, nome: "" };
        const horarios = linhasDeHorario(o.horarios).join(" · ");
        return {
          chave: o.id,
          codigo: o.disciplina.codigo,
          turma: o.turma,
          nome: o.disciplina.nome,
          cor: o.disciplina.cor,
          detalhe: comPontos([horarios, c.tipo === "sala" ? o.professor : o.sala ? `Sala ${o.sala}` : null]),
          acao: editavel ? (
            <BotaoLink
              variante="secundario"
              tamanho="compacto"
              icone="pencil"
              href={`${base}/ofertas/${o.id}`}
              aria-label={`Editar a turma ${o.turma} de ${o.disciplina.codigo}`}
            >
              Editar turma
            </BotaoLink>
          ) : undefined,
        };
      })}
    />
  );
  const colunaConflitos = (titulo: string, lista: ConflitoRecurso[]) => (
    <section className="mz-conflitos-coluna" aria-labelledby={`conflitos-${titulo}`}>
      <CabecalhoGrupo
        id={`conflitos-${titulo}`}
        titulo={titulo}
        totais={lista.length ? plural(lista.length, "conflito", "conflitos") : undefined}
      />
      {lista.length ? lista.map(itemConflito) : <p className="mz-conflito-nenhum">Nenhum conflito.</p>}
    </section>
  );
  const conflitosTela = (
    <div className="mz-conteudo">
      <p className="mz-texto-secundario">
        Mesmo professor, ou mesma sala no mesmo campus, ao mesmo tempo, entre turmas ativas. Não impede publicar.
      </p>
      <div className="mz-conflitos-colunas">
        {colunaConflitos("Salas", salas)}
        {colunaConflitos("Professores", professores)}
      </div>
    </div>
  );

  const opcoesSemana = useMemo(() => opcoesDaSemana(ofertas), [ofertas]);
  const daSemana = ofertasDaSemana(ofertas, filtroSemana);
  const blocos: BlocoAgenda[] = daSemana.flatMap((o) =>
    o.horarios.map((h, i) => ({
      chave: `${o.id}|${i}`,
      dia: DIA_SEMANA_CURTO[h.diaSemana] as Dia,
      inicio: h.horaInicio,
      fim: h.horaFim,
      codigo: o.disciplina.codigo,
      nome: o.disciplina.nome,
      turma: o.turma,
      sala: o.sala ?? undefined,
      cor: o.disciplina.cor,
      conflito: emConflito.has(o.id),
    })),
  );
  const grade = horasDaGrade(blocos);
  const filtrandoSemana = Boolean(filtroSemana.periodo || filtroSemana.sala || filtroSemana.professor);
  const semanaTela = (
    <div className="mz-so-desktop">
      <div className="mz-conteudo mz-matriz-topo">
        <div className="mz-periodo-filtros">
          <CampoSelecao
            id="semana-periodo"
            rotulo="Período recomendado"
            placeholder="Todos"
            valor={filtroSemana.periodo}
            aoMudar={(v) => setFiltroSemana((f) => ({ ...f, periodo: v }))}
            opcoes={opcoesSemana.periodos}
          />
          <CampoSelecao
            id="semana-sala"
            rotulo="Sala"
            placeholder="Todas"
            valor={filtroSemana.sala}
            aoMudar={(v) => setFiltroSemana((f) => ({ ...f, sala: v }))}
            opcoes={opcoesSemana.salas.map((s) => ({ valor: s, rotulo: s }))}
          />
          <CampoSelecao
            id="semana-professor"
            rotulo="Professor(a)"
            placeholder="Todos"
            valor={filtroSemana.professor}
            aoMudar={(v) => setFiltroSemana((f) => ({ ...f, professor: v }))}
            opcoes={opcoesSemana.professores.map((p) => ({ valor: p, rotulo: p }))}
          />
        </div>
        {blocos.length ? (
          <Agenda
            modo="semana"
            blocos={blocos}
            horaInicio={grade.inicio}
            horaFim={grade.fim}
            rotulo="Semana da oferta"
            aoAbrirBloco={(b) => abrir(b.chave.split("|")[0]!)}
          />
        ) : filtrandoSemana ? (
          <Vazio
            texto="Nenhuma turma com esses filtros."
            acoes={
              <Botao variante="secundario" onClick={() => setFiltroSemana(SEM_FILTRO_SEMANA)}>
                Limpar filtros
              </Botao>
            }
          />
        ) : (
          <Vazio texto="Nenhuma turma ativa com horário." />
        )}
      </div>
    </div>
  );

  const naFilaDaOferta = filas?.reduce((n, f) => n + f.entradas.length, 0) ?? 0;
  const colunasFila = [
    { rotulo: "Código", largura: 128, ordem: "asc" as const },
    { rotulo: "Disciplina" },
    { rotulo: "Turma", largura: 72 },
    ...(comPainel ? [] : [{ rotulo: "Matric./Vagas", alinhar: "right" as const, visivelDesde: 1280 as const }]),
    { rotulo: "Na fila", alinhar: "right" as const, largura: 96 },
    { rotulo: "Status", largura: 128 },
  ];
  const linhasFila = (filas ?? []).map((f) => {
    const o = porId.get(f.ofertaId);
    const ocupacaoDa = o ? ocupacaoDaOferta(o.vagas, o.vagasOcupadas)?.texto : undefined;
    return {
      chave: f.ofertaId,
      selecionada: aberta?.id === f.ofertaId,
      inativa: !f.ativa,
      celulas: [
        <CelulaCodigo key="c" codigo={f.disciplina.codigo} cor={o?.disciplina.cor} inativa={!f.ativa} />,
        <Link key="d" href={hrefDe(f.ofertaId)} scroll={false} className="mz-link mz-forte" onClick={abrirPeloLink(f.ofertaId)}>
          {f.disciplina.nome}
        </Link>,
        f.turma,
        ...(comPainel ? [] : [ocupacaoDa ?? semDado]),
        f.entradas.length.toLocaleString("pt-BR"),
        <Selo key="s" status={f.ativa ? "ativa" : "inativa"} />,
      ],
    };
  });
  const filaTela = comFila ? (
    <div className="mz-conteudo">
      <p className="mz-texto-secundario">{avisoDaListaDaCoordenacao(periodo.cursoNome)}</p>
      {filas?.length ? (
        <>
          <div className="mz-so-desktop">
            <Tabela rotulo="Turmas com fila de espera" colunas={colunasFila} linhas={linhasFila} />
          </div>
          <div className="mz-so-celular">
            <Lista rotulo="Turmas com fila de espera">
              {filas.map((f) => (
                <LinhaLista
                  key={f.ofertaId}
                  marcador={porId.get(f.ofertaId)?.disciplina.cor}
                  codigo={f.disciplina.codigo}
                  titulo={f.disciplina.nome}
                  meta={`Turma ${f.turma}`}
                  valor={quantidadeNaFila(f.entradas.length)}
                  inativa={!f.ativa}
                  href={hrefDe(f.ofertaId)}
                  aoClicar={() => abrir(f.ofertaId)}
                  scroll={false}
                  atual={aberta?.id === f.ofertaId}
                  chevron
                />
              ))}
            </Lista>
          </div>
        </>
      ) : (
        <Vazio texto={FILA_DA_OFERTA_VAZIA} />
      )}
    </div>
  ) : null;

  const painel = faixa === "largo";
  const conteudoOferta = (o: Oferta, noPainel: boolean) => {
    const linhas = linhasDeHorario(o.horarios);
    const local = comPontos([o.sala ? `Sala ${o.sala}` : null, o.campus]);
    const ocupacao = ocupacaoPorExtenso(o.vagas, o.vagasOcupadas);
    const avisos = conflitosDaOferta(o.id, conflitosAtivos);
    const fila = comFila ? filas?.find((f) => f.ofertaId === o.id) : undefined;
    return (
      <div className="mz-pilha">
        <div className="mz-disc-etiquetas">
          <Selo status={o.ativa ? "ativa" : "inativa"} forma="preenchido" />
          {o.modalidade ? <Etiqueta>{ROTULO_MODALIDADE[o.modalidade]}</Etiqueta> : null}
          <Etiqueta>{o.disciplina.optativa ? "Optativa" : "Obrigatória"}</Etiqueta>
        </div>
        <p className="mz-texto-secundario">{linhaDaMatriz(o)}</p>
        <div className="mz-oferta-dados">
          {linhas.length ? (
            linhas.map((l) => (
              <p key={l} className="mz-mono">
                {l}
              </p>
            ))
          ) : (
            <p className="mz-texto-secundario">Sem horário.</p>
          )}
          {local ? <p>{local}</p> : null}
          {o.professor ? <p>{o.professor}</p> : null}
          {ocupacao ? <p>{ocupacao}</p> : null}
          {o.naFila > 0 && !fila ? <p>{quantidadeNaFila(o.naFila)}</p> : null}
        </div>
        {avisos.map((c) => {
          const outra = porId.get(c.outraId);
          return (
            <Aviso
              key={c.chave}
              tom="perigo"
              titulo={c.tipo === "sala" ? "Conflito de sala" : "Conflito de professor"}
              texto={
                <>
                  {fraseDoConflito(c, o, { codigo: outra?.disciplina.codigo ?? "outra turma", turma: outra?.turma ?? "" })}{" "}
                  <Link href={hrefAba("conflitos")} scroll={false} className="mz-link">
                    Ver conflitos
                  </Link>
                </>
              }
            />
          );
        })}
        {fila ? <FilaNaGaveta key={fila.ofertaId} fila={fila} /> : null}
        <section className="mz-pilha mz-pilha--justa" aria-labelledby={`obs-${o.id}`}>
          <h3 className="mz-secao-titulo" id={`obs-${o.id}`}>
            Observações
          </h3>
          <p className={o.observacoes ? "mz-texto-ementa" : "mz-texto-secundario"}>{o.observacoes ?? "Sem observações."}</p>
        </section>
        {noPainel && editavel ? (
          <div className="mz-fila">
            <BotaoLink variante="secundario" icone="pencil" href={`${base}/ofertas/${o.id}`}>
              Editar turma
            </BotaoLink>
            <MenuAcoes
              titulo={rotuloOferta(o)}
              rotulo={`Mais ações de ${rotuloOferta(o)}`}
              itens={itensDaOferta(o).filter((i) => !i.href)}
            />
          </div>
        ) : null}
      </div>
    );
  };
  const rodapeFolha =
    aberta && editavel ? (
      <BarraAcao>
        <Botao variante="secundario" icone={aberta.ativa ? "ban" : "circle-check"} onClick={() => void alternar(aberta)}>
          {aberta.ativa ? "Desativar" : "Ativar"}
        </Botao>
        <BotaoLink icone="pencil" href={`${base}/ofertas/${aberta.id}`}>
          Editar turma
        </BotaoLink>
      </BarraAcao>
    ) : undefined;

  const semOfertas = ofertas.length === 0;
  const novaOferta = `${base}/ofertas/nova`;

  return (
    <>
      <BarraSuperior voltar={lista} titulo={periodo.nome} acoes={menu([])}>
        <div className="mz-fila">
          <Selo status={selo} forma="preenchido" />
          <span className="mz-texto-secundario">{periodo.cursoNome}</span>
        </div>
        <p className="mz-texto-secundario">{totais}</p>
      </BarraSuperior>
      <div className="mz-com-painel">
        <div className="mz-com-painel-principal">
          <CabecalhoPagina
            className="mz-so-desktop"
            trilha={[{ rotulo: "Ofertas", href: lista }, { rotulo: periodo.nome }]}
            titulo={periodo.nome}
            selo={selo}
            contexto={comPontos([periodo.cursoNome, totais])}
            acoes={
              leitura ? undefined : (
                <>
                  {arquivado ? null : (
                    <BotaoLink variante="secundario" icone="plus" href={novaOferta}>
                      Nova turma
                    </BotaoLink>
                  )}
                  {rascunho ? <Botao onClick={() => setAcao("publicar")}>Publicar oferta</Botao> : null}
                  {menu(rascunho ? ["publicar"] : [])}
                </>
              )
            }
          />
          <div className="mz-faixas-matriz">
            {faixaEstado}
            {faixaProveniencia}
            {leitura?.faixa}
          </div>
          {semOfertas ? (
            <div className="mz-conteudo">
              <Vazio
                texto="Nenhuma turma."
                acoes={
                  editavel ? (
                    <>
                      <BotaoLink icone="plus" href={novaOferta}>
                        Nova turma
                      </BotaoLink>
                      <BotaoLink variante="secundario" icone="file-arrow-up" href={`/coordenacao/horarios/importar?periodo=${periodo.id}`}>
                        Importar de PDF
                      </BotaoLink>
                    </>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              <Abas
                rotulo="Seções da oferta"
                ativo={aba}
                itens={[
                  { id: "ofertas", rotulo: "Turmas", href: hrefAba("ofertas"), contagem: ofertas.length },
                  ...(arquivado
                    ? []
                    : [{ id: "conflitos", rotulo: "Conflitos", href: hrefAba("conflitos"), contagem: conflitosAtivos.length }]),
                  { id: "semana", rotulo: "Semana", href: hrefAba("semana"), soDesktop: true },
                  ...(comFila ? [{ id: "fila", rotulo: "Fila de espera", href: hrefAba("fila"), contagem: naFilaDaOferta }] : []),
                ]}
              />
              {aba === "conflitos" && !arquivado ? conflitosTela : null}
              {aba === "fila" ? filaTela : null}
              {aba !== "fila" && (aba !== "conflitos" || arquivado) ? listaCelular : null}
              {aba === "ofertas" || (aba === "conflitos" && arquivado) ? ofertasDesktop : null}
              {aba === "semana" ? semanaTela : null}
            </>
          )}
        </div>
        {aberta && painel ? (
          <PainelLateral titulo={aberta.disciplina.nome} sobre={rotuloOferta(aberta)} aoFechar={fechar} chave={aberta.id}>
            {conteudoOferta(aberta, true)}
          </PainelLateral>
        ) : null}
      </div>
      <Folha
        aberta={Boolean(aberta) && faixa !== null && !painel}
        aoFechar={fechar}
        titulo={aberta?.disciplina.nome ?? ""}
        subtitulo={aberta ? rotuloOferta(aberta) : undefined}
        rodape={rodapeFolha}
        historico={false}
      >
        {aberta && !painel ? conteudoOferta(aberta, false) : null}
      </Folha>
      {leitura ? null : (
        <>
          <DialogosPeriodo periodo={ciclo} acao={acao} aoMudar={setAcao} noPeriodo />
          <DialogoConsequencia
            aberta={Boolean(desativar?.aberto)}
            aoFechar={() => setDesativar((d) => (d ? { ...d, aberto: false } : d))}
            titulo={desativar ? `Desativar a turma ${desativar.oferta.turma} de ${desativar.oferta.disciplina.codigo}?` : ""}
            consequencias={consequenciasDesativarOferta(desativar?.oferta.naFila ?? 0)}
            confirmar="Desativar turma"
            aoConfirmar={() => (desativar ? comToast(() => alternarOfertaAction(desativar.oferta.id), "oferta.desativada") : undefined)}
          />
        </>
      )}
      {editavel ? <BotaoFlutuante rotulo="Nova turma" href={novaOferta} interna /> : null}
    </>
  );
}
