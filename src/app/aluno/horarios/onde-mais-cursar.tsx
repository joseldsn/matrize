"use client";

import { useEffect, useState } from "react";

import { Alternativa, AlternativaComDetalhe, EstadoAlternativa, GrupoAlternativas } from "@/components/ds/bandeja";
import { Selo } from "@/components/ds/base";
import { Botao } from "@/components/ds/botao";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { horas } from "@/components/ds/util";
import { plural } from "@/lib/contagem";
import type { DisciplinaNaEquivalencia } from "@/modules/aluno/equivalencias";
import {
  avisoDaMatricula,
  ORIENTACAO_SEM_HORARIO,
  SEM_HORARIO,
  temEquivalencia,
  type OndeMaisCursar,
} from "@/modules/aluno/onde-mais-cursar";
import { DOCENTE_A_DEFINIR, saldoDeVagas } from "@/modules/ofertas/visao";
import { formatarHorarios, type TurmaDaSemana } from "@/modules/aluno/semana";

import type { OfertaAluno } from "./modelo";
import type { useSemana } from "./use-semana";

type AcoesSemana = ReturnType<typeof useSemana>;
export type TurmaOferta = { id: string; disciplinaId: string; horarios: OfertaAluno["horarios"] };

export const AVISO_EQUIVALENTES = "Aproveitamento sujeito à coordenação. Pré-requisitos não verificados.";

export const tituloOndeMaisCursar = (t: Pick<TurmaDaSemana, "codigo" | "nome" | "equivalente">) => {
  const d = t.equivalente?.origem ?? t;
  return `Onde mais cursar ${d.codigo} ${d.nome}`;
};

interface PropsConteudo {
  turma: TurmaDaSemana;
  r: OndeMaisCursar<TurmaOferta>;
  periodoNome: string;
  porId: ReadonlyMap<string, OfertaAluno>;
  acoes: AcoesSemana;
  aoTrocar?: () => void;
  idBase: string;
}

function trazerAVista(el: HTMLElement | null | undefined) {
  const caixa = el?.closest<HTMLElement>(".mz-folha-conteudo");
  if (!el || !caixa) return;
  const e = el.getBoundingClientRect();
  const c = caixa.getBoundingClientRect();
  if (e.top < c.top) caixa.scrollTop -= c.top - e.top;
  else if (e.bottom > c.bottom) caixa.scrollTop += Math.min(e.bottom - c.bottom, e.top - c.top);
}

export function DetalheEquivalente({
  disciplina,
  cargas,
  local,
  observacoes,
  aviso,
}: {
  disciplina: DisciplinaNaEquivalencia;
  cargas: string | null;
  local?: string | null;
  observacoes: string | null;
  aviso?: string | null;
}) {
  return (
    <>
      <li>
        {disciplina.nome} · {disciplina.cursoCurriculo}
      </li>
      <li>{[cargas ?? horas(disciplina.horas), local].filter(Boolean).join(" · ")}</li>
      {observacoes ? <li className="mz-oferta-obs">{observacoes}</li> : null}
      {aviso ? <li>{aviso}</li> : null}
    </>
  );
}

