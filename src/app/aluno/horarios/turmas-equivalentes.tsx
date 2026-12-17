"use client";

import type { ReactNode } from "react";

import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { plural } from "@/lib/contagem";
import { avisoDaMatricula } from "@/modules/aluno/onde-mais-cursar";
import { formatarHorarios } from "@/modules/aluno/semana";
import type { TurmaEquivalenteNaLista } from "@/modules/aluno/turmas-equivalentes";
import { DOCENTE_A_DEFINIR } from "@/modules/ofertas/visao";

import { LinhaTurma, LugarDaTurma, SaldoDaTurma, SituacaoDaTurma, type FormaCartao } from "./cartao-turmas";
import { ControleFila } from "./fila-turma";
import { AVISO_EQUIVALENTES } from "./onde-mais-cursar";

function DetalheDaEquivalente({ t }: { t: TurmaEquivalenteNaLista }) {
  return (
    <>
      <span className="mz-turma-equivalente-linha">
        {[t.disciplina.nome, t.disciplina.cursoCurriculo, t.cargas].filter(Boolean).join(" · ")}
      </span>
      {t.observacoes ? <span className="mz-turma-equivalente-linha mz-oferta-obs">{t.observacoes}</span> : null}
      {t.turma.soAlunosDoCurso ? <span className="mz-turma-equivalente-linha">{avisoDaMatricula([t.turma])}</span> : null}
    </>
  );
}

function LinhaCombinadas({ codigo, outras }: { codigo: string; outras: number }) {
  return (
    <p className="mz-turmas-equivalentes-nota">
      Mais {plural(outras, "equivalência combinada", "equivalências combinadas")} em{" "}
      <Link className="mz-link" href={`/aluno/equivalencias?q=${encodeURIComponent(codigo)}`}>
        Equivalências
      </Link>
    </p>
  );
}

export function EquivalenciasCombinadas({ codigo, outras }: { codigo: string; outras: number }) {
  return (
    <div className="mz-turmas-equivalentes">
      <LinhaCombinadas codigo={codigo} outras={outras} />
    </div>
  );
}

export function TurmasEquivalentes({
  codigo,
  lista,
  outras,
  forma,
  publicado,
  botao,
}: {
  codigo: string;
  lista: readonly TurmaEquivalenteNaLista[];
  outras: number;
  forma: FormaCartao;
  publicado: boolean;
  botao: (t: TurmaEquivalenteNaLista) => ReactNode;
}) {
  return (
    <div className="mz-turmas-equivalentes" role="group" aria-label={`Turmas equivalentes a ${codigo}`}>
      <p className="mz-turmas-equivalentes-titulo">Turmas equivalentes</p>
      <p className="mz-turmas-equivalentes-nota">{AVISO_EQUIVALENTES}</p>
      <ul className="mz-turmas-lista">
        {lista.map((t) => (
          <LinhaTurma
            key={t.turma.id}
            forma={forma}
            turma={`${t.disciplina.codigo} · Turma ${t.turma.turma}`}
            extra={<SaldoDaTurma vagas={t.turma.vagas} ocupadas={t.turma.vagasOcupadas} />}
            horarios={formatarHorarios(t.turma.horarios)}
            lugar={<LugarDaTurma sala={t.turma.sala} embaixo={[t.turma.professor || DOCENTE_A_DEFINIR, t.turma.modalidade]} />}
            detalhe={<DetalheDaEquivalente t={t} />}
            situacao={<SituacaoDaTurma item={t} publicado={publicado} />}
            acao={botao(t)}
            fila={<ControleFila ofertaId={t.turma.id} codigo={t.disciplina.codigo} turma={t.turma.turma} />}
          />
        ))}
      </ul>
      {outras ? <LinhaCombinadas codigo={codigo} outras={outras} /> : null}
    </div>
  );
}
