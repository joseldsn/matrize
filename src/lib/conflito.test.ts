import type { DiaSemana } from "@prisma/client";
import { describe, expect, it } from "vitest";

import { detectarConflitos, ofertaTemConflitoInterno, temConflito } from "./conflito";
import { detalharConflitos, formatarConflito, type BlocoOferta } from "./conflito-detalhe";

function h(diaSemana: DiaSemana, horaInicio: string, horaFim: string) {
  return { diaSemana, horaInicio, horaFim };
}

describe("temConflito", () => {
  it("aula que termina às 20:50 não conflita com a que começa às 20:50", () => {
    expect(temConflito(h("SEGUNDA", "19:00", "20:50"), h("SEGUNDA", "20:50", "22:30"))).toBe(
      false,
    );
    expect(temConflito(h("SEGUNDA", "20:50", "22:30"), h("SEGUNDA", "19:00", "20:50"))).toBe(
      false,
    );
  });

  it("sobreposição parcial no mesmo dia conflita", () => {
    expect(temConflito(h("TERCA", "19:00", "20:50"), h("TERCA", "20:00", "21:40"))).toBe(true);
  });

  it("intervalo contido no outro conflita", () => {
    expect(temConflito(h("QUARTA", "08:00", "11:40"), h("QUARTA", "09:00", "09:50"))).toBe(true);
  });

  it("mesmo horário em dias diferentes não conflita", () => {
    expect(temConflito(h("QUINTA", "08:00", "09:40"), h("SEXTA", "08:00", "09:40"))).toBe(false);
  });
});

describe("detectarConflitos", () => {
  it("devolve cada par conflitante uma vez, na ordem da lista", () => {
    const a = h("SEGUNDA", "08:00", "09:40");
    const b = h("SEGUNDA", "09:00", "10:40");
    const c = h("SEGUNDA", "10:40", "12:20");
    const d = h("SEGUNDA", "10:00", "11:00");
    expect(detectarConflitos([a, b, c, d])).toEqual([
      [a, b],
      [b, d],
      [c, d],
    ]);
  });

  it("lista sem sobreposição não tem conflito", () => {
    expect(
      detectarConflitos([h("SEGUNDA", "19:00", "20:50"), h("SEGUNDA", "20:50", "22:30")]),
    ).toEqual([]);
  });
});

describe("ofertaTemConflitoInterno", () => {
  it("acusa dois horários da mesma oferta que se sobrepõem", () => {
    expect(
      ofertaTemConflitoInterno([h("SEGUNDA", "08:00", "09:40"), h("SEGUNDA", "09:00", "10:40")]),
    ).toBe(true);
  });

  it("aceita horários em dias diferentes", () => {
    expect(
      ofertaTemConflitoInterno([h("SEGUNDA", "08:00", "09:40"), h("QUARTA", "08:00", "09:40")]),
    ).toBe(false);
  });
});

describe("detalharConflitos", () => {
  function bloco(
    id: string,
    ofertaId: string,
    ofertaRotulo: string,
    diaSemana: DiaSemana,
    horaInicio: string,
    horaFim: string,
  ): BlocoOferta {
    return { id, ofertaId, ofertaRotulo, diaSemana, horaInicio, horaFim };
  }

  it("agrupa as janelas de um mesmo par de ofertas e ordena pelo nome", () => {
    const blocos = [
      bloco("h1", "o2", "Redes (Turma B)", "SEGUNDA", "09:00", "10:40"),
      bloco("h2", "o1", "Banco de Dados (Turma A)", "SEGUNDA", "08:00", "09:40"),
      bloco("h3", "o2", "Redes (Turma B)", "QUARTA", "14:00", "15:40"),
      bloco("h4", "o1", "Banco de Dados (Turma A)", "QUARTA", "15:00", "16:40"),
    ];
    const conflitos = detalharConflitos(blocos);

    expect(conflitos).toHaveLength(1);
    expect(conflitos[0].chave).toBe("o1__o2");
    expect(conflitos[0].ofertaA.rotulo).toBe("Banco de Dados (Turma A)");
    expect(conflitos[0].intersecoes).toEqual([
      { diaSemana: "SEGUNDA", inicio: "09:00", fim: "09:40" },
      { diaSemana: "QUARTA", inicio: "15:00", fim: "15:40" },
    ]);
    expect(formatarConflito(conflitos[0])).toBe(
      "Segunda, 09:00 às 09:40; Quarta, 15:00 às 15:40: Banco de Dados (Turma A) conflita com Redes (Turma B).",
    );
  });

  it("ignora horários da mesma oferta e aulas encostadas", () => {
    const blocos = [
      bloco("h1", "o1", "Banco de Dados (Turma A)", "SEGUNDA", "19:00", "20:50"),
      bloco("h2", "o1", "Banco de Dados (Turma A)", "SEGUNDA", "20:00", "21:40"),
      bloco("h3", "o2", "Redes (Turma B)", "SEGUNDA", "21:40", "22:30"),
    ];
    expect(detalharConflitos(blocos)).toEqual([]);
  });
});
