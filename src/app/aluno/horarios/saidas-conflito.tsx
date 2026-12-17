"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

import { Icone, Marcador } from "@/components/ds/base";
import { Botao } from "@/components/ds/botao";
import { ConflitoOferta } from "@/components/ds/cartoes";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { SemQuebra, cx, horas } from "@/components/ds/util";
import { plural } from "@/lib/contagem";
import { agruparPorDisciplina } from "@/modules/aluno/ofertas";
import {
  avisoDaMatricula,
  ORIENTACAO_SEM_HORARIO,
  SEM_HORARIO,
  temEquivalencia,
  type OndeMaisCursar,
  type OpcaoEquivalente,
  type SaidaDoConflito,
  type SaidasDoConflito,
} from "@/modules/aluno/onde-mais-cursar";
import { codigoCoberto, formatarHorarios, type TurmaDaSemana } from "@/modules/aluno/semana";
import { DOCENTE_A_DEFINIR } from "@/modules/ofertas/visao";

import { LinhaTurma, LugarDaTurma, SaldoDaTurma, SemConflito, type FormaCartao } from "./cartao-turmas";
import { ControleFila } from "./fila-turma";
import type { OfertaAluno } from "./modelo";
import { AVISO_EQUIVALENTES, type TurmaOferta } from "./onde-mais-cursar";
import { NOTA_DO_CONFLITO } from "./semana-fixa";

