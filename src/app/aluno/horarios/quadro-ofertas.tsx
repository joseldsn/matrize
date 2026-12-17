"use client";

import type { KeyboardEvent, MouseEvent, ReactNode } from "react";

import { Icone, Marcador, Selo } from "@/components/ds/base";
import { BotaoIcone } from "@/components/ds/botao";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { SemQuebra, cx, horas } from "@/components/ds/util";
import { DIA_LONGO, formatarHorarios } from "@/modules/aluno/semana";
import { DOCENTE_A_DEFINIR, saldoDeVagas } from "@/modules/ofertas/visao";
import { NO_TURNO, ROTULO_TURNO, foraDoTurno, type EstadoEtiqueta, type EtiquetaQuadro, type Quadro } from "@/modules/aluno/quadro";

import { listaPorExtenso } from "@/lib/contagem";

import { SeloNaMatriz, SemConflito } from "./cartao-turmas";
import type { ItemOferta } from "./modelo";

export interface OfertaDoQuadro {
  id: string;
  disciplinaId: string;
  horarios: ItemOferta["o"]["horarios"];
  item: ItemOferta;
}

export interface SelecaoQuadro {
  turno: Quadro<OfertaDoQuadro>["turno"];
  ofertaId: string;
  origem: string | null;
}

const ESTADO_FALADO: Record<EstadoEtiqueta, string> = {
  cabe: "cabe na sua semana",
  "choca-aqui": "choca com a sua semana neste horário",
  "choca-outro": "choca com a sua semana em outro horário",
};

export const ID_BARRA = "quadro-barra";

function Etiqueta({
  e,
  id,
  selecionada,
  aoClicar,
}: {
  e: EtiquetaQuadro<OfertaDoQuadro>;
  id: string;
  selecionada: boolean;
  aoClicar: (ev: MouseEvent) => void;
}) {
  const { o, acao } = e.oferta.item;
  const troca = acao?.tipo === "trocar" ? `Troca a ${acao.turmaAtual}` : null;
  const cheia = saldoDeVagas(o.vagas, o.vagasOcupadas)?.cheia;
  const nome = [
    `${o.disciplina.codigo} Turma ${o.turma}`,
    o.disciplina.nome,
    e.proprio ? e.proprio.replace("–", " a ") : null,
    ESTADO_FALADO[e.estado],
    acao?.tipo === "trocar" ? `troca a ${acao.turmaAtual} da sua semana` : null,
    cheia ? "turma cheia" : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <button
      type="button"
      id={id}
      className={cx("mz-por-faixa-etiqueta", `mz-por-faixa-etiqueta--${e.estado}`, selecionada && "mz-por-faixa-etiqueta--sel")}
      aria-expanded={selecionada}
      aria-controls={selecionada ? ID_BARRA : undefined}
      aria-label={nome}
      onClick={aoClicar}
    >
      <span className="mz-por-faixa-etiqueta-topo">
        {e.estado === "cabe" ? <Icone nome="circle-check" tamanho={14} /> : null}
        {e.estado === "choca-aqui" ? <Icone nome="triangle-exclamation" tamanho={14} /> : null}
        <span className="mz-codigo">
          {o.disciplina.codigo} {o.turma}
        </span>
      </span>
      <span className="mz-por-faixa-etiqueta-nome">{troca ?? o.disciplina.nome}</span>
      {e.proprio ? <span className="mz-por-faixa-etiqueta-hora mz-mono">{e.proprio}</span> : null}
      {cheia ? <span className="mz-por-faixa-etiqueta-cheia">Cheia</span> : null}
    </button>
  );
}

function SituacaoNaBarra({ item }: { item: ItemOferta }) {
  const { acao, conflito } = item;
  if (acao?.tipo === "remover") return <Selo status="na-sua-semana" />;
  if (!conflito?.length) return <SemConflito troca={acao?.tipo === "trocar" ? acao.turmaAtual : null} />;
  const curto =
    conflito.length === 1
      ? `Conflita com ${conflito[0]!.codigo} (${conflito[0]!.quando})`
      : `Conflita com ${listaPorExtenso(conflito.map((c) => c.codigo))}`;
  const completo = `Conflita com ${listaPorExtenso(conflito.map((c) => `${c.codigo} ${c.nome} (${c.quando})`))}`;
  return (
    <span className="mz-oferta-conflito" title={completo}>
      <Icone nome="triangle-exclamation" tamanho={16} />
      <span className="mz-quadro-barra-corte" aria-hidden="true">
        {curto}
      </span>
      <span className="mz-vh">{completo}</span>
    </span>
  );
}

