import { describe, expect, it } from "vitest";

import {
  avaliarExclusaoInstituicao,
  citacoesDaDisciplina,
  localDaInstituicao,
  metaDaDisciplinaExterna,
  motivoSemNovaDisciplina,
  motivoSemNovoCurso,
  nomeCurtoDaInstituicao,
  opcoesDePeriodo,
  resumoDaInstituicao,
  resumoDoCurso,
  textosDaAtivacao,
} from "./visao";

describe("linhas do catálogo", () => {
  it("local, nome curto e resumos", () => {
    expect(localDaInstituicao("Uberlândia", "MG")).toBe("Uberlândia, MG");
    expect(localDaInstituicao(null, "MG")).toBe("MG");
    expect(localDaInstituicao("  ", null)).toBeNull();
    expect(nomeCurtoDaInstituicao({ sigla: "FAMO", nome: "Faculdade Modelo do Triângulo" })).toBe("FAMO");
    expect(nomeCurtoDaInstituicao({ sigla: null, nome: "Faculdade Modelo" })).toBe("Faculdade Modelo");
    expect(resumoDaInstituicao(2, 14)).toBe("2 cursos · 14 disciplinas");
    expect(resumoDaInstituicao(1, 1)).toBe("1 curso · 1 disciplina");
    expect(resumoDoCurso("Bacharelado", 12)).toBe("Bacharelado · 12 disciplinas");
    expect(resumoDoCurso(null, 0)).toBe("0 disciplinas");
  });

  it("meta da disciplina mostra o que existe e a falta da ementa", () => {
    expect(metaDaDisciplinaExterna({ periodo: 1, ano: 2023, temEmenta: true })).toBe("1º período · ano 2023");
    expect(metaDaDisciplinaExterna({ periodo: 5, ano: null, temEmenta: false })).toBe("5º período · sem ementa");
    expect(metaDaDisciplinaExterna({ periodo: null, ano: null, temEmenta: true })).toBe("");
  });

  it("instituição ou curso inativos não recebem curso nem disciplina, com o motivo", () => {
    expect(motivoSemNovoCurso(true)).toBeNull();
    expect(motivoSemNovoCurso(false)).toBe("Reative a instituição para adicionar cursos.");
    expect(motivoSemNovaDisciplina(true, true)).toBeNull();
    expect(motivoSemNovaDisciplina(false, true)).toBe("Reative a instituição para adicionar disciplinas.");
    expect(motivoSemNovaDisciplina(true, false)).toBe("Reative o curso para adicionar disciplinas.");
  });

  it("análises que citam a disciplina, de todos os cursos", () => {
    expect(citacoesDaDisciplina(0)).toBe("Nenhuma análise cita esta disciplina.");
    expect(citacoesDaDisciplina(1)).toBe("1 análise cita esta disciplina, somando todos os cursos.");
    expect(citacoesDaDisciplina(3)).toBe("3 análises citam esta disciplina, somando todos os cursos.");
  });

  it("período de 1º a 12º, estendido até o valor atual", () => {
    expect(opcoesDePeriodo()).toHaveLength(12);
    expect(opcoesDePeriodo(3)[2]).toEqual({ valor: "3", rotulo: "3º período" });
    expect(opcoesDePeriodo(15).at(-1)).toEqual({ valor: "15", rotulo: "15º período" });
  });
});

describe("exclusão de instituição", () => {
  it("com análise, recusa e oferece inativar só para a ativa", () => {
    expect(avaliarExclusaoInstituicao({ analises: 3, cursos: 2, disciplinas: 14, ativa: true })).toEqual({
      permitido: false,
      recusa: "3 análises de equivalência citam disciplinas desta instituição. Inative a instituição para preservar o histórico.",
      podeInativar: true,
    });
    const inativa = avaliarExclusaoInstituicao({ analises: 1, cursos: 1, disciplinas: 1, ativa: false });
    expect(inativa).toEqual({
      permitido: false,
      recusa: "1 análise de equivalência cita disciplinas desta instituição. Ela já está inativa e fica fora das análises novas.",
      podeInativar: false,
    });
  });

  it("sem análise, diz o que sai junto", () => {
    expect(avaliarExclusaoInstituicao({ analises: 0, cursos: 2, disciplinas: 14, ativa: true })).toEqual({
      permitido: true,
      consequencias: ["a instituição é apagada com 2 cursos e 14 disciplinas"],
    });
    expect(avaliarExclusaoInstituicao({ analises: 0, cursos: 0, disciplinas: 0, ativa: false })).toEqual({
      permitido: true,
      consequencias: ["a instituição é apagada; não há curso nem disciplina cadastrados nela"],
    });
  });
});

describe("inativar e reativar", () => {
  it("títulos, botões e o que acontece", () => {
    const inst = textosDaAtivacao("instituicao", "FAMO", false);
    expect(inst.titulo).toBe("Inativar a instituição FAMO?");
    expect(inst.confirmar).toBe("Inativar instituição");
    expect(inst.consequencias).toContain("a instituição sai dos seletores de análises novas");
    expect(textosDaAtivacao("curso", "Ciência da Computação", true).titulo).toBe("Reativar o curso Ciência da Computação?");
    expect(textosDaAtivacao("disciplina", "FAMO101", false).consequencias).toEqual([
      "a disciplina sai dos seletores de análises novas",
      "as análises que já a citam continuam como estão",
    ]);
  });
});
