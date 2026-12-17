import { describe, expect, it } from "vitest";

import { parseLinhaHistorico, parseTextoHistorico } from "./parser";

describe("formato UFU (código no fim da linha)", () => {
  const texto = [
    "UNIVERSIDADE FEDERAL DE UBERLÂNDIA",
    "2° Semestre de 2023",
    "Lógica para Computação Aprovado\t60 85 4 72\tXYZ002",
    "Programação Funcional S/Aproveitamento\t60 31 0 72\tXYZ004",
    "1° Semestre de 2024",
    "Programação Funcional Aprovado\t60 77 8 72\tXYZ004",
    "Página 1 de 2",
  ].join("\n");

  it("lê nome, status, carga, nota de 0 a 100, frequência e período do cabeçalho", () => {
    const [logica] = parseTextoHistorico(texto);
    expect(logica).toMatchObject({
      codigo: "XYZ002",
      nome: "Lógica para Computação",
      status: "APROVADA",
      statusBruto: "APROVADO",
      cargaHoraria: 60,
      nota: 85,
      frequencia: 94,
      periodoCursado: "2023/2",
    });
  });

  it("disciplina refeita fica com a tentativa aprovada", () => {
    const itens = parseTextoHistorico(texto);
    expect(itens.map((i) => i.codigo)).toEqual(["XYZ002", "XYZ004"]);
    expect(itens[1]).toMatchObject({ status: "APROVADA", nota: 77, periodoCursado: "2024/1" });
  });

  it("S/Aproveitamento conta como reprovada", () => {
    const linha = parseLinhaHistorico("Programação Funcional S/Aproveitamento\t60 31 0 72\tXYZ004");
    expect(linha).toMatchObject({ status: "REPROVADA", statusBruto: "S/APROVEITAMENTO", nota: 31 });
  });

  it("junta a linha que só tem o código à linha anterior", () => {
    const [item] = parseTextoHistorico(
      "Estruturas de Dados Equivalência curricular\t60 ** 0 72\nXYZ010",
    );
    expect(item).toMatchObject({ codigo: "XYZ010", status: "APROVADA", nota: null });
  });

  it("ignora cabeçalho, rodapé e linha sem código", () => {
    expect(parseLinhaHistorico("UNIVERSIDADE FEDERAL DE UBERLÂNDIA")).toBeNull();
    expect(parseLinhaHistorico("Página 1 de 2")).toBeNull();
    expect(parseLinhaHistorico("Total de horas cursadas")).toBeNull();
  });
});

describe("formato genérico (código no início da linha)", () => {
  it("lê nome, carga, status, nota decimal de 0 a 10 (gravada de 0 a 100), período e frequência", () => {
    const item = parseLinhaHistorico("ABC123  Algoritmos e Estruturas  60h  APROVADO  7,5  2024/1  90%");
    expect(item).toMatchObject({
      codigo: "ABC123",
      nome: "Algoritmos e Estruturas",
      cargaHoraria: 60,
      status: "APROVADA",
      nota: 75,
      periodoCursado: "2024/1",
      frequencia: 90,
    });
  });

  it("período na linha vence o do cabeçalho", () => {
    const item = parseLinhaHistorico("ABC124  Cálculo Numérico  60h  CURSANDO  2025.2", {
      periodoCursado: "2024/1",
    });
    expect(item).toMatchObject({ status: "CURSANDO", periodoCursado: "2025/2", nota: null });
  });
});

describe("Histórico Visual da UFU (seção Cálculo do CRA)", () => {
  const texto = [
    "Disciplinas - Matriculado",
    "Disciplinas - Aprovado",
    "Cálculo do CRA",
    "2023 1° Semestre ABC101 ABC102 80,000 80,000",
    "2023 2° Semestre ABC103 ABC101 75,500 78,000",
    "2024 1° Semestre ABC104 ABC105",
  ].join("\n");

  it("semestre fechado vira aprovada; semestre sem CRA vira cursando", () => {
    const itens = parseTextoHistorico(texto);
    expect(itens.map((i) => [i.codigo, i.status, i.periodoCursado])).toEqual([
      ["ABC101", "APROVADA", "2023/2"],
      ["ABC102", "APROVADA", "2023/1"],
      ["ABC103", "APROVADA", "2023/2"],
      ["ABC104", "CURSANDO", "2024/1"],
      ["ABC105", "CURSANDO", "2024/1"],
    ]);
  });

  it("não inventa nota, que esse documento não traz", () => {
    expect(parseTextoHistorico(texto).every((i) => i.nota === null && i.nome === null)).toBe(true);
  });
});
