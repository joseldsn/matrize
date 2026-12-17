import path from "node:path";

import { describe, expect, it } from "vitest";

import { cargaExigida } from "../../src/modules/matrizes/visao";
import { carregarDataset } from "./carregar";

const ds = carregarDataset(path.join(__dirname, "..", "..", "dados", "ufu", "facom"));

const FORA_DA_GRADE: Record<string, number> = {
  "bia-2026-1": 1860,
};

describe("carga exigida das grades do dataset", () => {
  it("as 7 grades declaram a carga do PPC", () => {
    expect(ds.grades.map((g) => [g.slug, Boolean(g.cargaHoraria)])).toEqual(ds.grades.map((g) => [g.slug, true]));
    expect(ds.grades).toHaveLength(7);
  });

  it.each(ds.grades.map((g) => [g.slug, g] as const))("%s: obrigatórias, optativas e complementares fecham o total", (slug, grade) => {
    const obrigatorias = grade.itens
      .filter((i) => i.tipo === "OBRIGATORIA")
      .reduce((s, i) => s + (ds.fichas.get(i.codigoFicha)?.chTotal ?? 0), 0);
    const c = grade.cargaHoraria!;
    const exigida = cargaExigida({ chExigida: c.total, chOptativas: c.optativas, chComplementares: c.complementares }, obrigatorias);
    expect(obrigatorias + c.optativas + c.complementares).toBeLessThanOrEqual(c.total);
    expect(exigida.foraDaGrade).toBe(FORA_DA_GRADE[slug] ?? 0);
  });
});
