import type { StatusPeriodo } from "@prisma/client";

import { listaPorExtenso, plural } from "@/lib/contagem";
import type { AvaliacaoExclusao } from "@/modules/matrizes/exclusao";

export interface LigacoesPeriodo {
  planejamentos: number;
  ofertasPlanejadas: number;
  naFila: number;
  ofertas: number;
  horarios: number;
}

function dadosDeAluno(planejamentos: number, naFila: number): { ha: string; ficam: string } {
  const p = plural(planejamentos, "planejamento de aluno", "planejamentos de alunos");
  const f = plural(naFila, "aluno na fila de espera", "alunos na fila de espera");
  if (naFila === 0) return { ha: `${p} com esta oferta`, ficam: "os planejamentos continuam como estão" };
  if (planejamentos === 0) return { ha: `${f} desta oferta`, ficam: "a fila de espera continua como está" };
  return { ha: `${p} com esta oferta e ${f}`, ficam: "os planejamentos e a fila de espera continuam como estão" };
}

export function avaliarExclusaoPeriodo(l: LigacoesPeriodo, status: StatusPeriodo): AvaliacaoExclusao {
  const planejamentos = Math.max(l.planejamentos, l.ofertasPlanejadas);
  if (planejamentos > 0 || l.naFila > 0) {
    const { ha, ficam } = dadosDeAluno(planejamentos, l.naFila);
    const saida =
      status === "ARQUIVADO"
        ? `A oferta já está arquivada: fica somente leitura, e ${ficam}.`
        : `Arquive a oferta: ela fica somente leitura, e ${ficam}.`;
    return { permitido: false, recusa: `Há ${ha}. ${saida}` };
  }
  if (l.ofertas === 0) return { permitido: true, consequencias: ["a oferta é apagada; ela não tem turmas"] };
  const junto = [
    plural(l.ofertas, "turma", "turmas"),
    l.horarios > 0 ? plural(l.horarios, "horário de aula", "horários de aula") : null,
  ].filter((x): x is string => Boolean(x));
  return { permitido: true, consequencias: [`a oferta é apagada com ${listaPorExtenso(junto)}`] };
}
