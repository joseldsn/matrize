// Há conflito no mesmo dia quando aFim > bInicio e bFim > aInicio. Aulas que só se encostam, como uma
// que termina às 09:40 e outra que começa às 09:40, não conflitam.

import type { DiaSemana } from "@prisma/client";

export interface HorarioMinimo {
  diaSemana: DiaSemana;
  horaInicio: string;
  horaFim: string;
}

export function temConflito(a: HorarioMinimo, b: HorarioMinimo): boolean {
  if (a.diaSemana !== b.diaSemana) return false;
  return a.horaFim > b.horaInicio && b.horaFim > a.horaInicio;
}

export function detectarConflitos<T extends HorarioMinimo>(
  horarios: T[],
): Array<[T, T]> {
  const conflitos: Array<[T, T]> = [];
  for (let i = 0; i < horarios.length; i++) {
    for (let j = i + 1; j < horarios.length; j++) {
      if (temConflito(horarios[i], horarios[j])) {
        conflitos.push([horarios[i], horarios[j]]);
      }
    }
  }
  return conflitos;
}

export function ofertaTemConflitoInterno(horarios: HorarioMinimo[]): boolean {
  return detectarConflitos(horarios).length > 0;
}
