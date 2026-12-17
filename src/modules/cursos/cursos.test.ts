import { describe, expect, it } from "vitest";

import { avaliarExclusaoCurso, type LigacoesCurso } from "./exclusao";
import { GRAUS, opcoesComExistentes, TURNOS } from "./opcoes";

const nada: LigacoesCurso = {
  historicos: 0,
  planejamentos: 0,
  naFila: 0,
  matrizes: 0,
  disciplinas: 0,
  periodos: 0,
  ofertas: 0,
  equivalencias: 0,
  coordenacoes: 0,
  alunosNoPerfil: 0,
};

describe("exclusão de curso", () => {
  it("dado de aluno recusa, com os números e a saída", () => {
    const r = avaliarExclusaoCurso({ ...nada, historicos: 15, planejamentos: 3, matrizes: 2 });
    expect(r).toEqual({
      permitido: false,
      recusa:
        "Há dados de alunos ligados a este curso: 15 registros de histórico e 3 planejamentos. Desative o curso para preservar esses dados.",
    });
    const um = avaliarExclusaoCurso({ ...nada, planejamentos: 1 });
    expect(um.permitido ? "" : um.recusa).toBe(
      "Há dados de alunos ligados a este curso: 1 planejamento. Desative o curso para preservar esses dados.",
    );
  });

  it("fila de espera de aluno recusa, sozinha ou com os outros dados", () => {
    expect(avaliarExclusaoCurso({ ...nada, naFila: 2, matrizes: 1, ofertas: 4 })).toEqual({
      permitido: false,
      recusa: "Há dados de alunos ligados a este curso: 2 entradas na fila de espera. Desative o curso para preservar esses dados.",
    });
    const todos = avaliarExclusaoCurso({ ...nada, historicos: 15, planejamentos: 3, naFila: 1 });
    expect(todos.permitido ? "" : todos.recusa).toBe(
      "Há dados de alunos ligados a este curso: 15 registros de histórico, 3 planejamentos e 1 entrada na fila de espera. " +
        "Desative o curso para preservar esses dados.",
    );
  });

  it("sem dado de aluno, lista o que sai junto e os alunos que ficam sem curso", () => {
    const r = avaliarExclusaoCurso({ ...nada, matrizes: 3, disciplinas: 120, periodos: 1, coordenacoes: 2, alunosNoPerfil: 5 });
    expect(r).toEqual({
      permitido: true,
      consequencias: [
        "o curso é apagado com 3 matrizes, 120 disciplinas, 1 oferta e 2 vínculos de coordenação",
        "5 alunos têm o curso no perfil e ficam sem curso",
      ],
    });
  });

  it("curso sem nada ligado", () => {
    expect(avaliarExclusaoCurso(nada)).toEqual({ permitido: true, consequencias: ["o curso é apagado; não há nada ligado a ele"] });
  });
});

describe("grau e turno em lista", () => {
  it("comuns primeiro, depois os já usados, sem repetir por caixa", () => {
    expect(opcoesComExistentes(GRAUS, ["bacharelado", "Licenciatura plena", null, " ", "Licenciatura plena"])).toEqual([
      "Bacharelado",
      "Licenciatura",
      "Tecnólogo",
      "Licenciatura plena",
    ]);
    expect(opcoesComExistentes(TURNOS, [])).toEqual(["Integral", "Matutino", "Vespertino", "Noturno"]);
  });
});