export function ConteudoOndeMaisCursar({ turma, r, periodoNome, porId, acoes, aoTrocar, idBase }: PropsConteudo) {
  const codigo = turma.equivalente?.origem.codigo ?? turma.codigo;
  const comEquivalencia = Boolean(turma.equivalente) || temEquivalencia(r);
  const [aberta, setAberta] = useState<string | null>(null);
  const [todas, setTodas] = useState(false);
  const alternar = (id: string) => setAberta((a) => (a === id ? null : id));
  const idEquivalente = (turmaId: string) => `${idBase}-eq-${turmaId}`;

  useEffect(() => {
    if (aberta) trazerAVista(document.getElementById(aberta)?.closest("li"));
  }, [aberta]);
  const primeiraDasDemais = r.demaisEquivalentes[0]?.turma.id;
  useEffect(() => {
    if (!todas || !primeiraDasDemais) return;
    const botao = document.getElementById(`${idBase}-eq-${primeiraDasDemais}-botao`);
    botao?.focus({ preventScroll: true });
    trazerAVista(botao);
  }, [todas, primeiraDasDemais, idBase]);

  const equivalentes = todas ? [...r.equivalentes, ...r.demaisEquivalentes] : r.equivalentes;
  const tamanho = "compacto" as const;
  const trocar = async (t: Parameters<AcoesSemana["trocar"]>[0]) => {
    if (await acoes.trocar(t)) aoTrocar?.();
  };
  const naSemana = (
    <Alternativa
      rotulo={turma.equivalente ? `${turma.codigo} · Turma ${turma.turma}` : `Turma ${turma.turma}`}
      horarios={formatarHorarios(turma.horarios)}
      estado={<EstadoAlternativa choques={r.choques} />}
      extra={<Selo status="na-sua-semana" />}
    />
  );

  return (
    <div className="mz-onde-colunas">
      <GrupoAlternativas id={`${idBase}-turmas`} titulo="Turmas">
        {turma.equivalente ? null : naSemana}
        {r.outrasTurmas.map(({ oferta, conflito }) => {
          const o = porId.get(oferta.id)!;
          const mesma = o.disciplina.codigo === codigo;
          return (
            <Alternativa
              key={o.id}
              rotulo={mesma ? `Turma ${o.turma}` : `${o.disciplina.codigo} · Turma ${o.turma}`}
              horarios={formatarHorarios(o.horarios)}
              estado={<EstadoAlternativa choques={conflito} />}
              acao={
                <Botao
                  variante="secundario"
                  tamanho={tamanho}
                  icone="arrow-right-arrow-left"
                  carregando={acoes.pendentes.has(o.id)}
                  aria-label={`Trocar para a turma ${o.turma} de ${o.disciplina.codigo}`}
                  onClick={() => trocar({ vinculoId: turma.vinculoId, ofertaId: o.id, texto: `Trocada para a turma ${o.turma}.` })}
                >
                  Trocar
                </Botao>
              }
            />
          );
        })}
        {r.outrasTurmas.length ? null : (
          <li className="mz-alternativa mz-alternativa--nota">
            {turma.equivalente ? `Sem turma de ${codigo} em ${periodoNome}` : `Sem outra turma em ${periodoNome}`}
          </li>
        )}
      </GrupoAlternativas>

      <GrupoAlternativas id={`${idBase}-equivalentes`} titulo="Equivalentes" nota={comEquivalencia ? AVISO_EQUIVALENTES : null}>
        {turma.equivalente ? naSemana : null}
        {equivalentes.map((op) => {
          const id = idEquivalente(op.turma.id);
          const t = op.turma;
          const saldo = saldoDeVagas(t.vagas, t.vagasOcupadas);
          return (
            <AlternativaComDetalhe
              key={t.id}
              id={id}
              rotulo={`${op.disciplina.codigo} · Turma ${t.turma}`}
              horarios={formatarHorarios(t.horarios)}
              estado={<EstadoAlternativa choques={op.conflito} />}
              extra={saldo?.cheia ? <Selo rotulo="Cheia" tom="atencao" prefixo="" /> : null}
              aberta={aberta === id}
              aoAlternar={() => alternar(id)}
              detalhe={
                <DetalheEquivalente
                  disciplina={op.disciplina}
                  cargas={op.cargas}
                  local={
                    [t.sala, t.professor || DOCENTE_A_DEFINIR, t.campus, t.modalidade, saldo?.cheia ? null : saldo?.texto]
                      .filter(Boolean)
                      .join(" · ") || null
                  }
                  observacoes={op.observacoes}
                  aviso={avisoDaMatricula([t])}
                />
              }
              acao={
                <Botao
                  variante="secundario"
                  tamanho={tamanho}
                  icone="arrow-right-arrow-left"
                  carregando={acoes.pendentes.has(t.id)}
                  aria-label={`Trocar ${codigo} por ${op.disciplina.codigo}, turma ${t.turma}`}
                  onClick={() =>
                    trocar({
                      vinculoId: turma.vinculoId,
                      ofertaId: t.id,
                      equivalenciaId: op.equivalenciaId,
                      texto: `Trocada por ${op.disciplina.codigo}, turma ${t.turma}.`,
                    })
                  }
                >
                  Trocar
                </Botao>
              }
            />
          );
        })}
        {r.maisEquivalentes && !todas ? (
          <li className="mz-alternativa">
            <div className="mz-alternativa-linha">
              <button type="button" className="mz-link-botao" onClick={() => setTodas(true)}>
                Mais {plural(r.maisEquivalentes, "turma", "turmas")}
              </button>
            </div>
          </li>
        ) : null}
        {r.semTurma.map((s) => {
          const id = `${idBase}-sem-${s.disciplina.id}`;
          return (
            <AlternativaComDetalhe
              key={s.disciplina.id}
              id={id}
              rotulo={s.disciplina.codigo}
              horarios={<span className="mz-alternativa-nota">{SEM_HORARIO}</span>}
              aberta={aberta === id}
              aoAlternar={() => alternar(id)}
              detalhe={<DetalheEquivalente disciplina={s.disciplina} cargas={s.cargas} observacoes={s.observacoes} />}
            />
          );
        })}
        {r.semTurma.length ? <li className="mz-alternativa mz-alternativa--nota">{ORIENTACAO_SEM_HORARIO}</li> : null}
        {r.outrasEquivalencias ? (
          <li className="mz-alternativa mz-alternativa--nota">
            Mais {plural(r.outrasEquivalencias, "equivalência combinada", "equivalências combinadas")} em{" "}
            <Link className="mz-link" href={`/aluno/equivalencias?q=${encodeURIComponent(codigo)}`}>
              Equivalências
            </Link>
          </li>
        ) : null}
        {r.doCurriculo ? (
          <li className="mz-alternativa mz-alternativa--nota">
            Esta disciplina tem mais {plural(r.doCurriculo, "equivalência", "equivalências")} sem horário aqui.{" "}
            <Link className="mz-link" href={`/aluno/equivalencias?q=${encodeURIComponent(codigo)}`}>
              Ver em Equivalências
            </Link>
            .
          </li>
        ) : null}
        {comEquivalencia ? null : (
          <li className="mz-alternativa mz-alternativa--nota">
            Sem equivalência cadastrada aqui. Confira em{" "}
            <Link className="mz-link" href={`/aluno/equivalencias?q=${encodeURIComponent(codigo)}`}>
              Equivalências
            </Link>
            .
          </li>
        )}
      </GrupoAlternativas>
    </div>
  );
}

