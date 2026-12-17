import type { StatusMatriz } from "@prisma/client";

import { listaPorExtenso, plural } from "@/lib/contagem";

export type AvaliacaoExclusao =
  | { permitido: false; recusa: string }
  | { permitido: true; consequencias: string[] };

export interface LigacoesMatriz {
  ofertas: number;
  periodosComOferta: string[];
  historicos: number;
  equivalencias: number;
  alunosNoPerfil: number;
  disciplinas: number;
  preRequisitos: number;
}

function ondeHaOfertas(periodos: string[], de: string): string {
  if (periodos.length === 0) return `turmas ${de}`;
  if (periodos.length === 1) return `turmas ${de} na oferta ${periodos[0]}`;
  if (periodos.length <= 3) return `turmas ${de} nas ofertas ${listaPorExtenso(periodos)}`;
  return `turmas ${de} em ${periodos.length} ofertas`;
}

export function avaliarExclusaoMatriz(l: LigacoesMatriz, status: StatusMatriz): AvaliacaoExclusao {
  const impedem = [
    l.ofertas > 0 ? ondeHaOfertas(l.periodosComOferta, "desta matriz") : null,
    l.historicos > 0 ? "histórico de alunos" : null,
    l.equivalencias > 0 ? "equivalências que usam disciplinas desta matriz" : null,
  ].filter((x): x is string => Boolean(x));
  if (impedem.length) {
    const saida =
      status === "ARQUIVADA"
        ? "A matriz já está arquivada: fica somente leitura, e quem a usa continua vendo o histórico."
        : "Arquive a matriz: ela fica somente leitura, e quem a usa continua vendo o histórico.";
    return { permitido: false, recusa: `Há ${listaPorExtenso(impedem)}. ${saida}` };
  }
  const junto = [
    l.disciplinas > 0 ? plural(l.disciplinas, "disciplina", "disciplinas") : null,
    l.preRequisitos > 0 ? plural(l.preRequisitos, "relação de pré-requisito", "relações de pré-requisito") : null,
  ].filter((x): x is string => Boolean(x));
  const consequencias = [
    junto.length ? `a matriz é apagada com ${listaPorExtenso(junto)}` : "a matriz é apagada; ela não tem disciplinas",
  ];
  if (l.alunosNoPerfil > 0) {
    consequencias.push(
      l.alunosNoPerfil === 1
        ? "1 aluno tem esta matriz no perfil e passa à matriz padrão do curso"
        : `${plural(l.alunosNoPerfil, "aluno", "alunos")} têm esta matriz no perfil e passam à matriz padrão do curso`,
    );
  }
  return { permitido: true, consequencias };
}

export interface LigacoesDisciplina {
  ofertas: number;
  periodosComOferta: string[];
  historicos: number;
  equivalencias: number;
  preRequisitos: number;
}

export function avaliarExclusaoDisciplina(l: LigacoesDisciplina): AvaliacaoExclusao {
  const impedem = [
    l.ofertas > 0 ? ondeHaOfertas(l.periodosComOferta, "desta disciplina") : null,
    l.historicos > 0 ? "histórico de alunos" : null,
    l.equivalencias > 0 ? "equivalências que usam esta disciplina" : null,
  ].filter((x): x is string => Boolean(x));
  if (impedem.length) {
    return {
      permitido: false,
      recusa: `Há ${listaPorExtenso(impedem)}. A disciplina fica na matriz enquanto esses registros existirem.`,
    };
  }
  return {
    permitido: true,
    consequencias: [
      "a disciplina sai da matriz",
      l.preRequisitos > 0
        ? `${plural(l.preRequisitos, "relação de pré-requisito sai", "relações de pré-requisito saem")} junto`
        : "ela não tem relações de pré-requisito",
    ],
  };
}

export function efeitoDaExclusaoDisciplina(preRequisitos: number): string {
  const relacoes =
    preRequisitos > 0
      ? `Remove também ${plural(preRequisitos, "relação de pré-requisito", "relações de pré-requisito")}. `
      : "";
  return `${relacoes}Só é possível enquanto a matriz está em rascunho.`;
}
