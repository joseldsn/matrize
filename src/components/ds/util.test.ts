import { describe, expect, it } from "vitest";

import { horasDaGrade } from "./util";

describe("horas da grade", () => {
  it("sem aula, o padrão", () => {
    expect(horasDaGrade([])).toEqual({ inicio: "07:00", fim: "23:00" });
    expect(horasDaGrade([], { inicio: "08:00", fim: "18:00" })).toEqual({ inicio: "08:00", fim: "18:00" });
  });

  it("da hora cheia antes da primeira aula à hora cheia depois da última", () => {
    const noturno = [
      { inicio: "19:00", fim: "20:40" },
      { inicio: "20:50", fim: "22:30" },
    ];
    expect(horasDaGrade(noturno)).toEqual({ inicio: "19:00", fim: "23:00" });
    expect(horasDaGrade([{ inicio: "07:10", fim: "08:50" }, { inicio: "13:10", fim: "14:50" }])).toEqual({
      inicio: "07:00",
      fim: "15:00",
    });
  });

  it("aula que acaba na hora cheia não ganha uma hora a mais", () => {
    expect(horasDaGrade([{ inicio: "08:00", fim: "10:00" }])).toEqual({ inicio: "08:00", fim: "10:00" });
  });

  it("não passa da meia-noite", () => {
    expect(horasDaGrade([{ inicio: "22:00", fim: "23:30" }])).toEqual({ inicio: "22:00", fim: "24:00" });
  });
});
