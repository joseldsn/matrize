"use client";

import type { ReactNode } from "react";

import { Icone, Marcador, Selo } from "@/components/ds/base";
import { ConflitoOferta } from "@/components/ds/cartoes";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { SemQuebra, cx, horas } from "@/components/ds/util";
import type { DisciplinaDaLista, DisciplinaSemOferta } from "@/modules/aluno/horarios";
import { resumoDasTurmas } from "@/modules/aluno/ofertas";
import { formatarHorarios } from "@/modules/aluno/semana";
import { DOCENTE_A_DEFINIR, saldoDeVagas } from "@/modules/ofertas/visao";

import { statusDoProgresso } from "../status-aluno";
import { ControleFila } from "./fila-turma";
import type { ItemOferta } from "./modelo";

export type FormaCartao = "linha" | "pilha";

export function SemConflito({ troca }: { troca?: string | null }) {
  return (
    <span className="mz-turma-situacao">
      <span className="mz-turma-livre">
        <Icone nome="circle-check" tamanho={16} />
        Sem conflito
      </span>
      {troca ? <span className="mz-turma-troca">Troca a {troca} da sua semana.</span> : null}
    </span>
  );
}

export function SeloNaMatriz({ progresso, foraDaMatriz }: { progresso: ItemOferta["progresso"]; foraDaMatriz?: boolean }) {
  if (progresso) return <Selo status={statusDoProgresso(progresso)} />;
  return foraDaMatriz ? <Selo rotulo="Fora da sua matriz" icone="circle-question" tom="neutro" /> : null;
}

export function SituacaoDaTurma({ item, publicado }: { item: Pick<ItemOferta, "acao" | "conflito">; publicado: boolean }) {
  if (!publicado) return null;
  if (item.acao?.tipo === "remover") return <Selo status="na-sua-semana" />;
  if (item.conflito) return <ConflitoOferta conflito={item.conflito} />;
  return <SemConflito troca={item.acao?.tipo === "trocar" ? item.acao.turmaAtual : null} />;
}

export function LinhaTurma({
  id,
  turma,
  horarios,
  lugar,
  detalhe,
  situacao,
  acao,
  forma,
  extra,
  fila,
}: {
  id?: string;
  turma: string;
  horarios: string;
  lugar: ReactNode;
  detalhe?: ReactNode;
  situacao: ReactNode;
  acao: ReactNode;
  forma: FormaCartao;
  extra?: ReactNode;
  fila?: ReactNode;
}) {
  return (
    <li className={cx("mz-turma-linha", forma === "pilha" && "mz-turma-linha--pilha")} id={id} tabIndex={id ? -1 : undefined}>
      <span className="mz-turma-linha-turma">
        <span className="mz-forte">{turma}</span>
        {extra}
      </span>
      <span className="mz-turma-linha-horarios mz-mono">
        <SemQuebra>{horarios}</SemQuebra>
      </span>
      <span className="mz-turma-linha-lugar">{lugar}</span>
      {situacao ? <span className="mz-turma-linha-situacao">{situacao}</span> : null}
      {acao ? <span className="mz-turma-linha-acao">{acao}</span> : null}
      {detalhe ? <span className="mz-turma-linha-detalhe">{detalhe}</span> : null}
      {fila ? <span className="mz-turma-linha-fila">{fila}</span> : null}
    </li>
  );
}

export function SaldoDaTurma({ vagas, ocupadas }: { vagas: number | null; ocupadas: number | null }) {
  const saldo = saldoDeVagas(vagas, ocupadas);
  if (!saldo) return null;
  return saldo.cheia ? <Selo rotulo="Cheia" tom="atencao" prefixo="" /> : <span className="mz-turma-linha-saldo">{saldo.texto}</span>;
}

export function LugarDaTurma({ sala, embaixo }: { sala: string | null; embaixo: ReadonlyArray<string | null> }) {
  const resto = embaixo.filter(Boolean).join(" · ");
  return (
    <>
      <span>{sala ?? "Sala a definir"}</span>
      {resto ? <span className="mz-turma-linha-professor">{resto}</span> : null}
    </>
  );
}

