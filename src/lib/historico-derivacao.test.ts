import { StatusHistorico } from "@prisma/client";
import { describe, expect, it } from "vitest";

import { derivarProgresso } from "./historico-derivacao";

const LIBERADAS = new Set(["d1"]);
const BLOQUEADAS = new Map([["d1", ["d0"]]]);

function disciplina(status: StatusHistorico | null) {
  return { id: "d1", registro: status ? { status } : null };
}

describe("derivarProgresso", () => {
  it.each([
    [StatusHistorico.APROVADA, "APROVADA"],
    [StatusHistorico.REPROVADA, "REPROVADA"],
    [StatusHistorico.CURSANDO, "CURSANDO"],
  ] as const)("o registro %s vence a análise de pré-requisitos", (status, esperado) => {
    expect(derivarProgresso(disciplina(status), LIBERADAS, BLOQUEADAS)).toBe(esperado);
  });

  it("sem registro, liberada vence bloqueada", () => {
    expect(derivarProgresso(disciplina(null), LIBERADAS, BLOQUEADAS)).toBe("LIBERADA");
  });

  it("registro pendente segue a análise de pré-requisitos", () => {
    expect(derivarProgresso(disciplina(StatusHistorico.PENDENTE), new Set(), BLOQUEADAS)).toBe(
      "BLOQUEADA",
    );
  });

  it("fora das duas listas, fica pendente", () => {
    expect(derivarProgresso(disciplina(null), new Set(), new Map())).toBe("PENDENTE");
  });
});