export function RemocoesDoConflito({
  turmas,
  botao,
  depoisDeSaidas,
}: {
  turmas: readonly TurmaDaSemana[];
  botao: (t: TurmaDaSemana) => ReactNode;
  depoisDeSaidas: boolean;
}) {
  return (
    <div className="mz-conflito-remover">
      <p className="mz-conflito-remover-titulo">{depoisDeSaidas ? "Ou remova uma delas da semana:" : "Remova uma delas da semana:"}</p>
      <ul className="mz-saidas-rapidas">
        {turmas.map((t) => (
          <li key={t.vinculoId} className="mz-saida">
            <span className="mz-saida-textos">
              <span className="mz-saida-rotulo">
                <Marcador cor={t.cor} />
                <span className="mz-codigo">{t.codigo}</span> Turma {t.turma}
              </span>
              <span className="mz-saida-meta">
                {t.nome} · <SemQuebra>{formatarHorarios(t.horarios)}</SemQuebra>
              </span>
            </span>
            {botao(t)}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SaidaRapida({
  saida,
  porId,
  botao,
}: {
  saida: SaidaDoConflito<TurmaOferta>;
  porId: ReadonlyMap<string, OfertaAluno>;
  botao: ReactNode;
}) {
  if (saida.tipo === "turma") {
    const o = porId.get(saida.alternativa.oferta.id);
    if (!o) return null;
    return (
      <li className="mz-saida">
        <span className="mz-saida-textos">
          <span className="mz-saida-rotulo">
            <Marcador cor={o.disciplina.cor} />
            <span className="mz-codigo">{o.disciplina.codigo}</span> Turma {o.turma}
          </span>
          <span className="mz-saida-meta mz-mono">{formatarHorarios(o.horarios)}</span>
          <SemConflito />
        </span>
        {botao}
      </li>
    );
  }
  const op = saida.opcao;
  const t = op.turma;
  return (
    <li className="mz-saida">
      <span className="mz-saida-textos">
        <span className="mz-saida-rotulo">
          <Marcador cor={op.disciplina.cor} />
          <span className="mz-codigo">{op.disciplina.codigo}</span> Turma {t.turma}
        </span>
        <span className="mz-saida-meta">
          {[`Para aproveitar ${codigoCoberto(saida.de)}`, formatarHorarios(t.horarios), t.campus].filter(Boolean).join(" · ")}
        </span>
        <SemConflito />
        <span className="mz-saida-nota">{AVISO_EQUIVALENTES}</span>
        {t.soAlunosDoCurso ? <span className="mz-saida-nota">{avisoDaMatricula([t])}</span> : null}
      </span>
      {botao}
    </li>
  );
}

export type BotaoEquivalente = (op: OpcaoEquivalente, de: TurmaDaSemana) => ReactNode;

function CartaoEquivalente({
  opcoes,
  de,
  botao,
  forma,
  idLinha,
}: {
  opcoes: readonly OpcaoEquivalente[];
  de: TurmaDaSemana;
  botao: BotaoEquivalente;
  forma: FormaCartao;
  idLinha: (turmaId: string) => string;
}) {
  const primeira = opcoes[0]!;
  const d = primeira.disciplina;
  return (
    <article className={cx("mz-turmas", opcoes.length > 1 && "mz-turmas--varias")}>
      <header className="mz-turmas-cabecalho">
        <span className="mz-cartao-linha-topo">
          <Marcador cor={d.cor} />
          <h5 className="mz-turmas-titulo">
            <span className="mz-codigo">{d.codigo}</span> {d.nome}
          </h5>
          <span className="mz-cartao-horas">{horas(d.horas)}</span>
        </span>
        <span className="mz-turmas-resumo">
          {d.cursoCurriculo} · para aproveitar {codigoCoberto(de)}
        </span>
        {primeira.cargas ? <span className="mz-turmas-resumo">{primeira.cargas}.</span> : null}
        {primeira.observacoes ? <span className="mz-turmas-resumo mz-oferta-obs">{primeira.observacoes}</span> : null}
      </header>
      <ul className="mz-turmas-lista" aria-label={`Turmas de ${d.codigo}`}>
        {opcoes.map((op) => (
          <LinhaTurma
            key={op.turma.id}
            id={idLinha(op.turma.id)}
            forma={forma}
            turma={`Turma ${op.turma.turma}`}
            extra={<SaldoDaTurma vagas={op.turma.vagas} ocupadas={op.turma.vagasOcupadas} />}
            horarios={formatarHorarios(op.turma.horarios)}
            lugar={
              <LugarDaTurma
                sala={op.turma.sala}
                embaixo={[op.turma.campus, op.turma.professor || DOCENTE_A_DEFINIR, op.turma.modalidade]}
              />
            }
            situacao={op.conflito ? <ConflitoOferta conflito={op.conflito} /> : <SemConflito />}
            acao={botao(op, de)}
            fila={<ControleFila ofertaId={op.turma.id} codigo={d.codigo} turma={op.turma.turma} />}
          />
        ))}
      </ul>
      <p className="mz-turmas-nota">{avisoDaMatricula(opcoes.map((op) => op.turma))}</p>
    </article>
  );
}

function EquivalentesDe({
  turma,
  r,
  botao,
  forma,
  idBase,
}: {
  turma: TurmaDaSemana;
  r: OndeMaisCursar<TurmaOferta>;
  botao: BotaoEquivalente;
  forma: FormaCartao;
  idBase: string;
}) {
  const [todas, setTodas] = useState(false);
  const codigo = codigoCoberto(turma);
  const idLinha = (turmaId: string) => `${idBase}-eq-${turmaId}`;
  const opcoes = todas ? [...r.equivalentes, ...r.demaisEquivalentes] : r.equivalentes;
  const primeiraDasDemais = r.demaisEquivalentes[0]?.turma.id;
  const abriu = useRef(false);
  useEffect(() => {
    if (!todas || !primeiraDasDemais || abriu.current) return;
    abriu.current = true;
    document.getElementById(`${idBase}-eq-${primeiraDasDemais}`)?.focus();
  }, [todas, primeiraDasDemais, idBase]);

  return (
    <div className="mz-saidas-grupo">
      <div className="mz-saidas-grupo-cabecalho">
        <h4 className="mz-saidas-grupo-titulo">Equivalentes de {codigo}</h4>
        <p className="mz-alternativas-nota">{AVISO_EQUIVALENTES}</p>
      </div>
      {agruparPorDisciplina(opcoes, (op) => op.disciplina.id).map((g) => (
        <CartaoEquivalente key={g.chave} opcoes={g.itens} de={turma} botao={botao} forma={forma} idLinha={idLinha} />
      ))}
      {r.maisEquivalentes && !todas ? (
        <button type="button" className="mz-link-botao mz-link--alvo" onClick={() => setTodas(true)}>
          Mais {plural(r.maisEquivalentes, "turma", "turmas")}
        </button>
      ) : null}
      {r.semTurma.length ? (
        <>
          <ul className="mz-saidas-sem-turma">
            {r.semTurma.map((s) => (
              <li key={s.disciplina.id}>
                <span className="mz-codigo">{s.disciplina.codigo}</span> {s.disciplina.nome} · {s.disciplina.cursoCurriculo}: {SEM_HORARIO}.
                {s.cargas ? ` ${s.cargas}.` : ""}
                {s.observacoes ? <span className="mz-oferta-obs"> {s.observacoes}</span> : null}
              </li>
            ))}
          </ul>
          <p className="mz-saidas-outras">{ORIENTACAO_SEM_HORARIO}</p>
        </>
      ) : null}
      {r.outrasEquivalencias ? (
        <p className="mz-saidas-outras">
          Mais {plural(r.outrasEquivalencias, "equivalência combinada", "equivalências combinadas")} em{" "}
          <Link className="mz-link" href={`/aluno/equivalencias?q=${encodeURIComponent(codigo)}`}>
            Equivalências
          </Link>
        </p>
      ) : null}
      {r.doCurriculo ? (
        <p className="mz-saidas-outras">
          Esta disciplina tem mais {plural(r.doCurriculo, "equivalência", "equivalências")} sem horário aqui.{" "}
          <Link className="mz-link" href={`/aluno/equivalencias?q=${encodeURIComponent(codigo)}`}>
            Ver em Equivalências
          </Link>
          .
        </p>
      ) : null}
    </div>
  );
}

export function SaidasConflito({
  cabecalho,
  saidas,
  cartaoDaDisciplina,
  botaoEquivalente,
  forma,
  idBase,
}: {
  cabecalho?: { idTitulo: string; titulo: string; voltar: ReactNode };
  saidas: SaidasDoConflito<TurmaOferta> | null;
  cartaoDaDisciplina: (t: TurmaDaSemana) => ReactNode;
  botaoEquivalente: BotaoEquivalente;
  forma: FormaCartao;
  idBase: string;
}) {
  const conteudo = (
    <>
      {saidas ? (
        <>
          {saidas.porTurma.map(({ turma }) => (
            <Fragment key={turma.ofertaId}>{cartaoDaDisciplina(turma)}</Fragment>
          ))}
          {saidas.porTurma
            .filter(({ turma, r }) => Boolean(turma.equivalente) || temEquivalencia(r))
            .map(({ turma, r }) => (
              <EquivalentesDe
                key={`eq-${turma.ofertaId}`}
                turma={turma}
                r={r}
                botao={botaoEquivalente}
                forma={forma}
                idBase={`${idBase}-${turma.ofertaId}`}
              />
            ))}
        </>
      ) : (
        <p className="mz-saidas-resolvido">
          <Icone nome="circle-check" tamanho={16} />
          Conflito resolvido.
        </p>
      )}
    </>
  );
  if (!cabecalho) return <div className="mz-saidas">{conteudo}</div>;
  return (
    <section className="mz-saidas" aria-labelledby={cabecalho.idTitulo}>
      <div className="mz-saidas-cabecalho">
        <h3 className="mz-saidas-titulo" id={cabecalho.idTitulo} tabIndex={-1}>
          {cabecalho.titulo}
        </h3>
        {cabecalho.voltar}
      </div>
      {conteudo}
    </section>
  );
}

export function SecaoConflitoCelular({
  id,
  titulo,
  nomes,
  resumo,
  primeiras,
  remocoes,
  total,
  aberta,
  aoAlternar,
  completo,
}: {
  id: string;
  titulo: string;
  nomes: string;
  resumo: string;
  primeiras: ReactNode;
  remocoes: ReactNode;
  total: number;
  aberta: boolean;
  aoAlternar: () => void;
  completo: ReactNode;
}) {
  return (
    <section className="mz-conflito-celular" aria-labelledby={`${id}-titulo`}>
      <h3 className="mz-conflito-celular-titulo" id={`${id}-titulo`} tabIndex={-1}>
        <Icone nome="triangle-exclamation" tamanho={18} />
        {titulo}
      </h3>
      <p className="mz-conflito-celular-texto">{nomes}</p>
      <p className="mz-conflito-celular-texto">{resumo}</p>
      {primeiras}
      {remocoes}
      {total ? (
        <button
          type="button"
          className="mz-link-botao mz-link--alvo"
          aria-expanded={aberta}
          aria-controls={`${id}-saidas`}
          onClick={aoAlternar}
        >
          Ver todas as saídas ({total})
          <Icone nome={aberta ? "chevron-up" : "chevron-down"} tamanho={16} />
        </button>
      ) : null}
      <div id={`${id}-saidas`} hidden={!aberta}>
        {aberta ? completo : null}
      </div>
      <p className="mz-conflito-celular-nota">{NOTA_DO_CONFLITO}</p>
    </section>
  );
}

export function VoltarAsOfertas({ id, aoClicar }: { id: string; aoClicar: () => void }) {
  return (
    <Botao id={id} variante="secundario" tamanho="compacto" icone="arrow-left" onClick={aoClicar}>
      Ver todas as turmas
    </Botao>
  );
}