export function CartaoTurmas({
  itens,
  sem,
  semTurmaPropria,
  turmasFiltradas,
  equivalentes,
  combinadas,
  deAnterior,
  semProgresso,
  valeComo,
  requisitos,
  foraDaMatriz,
  href,
  periodoNome,
  forma,
  publicado,
  botao,
  id,
  selecionada,
  nivel = 3,
}: {
  itens: readonly ItemOferta[];
  sem?: DisciplinaSemOferta;
  semTurmaPropria?: DisciplinaDaLista;
  turmasFiltradas?: boolean;
  equivalentes?: ReactNode;
  combinadas?: ReactNode;
  deAnterior?: boolean;
  semProgresso?: ItemOferta["progresso"];
  valeComo?: string | null;
  requisitos?: readonly string[];
  foraDaMatriz?: boolean;
  href?: string;
  periodoNome?: string | null;
  forma: FormaCartao;
  publicado: boolean;
  botao: (x: ItemOferta) => ReactNode;
  id?: string;
  selecionada?: boolean;
  nivel?: 3 | 4;
}) {
  const primeira = itens[0]?.o;
  const d = primeira?.disciplina ?? sem ?? semTurmaPropria;
  if (!d) return null;
  const progresso = itens[0]?.progresso ?? semProgresso;
  const T = nivel === 4 ? "h4" : "h3";
  const idTitulo = id ? `${id}-titulo` : undefined;
  const resumo = !itens.length
    ? turmasFiltradas
      ? resumoDasTurmas(d.optativa, [])
      : "Sem turma nesta oferta"
    : resumoDasTurmas(
        d.optativa,
        itens.map((x) => ({ turma: x.o.turma, naSemana: x.acao?.tipo === "remover", conflito: publicado ? Boolean(x.conflito) : null })),
      );
  return (
    <article
      className={cx(
        "mz-turmas",
        (itens.length > 1 || Boolean(equivalentes)) && "mz-turmas--varias",
        sem && "mz-inativa",
        selecionada && "mz-cartao--sel",
      )}
      id={id}
      tabIndex={id ? -1 : undefined}
      aria-labelledby={idTitulo}
    >
      <header className="mz-turmas-cabecalho">
        <span className="mz-cartao-linha-topo">
          <Marcador cor={d.cor} inativa={Boolean(sem)} />
          <T className="mz-turmas-titulo" id={idTitulo}>
            <span className="mz-codigo">{d.codigo}</span>{" "}
            {href ? (
              <Link href={href} className="mz-oferta-link">
                {d.nome}
              </Link>
            ) : (
              d.nome
            )}
          </T>
          <span className="mz-cartao-horas">{horas(d.cargaHoraria)}</span>
          <SeloNaMatriz progresso={progresso} foraDaMatriz={foraDaMatriz} />
          {deAnterior ? <Selo rotulo="De período anterior" icone="clock-rotate-left" tom="info" prefixo="" /> : null}
        </span>
        <span className="mz-turmas-resumo">{[resumo, periodoNome].filter(Boolean).join(" · ")}</span>
        {valeComo ? <span className="mz-turmas-resumo">{valeComo}</span> : null}
        {sem?.equivalencias ? (
          <span className="mz-turmas-resumo">
            <Link className="mz-link" href={`/aluno/equivalencias?${progresso ? "" : "escopo=todos&"}q=${encodeURIComponent(d.codigo)}`}>
              Ver equivalências
            </Link>
          </span>
        ) : null}
        {requisitos?.map((r) => (
          <span key={r} className="mz-turmas-resumo">
            {r}
          </span>
        ))}
      </header>
      {itens.length ? (
        <ul className="mz-turmas-lista" aria-label={`Turmas de ${d.codigo}`}>
          {itens.map((x) => (
            <LinhaTurma
              key={x.o.id}
              forma={forma}
              turma={`Turma ${x.o.turma}`}
              extra={<SaldoDaTurma vagas={x.o.vagas} ocupadas={x.o.vagasOcupadas} />}
              horarios={formatarHorarios(x.o.horarios)}
              lugar={<LugarDaTurma sala={x.o.sala} embaixo={[x.o.professor || DOCENTE_A_DEFINIR, x.o.modalidade]} />}
              detalhe={x.o.observacoes ? <span className="mz-oferta-obs">{x.o.observacoes}</span> : null}
              situacao={<SituacaoDaTurma item={x} publicado={publicado} />}
              acao={botao(x)}
              fila={<ControleFila ofertaId={x.o.id} codigo={x.o.disciplina.codigo} turma={x.o.turma} />}
            />
          ))}
        </ul>
      ) : null}
      {equivalentes}
      {combinadas}
    </article>
  );
}
