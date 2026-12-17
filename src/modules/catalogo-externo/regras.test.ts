import { describe, expect, it } from "vitest";

import { decidirTravaDaExterna } from "./regras";

const sem = { codigo: null, cargaHoraria: 60, ementa: "Texto" };
const com = { codigo: "MAT101", cargaHoraria: 60, ementa: "Texto" };
const decidida = { temAnaliseDecidida: true, confirmouCompletarCodigo: true };

describe("decidirTravaDaExterna", () => {
  it("sem análise decidida, nada trava", () => {
    expect(decidirTravaDaExterna(com, { ...com, cargaHoraria: 80 }, { temAnaliseDecidida: false, confirmouCompletarCodigo: false })).toBe(
      "livre",
    );
  });
  it("sem mudança acadêmica, é livre mesmo com análise decidida", () => {
    expect(decidirTravaDaExterna(com, com, decidida)).toBe("livre");
  });
  it("completar o código vazio, com confirmação, passa", () => {
    expect(decidirTravaDaExterna(sem, { ...sem, codigo: "MAT101" }, decidida)).toBe("completa-codigo");
    expect(decidirTravaDaExterna({ ...sem, codigo: "  " }, { ...sem, codigo: "MAT101" }, decidida)).toBe("completa-codigo");
  });
  it("completar o código sem confirmação pede a confirmação", () => {
    expect(decidirTravaDaExterna(sem, { ...sem, codigo: "MAT101" }, { ...decidida, confirmouCompletarCodigo: false })).toBe(
      "exige-confirmacao",
    );
  });
  it("trocar um código que já existe continua travado", () => {
    expect(decidirTravaDaExterna(com, { ...com, codigo: "MAT102" }, decidida)).toBe("travada");
  });
  it("completar o código junto com carga ou ementa continua travado", () => {
    expect(decidirTravaDaExterna(sem, { ...sem, codigo: "MAT101", cargaHoraria: 90 }, decidida)).toBe("travada");
    expect(decidirTravaDaExterna(sem, { ...sem, codigo: "MAT101", ementa: "Outro" }, decidida)).toBe("travada");
  });
  it("apagar o código travado, ou mudar só a carga, continua travado", () => {
    expect(decidirTravaDaExterna(com, { ...com, codigo: null }, decidida)).toBe("travada");
    expect(decidirTravaDaExterna(sem, { ...sem, cargaHoraria: 90 }, decidida)).toBe("travada");
  });

  it("a ementa com CRLF do formulário e com LF do banco é a mesma", () => {
    const lf = { ...sem, ementa: "Linha 1\nLinha 2" };
    const crlf = "Linha 1\r\nLinha 2";
    expect(decidirTravaDaExterna(lf, { ...lf, ementa: crlf }, decidida)).toBe("livre");
    expect(decidirTravaDaExterna(lf, { ...lf, codigo: "MAT101", ementa: crlf }, decidida)).toBe("completa-codigo");
  });
  it("ementa vazia e nula são a mesma", () => {
    expect(decidirTravaDaExterna({ ...sem, ementa: null }, { ...sem, ementa: "" }, decidida)).toBe("livre");
  });
  it("sem análise decidida e sem confirmação, completar o código é livre", () => {
    expect(decidirTravaDaExterna(sem, { ...sem, codigo: "MAT101" }, { temAnaliseDecidida: false, confirmouCompletarCodigo: false })).toBe(
      "livre",
    );
  });
});