export function BarraDaTurma({
  item,
  href,
  valeComo,
  requisitos,
  foraDaMatriz,
  publicado,
  botao,
  aoFechar,
}: {
  item: ItemOferta;
  href?: string;
  valeComo?: string | null;
  requisitos?: readonly string[];
  foraDaMatriz?: boolean;
  publicado: boolean;
  botao: ReactNode;
  aoFechar: () => void;
}) {
  const { o, progresso } = item;
  const d = o.disciplina;
  const idTitulo = `${ID_BARRA}-titulo`;
  const lugar = [o.sala ?? "Sala a definir", o.professor || DOCENTE_A_DEFINIR, o.modalidade].filter(Boolean).join(" · ");
  const saldo = saldoDeVagas(o.vagas, o.vagasOcupadas);
  return (
    <section className="mz-quadro-barra" id={ID_BARRA} tabIndex={-1} aria-labelledby={idTitulo}>
      <span className="mz-quadro-barra-disciplina">
        <Marcador cor={d.cor} />
        <h3 className="mz-quadro-barra-titulo" id={idTitulo} title={`${d.codigo} ${d.nome}`}>
          <span className="mz-codigo">{d.codigo}</span>{" "}
          {href ? (
            <Link href={href} className="mz-oferta-link">
              {d.nome}
            </Link>
          ) : (
            d.nome
          )}
        </h3>
        <SeloNaMatriz progresso={progresso} foraDaMatriz={foraDaMatriz} />
      </span>
      <span className="mz-quadro-barra-turma">
        <span className="mz-forte">Turma {o.turma}</span> · {d.optativa ? "Optativa" : "Obrigatória"} · {horas(d.cargaHoraria)}
        {saldo ? ` · ${saldo.texto}` : ""}
      </span>
      <span className="mz-quadro-barra-horarios mz-mono">
        <SemQuebra>{formatarHorarios(o.horarios)}</SemQuebra>
      </span>
      <span className="mz-quadro-barra-lugar" title={lugar}>
        {lugar}
      </span>
      {publicado ? (
        <span className="mz-quadro-barra-situacao">
          <SituacaoNaBarra item={item} />
        </span>
      ) : null}
      {valeComo ? <span className="mz-quadro-barra-obs">{valeComo}</span> : null}
      {requisitos?.map((r) => (
        <span key={r} className="mz-quadro-barra-obs">
          {r}
        </span>
      ))}
      {o.observacoes ? <span className="mz-quadro-barra-obs mz-oferta-obs">{o.observacoes}</span> : null}
      <span className="mz-quadro-barra-acoes">
        {botao}
        <BotaoIcone icone="xmark" rotulo="Fechar" tamanho="pequeno" onClick={aoFechar} />
      </span>
    </section>
  );
}

export function QuadroOfertas({
  quadro,
  selecao,
  aoSelecionar,
  aoFechar,
  barra,
  idBase,
}: {
  quadro: Quadro<OfertaDoQuadro>;
  selecao: SelecaoQuadro | null;
  aoSelecionar: (s: SelecaoQuadro | null, porTeclado: boolean) => void;
  aoFechar: () => void;
  barra: ReactNode;
  idBase: string;
}) {
  const aberta = selecao && selecao.turno === quadro.turno ? selecao : null;
  const fora = foraDoTurno(quadro);
  const idEtiqueta = (chave: string) => `${idBase}-${chave}`;
  const aoTeclar = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape" || !aberta) return;
    ev.stopPropagation();
    aoFechar();
  };
  return (
    <div className="mz-por-faixa-caixa" onKeyDown={aoTeclar}>
      <p className="mz-por-faixa-legenda">
        <span>
          <Icone nome="circle-check" tamanho={14} /> Cabe na sua semana
        </span>
        <span>
          <Icone nome="triangle-exclamation" tamanho={14} /> Choca neste horário
        </span>
        <span>Sem ícone: choca em outro horário</span>
      </p>
      {quadro.faixas.length ? (
        <table className="mz-por-faixa">
          <caption className="mz-vh">Turmas por faixa de horário, {ROTULO_TURNO[quadro.turno].toLowerCase()}</caption>
          <thead>
            <tr>
              <th scope="col" className="mz-por-faixa-canto">
                <span className="mz-vh">Faixa</span>
              </th>
              {quadro.dias.map((d) => (
                <th key={d} scope="col">
                  {DIA_LONGO[d]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {quadro.faixas.map((f, i) => (
              <tr key={`${f.inicio}-${f.fim}`}>
                <th scope="row" className="mz-por-faixa-hora mz-mono">
                  <span>{f.inicio}</span>
                  <span className="mz-vh"> a </span>
                  <span className="mz-por-faixa-hora-fim">{f.fim}</span>
                </th>
                {quadro.dias.map((d, j) => {
                  const c = quadro.celulas[i]![j]!;
                  return (
                    <td key={d} className={cx("mz-por-faixa-celula", c.conflito && "mz-por-faixa-celula--conflito")}>
                      {c.semana.length ? (
                        <span className="mz-por-faixa-semana">
                          {c.conflito ? <Icone nome="triangle-exclamation" tamanho={14} rotulo="Conflito" /> : null}
                          Na sua semana: {c.semana.map((s) => `${s.codigo} ${s.turma}`).join(", ")}
                        </span>
                      ) : null}
                      {c.etiquetas.map((e) => {
                        const id = idEtiqueta(e.chave);
                        const sel = aberta?.ofertaId === e.oferta.id;
                        return (
                          <Etiqueta
                            key={e.chave}
                            e={e}
                            id={id}
                            selecionada={sel}
                            aoClicar={(ev) =>
                              aoSelecionar(
                                sel && aberta?.origem === id ? null : { turno: quadro.turno, ofertaId: e.oferta.id, origem: id },
                                ev.detail === 0,
                              )
                            }
                          />
                        );
                      })}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mz-texto-secundario">Nenhuma turma {NO_TURNO[quadro.turno]}.</p>
      )}
      {fora || quadro.semHorario ? (
        <p className="mz-por-faixa-fora">
          {fora ? `${fora} Mude o turno para ver.` : null}
          {quadro.semHorario
            ? ` ${quadro.semHorario === 1 ? "1 turma sem horário fica" : `${quadro.semHorario} turmas sem horário ficam`} fora do quadro.`
            : null}
        </p>
      ) : null}
      {aberta ? barra : null}
    </div>
  );
}
