import { describe, expect, it } from "vitest";

import { codigoDaExterna, codigosDoLadoExterno, rotuloDaExterna } from "./codigo-externa";

describe("código da disciplina externa nas listas", () => {
  it("mostra o código, ou (sem código) quando falta", () => {
    expect(codigoDaExterna("MAT101")).toBe("MAT101");
    expect(codigoDaExterna(null)).toBe("(sem código)");
    expect(codigoDaExterna("  ")).toBe("(sem código)");
  });
  it("rótulo curto: código, ou nome com (sem código)", () => {
    expect(rotuloDaExterna({ codigo: "MAT101", nome: "Cálculo 1" })).toBe("MAT101");
    expect(rotuloDaExterna({ codigo: null, nome: "Cálculo 1" })).toBe("Cálculo 1 (sem código)");
  });
  it("junta os lados com +", () => {
    expect(
      codigosDoLadoExterno([
        { codigo: "A1", nome: "A" },
        { codigo: null, nome: "B" },
      ]),
    ).toBe("A1 + B (sem código)");
  });
});
