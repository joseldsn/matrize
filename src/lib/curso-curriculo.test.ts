import { describe, expect, it } from "vitest";

import { curriculoDaMatriz, rotuloCursoCurriculo } from "./curso-curriculo";

describe("curso e currículo da equivalente", () => {
  it("tira o currículo do padrão ano-semestre do nome da matriz", () => {
    expect(rotuloCursoCurriculo("Ciência da Computação", "BCC 2023-1")).toBe("Ciência da Computação, currículo 2023-1");
    expect(rotuloCursoCurriculo("Sistemas de Informação", "BSI 2016-1")).toBe("Sistemas de Informação, currículo 2016-1");
    expect(rotuloCursoCurriculo("Inteligência Artificial", "BIA 2026-1")).toBe("Inteligência Artificial, currículo 2026-1");
  });

  it("aceita os nomes com travessão gravados no banco, sem levar o travessão para a tela", () => {
    expect(rotuloCursoCurriculo("Ciência da Computação", "BCC — Currículo 2012-1")).toBe("Ciência da Computação, currículo 2012-1");
    expect(rotuloCursoCurriculo("Sistemas de Informação (Monte Carmelo)", "BSI Monte Carmelo — Currículo 2022-2")).toBe(
      "Sistemas de Informação (Monte Carmelo), currículo 2022-2",
    );
  });

  it("sem o padrão, mostra o nome da matriz com vírgula no lugar do travessão", () => {
    expect(rotuloCursoCurriculo("Sistemas de Informação", "SI 2024 (demo)")).toBe("Sistemas de Informação, SI 2024 (demo)");
    expect(rotuloCursoCurriculo("Ciência da Computação", "CC 2020")).toBe("Ciência da Computação, CC 2020");
    expect(rotuloCursoCurriculo("Sistemas de Informação", "BSI — Novo")).toBe("Sistemas de Informação, BSI, Novo");
    expect(rotuloCursoCurriculo("Sistemas de Informação", "BSI – Novo")).toBe("Sistemas de Informação, BSI, Novo");
  });

  it("não confunde mês, intervalo ou número maior com semestre", () => {
    expect(curriculoDaMatriz("BCC 2023-1")).toBe("2023-1");
    expect(curriculoDaMatriz("BCC 2023-12")).toBeNull();
    expect(curriculoDaMatriz("BCC 12023-1")).toBeNull();
    expect(curriculoDaMatriz("BCC 2023-3")).toBeNull();
    expect(curriculoDaMatriz("CC 2020")).toBeNull();
  });

  it("nunca devolve travessão", () => {
    const nomes = ["BCC — Currículo 2012-1", "BSI — Novo", "Matriz—sem espaço", "SI 2024 (demo)"];
    for (const nome of nomes) expect(rotuloCursoCurriculo("Curso — Teste", nome)).not.toMatch(/—/);
  });
});
