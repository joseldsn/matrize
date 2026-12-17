import { describe, expect, it } from "vitest";

import { fechoDoCaminho, navegacaoDoPasso, passoInicial } from "@/modules/primeiros-passos/caminho";

import { MOTIVO_CURSO, passosAluno, type FatosPassosAluno } from "./primeiros-passos";

const novo: FatosPassosAluno = {
  curso: null,
  cursosDisponiveis: 3,
  matriz: null,
  registros: 0,
  historicos: null,
  periodo: null,
  turmasNaSemana: 0,
};
const si = { id: "si", nome: "Sistemas de Informação" };
const comCurso: FatosPassosAluno = {
  ...novo,
  curso: si,
  matriz: { id: "m1", nome: "SI 2024" },
  periodo: { id: "p1", nome: "2026/2" },
};
const importados: FatosPassosAluno = { ...comCurso, historicos: { importadosEm: "14/10/2026" }, registros: 12 };

describe("primeiros passos do aluno", () => {
  it("sem curso: só o passo 1, sem botão de fecho", () => {
    const passos = passosAluno(novo);
    expect(passos.map((p) => [p.estado, p.motivo])).toEqual([
      ["atual", undefined],
      ["bloqueado", MOTIVO_CURSO],
      ["bloqueado", MOTIVO_CURSO],
    ]);
    expect(fechoDoCaminho(passos, { pular: false })).toBe("obrigatorio");
  });

  it("nomes curtos do indicador do caminho em passos", () => {
    expect(passosAluno(novo).map((p) => p.curto)).toEqual(["Curso e matriz", "Históricos", "Semana"]);
  });

  it("nenhum curso para escolher: o passo 1 diz o motivo", () => {
    const [curso] = passosAluno({ ...novo, cursosDisponiveis: 0 });
    expect(curso).toMatchObject({ estado: "bloqueado", motivo: "Nenhum curso disponível ainda. A administração da universidade cadastra os cursos." });
  });

  it("com curso e sem os históricos: o passo 2 é opcional e a semana já fica livre", () => {
    const passos = passosAluno(comCurso);
    expect(passos.map((p) => [p.estado, p.motivo])).toEqual([
      ["feito", undefined],
      ["atual", undefined],
      ["disponivel", undefined],
    ]);
    expect(passos[0]!.detalhe).toBe("Sistemas de Informação, matriz SI 2024.");
    expect(passos[1]!.obrigatorio).toBe(false);
    expect(passoInicial(passos)).toBe(1);
    expect(navegacaoDoPasso(passos, 1, { aberto: true, comFormulario: true }).seguir).toBe("continuar");
    expect(fechoDoCaminho(passos, { pular: false })).toBe("concluir");
  });

  it("curso sem matriz publicada: os históricos não esperam a matriz", () => {
    const passos = passosAluno({ ...novo, curso: si });
    expect(passos.map((p) => [p.estado, p.motivo])).toEqual([
      ["feito", undefined],
      ["atual", undefined],
      ["bloqueado", "Os horários de Sistemas de Informação ainda não foram publicados."],
    ]);
  });

  it("históricos importados: a semana fica livre e o caminho pode ser concluído", () => {
    const passos = passosAluno(importados);
    expect(passos.map((p) => p.estado)).toEqual(["feito", "feito", "atual"]);
    expect(passos[1]!.detalhe).toBe("Importados em 14/10/2026: 12 disciplinas no seu histórico.");
    expect(passos[2]!.texto).toBe("Escolha as turmas de 2026/2 e veja os conflitos de horário antes da matrícula.");
    expect(passos[2]!.acoes).toEqual([{ rotulo: "Ver turmas", href: "/aluno/horarios?periodo=p1" }]);
    expect(fechoDoCaminho(passos, { pular: false })).toBe("concluir");
  });

  it("calouro sem disciplinas no histórico: o passo 2 diz só a data", () => {
    const [, historicos] = passosAluno({ ...importados, registros: 0 });
    expect(historicos!.detalhe).toBe("Importados em 14/10/2026.");
  });

  it("sem período publicado: a semana espera a coordenação e o caminho pode ser concluído", () => {
    const passos = passosAluno({ ...importados, periodo: null });
    expect(passos[2]).toMatchObject({ estado: "bloqueado", motivo: "Os horários de Sistemas de Informação ainda não foram publicados." });
    expect(fechoDoCaminho(passos, { pular: false })).toBe("concluir");
  });

  it("tudo feito: concluir", () => {
    const passos = passosAluno({ ...importados, turmasNaSemana: 5 });
    expect(passos.map((p) => p.estado)).toEqual(["feito", "feito", "feito"]);
    expect(passos[2]!.detalhe).toBe("5 turmas na semana de 2026/2.");
    expect(fechoDoCaminho(passos, { pular: false })).toBe("concluir");
  });
});
