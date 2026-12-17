import { describe, expect, it } from "vitest";

import type { PaginaPdf } from "@/lib/pdf/extrair-itens";

import { parsePdfOfertas } from "./parser-pdf";

function pagina(linhas: string[][]): PaginaPdf {
  return {
    pagina: 1,
    itens: linhas.flatMap((linha, i) => linha.map((str, j) => ({ str, x: 100 + i * 12, y: 40 + j * 160, w: 120 }))),
  };
}

const ESCOPO = "Somente alunos do curso podem matr.";

function card(situacao: string, docente: string, ocupadas: number): string[][] {
  return [
    ["COMPE30016A - Tópicos Especiais em Computação", `Docentes: ${docente}`],
    ["Unidade Acadêmica: Faculdade de Computação", "CH Total: 60"],
    ["Turma: COMP SD", `Situação: ${situacao}`, `Escopo: ${ESCOPO}`, "Vagas: 40", `Vagas Ocupadas: ${ocupadas}`],
    ["Horários: Terça-feira", "13:10:00 às 14:50:00 - Teórica", "Sala: 1B 206"],
  ];
}

describe("parsePdfOfertas", () => {
  it("lê o escopo da turma", () => {
    const r = parsePdfOfertas([pagina(card("Matrícula", "Leandro", 2))]);
    expect(r.ofertas).toHaveLength(1);
    expect(r.ofertas[0]).toMatchObject({ turma: "COMP SD", escopo: ESCOPO, situacao: "Matrícula", vagasOcupadas: 2 });
    expect(r.ofertas[0].horarios).toEqual([{ diaSemana: "TERCA", horaInicio: "13:10", horaFim: "14:50", tipo: "TEORICA", sala: "1B 206" }]);
  });

  it("o relatório sem docente e, depois, com docente (janeiro)", () => {
    const antes = parsePdfOfertas([pagina(card("Matrícula", "", 0))]);
    expect(antes.ofertas[0]!.docentes).toBeFalsy();
    expect(parsePdfOfertas([pagina(card("Matrícula", "Ana", 0))]).ofertas[0]).toMatchObject({ turma: "COMP SD", docentes: "Ana" });
  });

  it("turma repetida: vale o card de matrícula, venha antes ou depois", () => {
    for (const ordem of [
      [card("Solicitada", "Fulano", 0), card("Matrícula", "Leandro", 2)],
      [card("Matrícula", "Leandro", 2), card("Solicitada", "Fulano", 0)],
    ]) {
      const r = parsePdfOfertas([pagina(ordem.flat())]);
      expect(r.ofertas).toHaveLength(1);
      expect(r.ofertas[0]).toMatchObject({ situacao: "Matrícula", docentes: "Leandro", vagasOcupadas: 2 });
      expect(r.avisos).toEqual(["Card duplicado descartado: COMPE30016A turma COMP SD, situação Solicitada."]);
    }
  });

  it("turma repetida sem card de matrícula: fica a primeira", () => {
    const r = parsePdfOfertas([pagina([...card("Lançamento", "Fulano", 0), ...card("Lançamento", "Beltrano", 0)])]);
    expect(r.ofertas).toHaveLength(1);
    expect(r.ofertas[0].docentes).toBe("Fulano");
  });
});
