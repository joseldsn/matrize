import type { DiaSemana } from "@prisma/client";
import { describe, expect, it } from "vitest";

import {
  detectarConflitosDeRecurso,
  formatarConflitoRecurso,
  type OfertaRecurso,
} from "./conflito-recurso";

function oferta(
  ofertaId: string,
  ofertaRotulo: string,
  recurso: { professor?: string | null; sala?: string | null; campus?: string | null },
  ...horarios: Array<[DiaSemana, string, string]>
): OfertaRecurso {
  return {
    ofertaId,
    ofertaRotulo,
    professor: recurso.professor ?? null,
    sala: recurso.sala ?? null,
    campus: recurso.campus ?? null,
    horarios: horarios.map(([diaSemana, horaInicio, horaFim]) => ({
      diaSemana,
      horaInicio,
      horaFim,
    })),
  };
}

describe("detectarConflitosDeRecurso", () => {
  it("acusa o mesmo professor em duas ofertas ao mesmo tempo, sem diferenciar maiúsculas", () => {
    const conflitos = detectarConflitosDeRecurso([
      oferta("o2", "Redes (Turma B)", { professor: "prof. Carlos Souza" }, ["SEGUNDA", "09:00", "10:40"]),
      oferta("o1", "Banco de Dados (Turma A)", { professor: "Prof. Carlos Souza" }, ["SEGUNDA", "08:00", "09:40"]),
    ]);

    expect(conflitos).toEqual([
      {
        chave: "professor__o1__o2",
        tipo: "professor",
        recurso: "prof. Carlos Souza",
        ofertaA: { id: "o1", rotulo: "Banco de Dados (Turma A)" },
        ofertaB: { id: "o2", rotulo: "Redes (Turma B)" },
        intersecoes: [{ diaSemana: "SEGUNDA", inicio: "09:00", fim: "09:40" }],
      },
    ]);
  });

  it("acusa a mesma sala no mesmo campus e ignora a sala de mesmo nome em outro campus", () => {
    const conflitos = detectarConflitosDeRecurso([
      oferta("o1", "Algoritmos (Turma A)", { sala: "1B-201", campus: "Santa Mônica" }, ["TERCA", "19:00", "20:50"]),
      oferta("o2", "Cálculo I (Turma C)", { sala: "1b-201", campus: "santa mônica" }, ["TERCA", "20:00", "21:40"]),
      oferta("o3", "Física (Turma D)", { sala: "1B-201", campus: "Monte Carmelo" }, ["TERCA", "19:00", "20:50"]),
    ]);

    expect(conflitos).toHaveLength(1);
    expect(conflitos[0].tipo).toBe("sala");
    expect(conflitos[0].recurso).toBe("1B-201 · Santa Mônica");
    expect([conflitos[0].ofertaA.id, conflitos[0].ofertaB.id]).toEqual(["o1", "o2"]);
  });

  it("não acusa aulas encostadas nem sobreposição entre recursos diferentes", () => {
    expect(
      detectarConflitosDeRecurso([
        oferta("o1", "Algoritmos (Turma A)", { professor: "Profa. Lia Reis", sala: "1B-201" }, ["QUARTA", "19:00", "20:50"]),
        oferta("o2", "Cálculo I (Turma C)", { professor: "Profa. Lia Reis", sala: "1B-201" }, ["QUARTA", "20:50", "22:30"]),
        oferta("o3", "Física (Turma D)", { professor: "Prof. Rui Alves", sala: "3Q-102" }, ["QUARTA", "19:00", "20:50"]),
      ]),
    ).toEqual([]);
  });

  it("não conta professor nem sala em branco", () => {
    expect(
      detectarConflitosDeRecurso([
        oferta("o1", "Algoritmos (Turma A)", { professor: "  ", sala: "" }, ["SEXTA", "08:00", "09:40"]),
        oferta("o2", "Cálculo I (Turma C)", { professor: "  ", sala: "" }, ["SEXTA", "08:00", "09:40"]),
      ]),
    ).toEqual([]);
  });
});

describe("formatarConflitoRecurso", () => {
  it("monta a frase com o recurso, as ofertas e as janelas", () => {
    const [conflito] = detectarConflitosDeRecurso([
      oferta("o1", "Banco de Dados (Turma A)", { professor: "Prof. Carlos Souza" }, ["SEGUNDA", "08:00", "09:40"]),
      oferta("o2", "Redes (Turma B)", { professor: "Prof. Carlos Souza" }, ["SEGUNDA", "09:00", "10:40"]),
    ]);
    expect(formatarConflitoRecurso(conflito)).toBe(
      "Prof. Carlos Souza: Banco de Dados (Turma A) conflita com Redes (Turma B) - Segunda, 09:00 às 09:40.",
    );
  });
});
