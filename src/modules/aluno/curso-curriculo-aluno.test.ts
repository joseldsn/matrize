import { describe, expect, it } from "vitest";

import { cursosDoLado, equivalenciaDoAluno } from "./equivalencias";

const disc = (id: string, curso: string, matriz: string) => ({
  id,
  codigo: id,
  nome: `Disciplina ${id}`,
  cargaHoraria: 60,
  periodoRecomendado: 1,
  tipo: "OBRIGATORIA" as const,
  cor: null,
  matriz: { id: matriz, nome: matriz, anoInicio: 2023, curso: { id: curso, nome: curso, codigo: "X", universidade: { sigla: "UFU" } } },
});

describe("curso e currículo no aluno", () => {
  it("cada disciplina traz o rótulo de curso e currículo, e o curso fica como estava", () => {
    const eq = equivalenciaDoAluno({
      id: "e",
      tipo: "TOTAL",
      cargaHoraria: null,
      observacoes: null,
      origem: [disc("a", "Sistemas de Informação", "BSI 2016-1")],
      equivalentes: [
        disc("b", "Ciência da Computação", "BCC — Currículo 2023-1"),
        disc("c", "Ciência da Computação", "BCC — Currículo 2023-1"),
      ],
    });
    expect(eq.equivalentes[0]?.cursoCurriculo).toBe("Ciência da Computação, currículo 2023-1");
    expect(eq.equivalentes[0]?.curso).toBe("Ciência da Computação");
    expect(cursosDoLado(eq.equivalentes)).toBe("Ciência da Computação, currículo 2023-1");
  });
});
