import type { DiaSemana } from "@prisma/client";

import { DIA_SEMANA_ROTULOS } from "./rotulos";
import { temConflito, type HorarioMinimo } from "./conflito";

export interface BlocoOferta extends HorarioMinimo {
  id: string;
  ofertaId: string;
  ofertaRotulo: string;
}

export interface IntersecaoConflito {
  diaSemana: DiaSemana;
  inicio: string;
  fim: string;
}

export interface ConflitoDetalhado {
  chave: string;
  ofertaA: { id: string; rotulo: string };
  ofertaB: { id: string; rotulo: string };
  intersecoes: IntersecaoConflito[];
}

function maiorDeDois(a: string, b: string): string {
  return a > b ? a : b;
}

function menorDeDois(a: string, b: string): string {
  return a < b ? a : b;
}

export function detalharConflitos(blocos: BlocoOferta[]): ConflitoDetalhado[] {
  const mapa = new Map<string, ConflitoDetalhado>();

  for (let i = 0; i < blocos.length; i++) {
    for (let j = i + 1; j < blocos.length; j++) {
      const a = blocos[i];
      const b = blocos[j];

      if (a.ofertaId === b.ofertaId) continue;
      if (!temConflito(a, b)) continue;

      const [primeiro, segundo] =
        a.ofertaRotulo.localeCompare(b.ofertaRotulo, "pt-BR") <= 0
          ? [a, b]
          : [b, a];
      const idsOrdenados =
        primeiro.ofertaId < segundo.ofertaId
          ? [primeiro.ofertaId, segundo.ofertaId]
          : [segundo.ofertaId, primeiro.ofertaId];
      const chave = `${idsOrdenados[0]}__${idsOrdenados[1]}`;

      const intersecao: IntersecaoConflito = {
        diaSemana: a.diaSemana,
        inicio: maiorDeDois(a.horaInicio, b.horaInicio),
        fim: menorDeDois(a.horaFim, b.horaFim),
      };

      const existente = mapa.get(chave);
      if (existente) {
        existente.intersecoes.push(intersecao);
      } else {
        mapa.set(chave, {
          chave,
          ofertaA: { id: primeiro.ofertaId, rotulo: primeiro.ofertaRotulo },
          ofertaB: { id: segundo.ofertaId, rotulo: segundo.ofertaRotulo },
          intersecoes: [intersecao],
        });
      }
    }
  }

  return [...mapa.values()];
}

export function formatarIntersecao(i: IntersecaoConflito): string {
  return `${DIA_SEMANA_ROTULOS[i.diaSemana]}, ${i.inicio} às ${i.fim}`;
}

export function formatarConflito(c: ConflitoDetalhado): string {
  const janelas = c.intersecoes.map(formatarIntersecao).join("; ");
  return `${janelas}: ${c.ofertaA.rotulo} conflita com ${c.ofertaB.rotulo}.`;
}
