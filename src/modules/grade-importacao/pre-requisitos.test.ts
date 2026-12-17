import { describe, expect, it } from "vitest";

import { arestasDaImportacao, arestasDoCurriculo } from "./pre-requisitos";

const ids = new Map([
  ["A1", "id-a1"],
  ["A2", "id-a2"],
  ["A3", "id-a3"],
  ["B1", "id-b1"],
]);

describe("pré-requisitos do relatório de currículo", () => {
  it("cada pré-requisito vira uma aresta para a disciplina que o exige", () => {
    expect(
      arestasDoCurriculo([
        { codigo: "A2", preRequisitos: ["A1"] },
        { codigo: "A3", preRequisitos: ["A1", "A2"] },
        { codigo: "A1", preRequisitos: [] },
      ]),
    ).toEqual([
      { origem: "A1", destino: "A2" },
      { origem: "A1", destino: "A3" },
      { origem: "A2", destino: "A3" },
    ]);
  });

  it("na matriz nova, entram todas as arestas com as duas pontas importadas", () => {
    const r = arestasDaImportacao(
      [
        { origem: "A1", destino: "A2" },
        { origem: "a2", destino: "a3" },
        { origem: "X9", destino: "A3" },
      ],
      ids,
      new Set(["A1", "A2", "A3"]),
      [],
    );
    expect(r).toEqual({
      criar: [
        { origem: "id-a1", destino: "id-a2" },
        { origem: "id-a2", destino: "id-a3" },
      ],
      emCiclo: 0,
    });
  });

  it("no rascunho completado, só entra aresta com ao menos uma ponta nova e que ainda não existe", () => {
    const r = arestasDaImportacao(
      [
        { origem: "A1", destino: "A2" },
        { origem: "A2", destino: "A3" },
        { origem: "B1", destino: "A3" },
      ],
      ids,
      new Set(["A3"]),
      [{ origem: "id-a2", destino: "id-a3" }],
    );
    expect(r.criar).toEqual([{ origem: "id-b1", destino: "id-a3" }]);
  });

  it("aresta que fecharia ciclo fica de fora e é contada", () => {
    const r = arestasDaImportacao(
      [
        { origem: "A1", destino: "A2" },
        { origem: "A2", destino: "A1" },
      ],
      ids,
      new Set(["A1", "A2"]),
      [],
    );
    expect(r).toEqual({ criar: [{ origem: "id-a1", destino: "id-a2" }], emCiclo: 1 });
  });
});
