import { describe, expect, it } from "vitest";

import {
  detectarCiclo,
  disciplinasBloqueadas,
  disciplinasLiberadas,
  ordenacaoTopologica,
  validarNovaAresta,
  type Aresta,
  type TipoAresta,
} from "./grafo";

const TIPOS: TipoAresta[] = ["OBRIGATORIO", "RECOMENDADO", "CO_REQUISITO"];

function aresta(origem: string, destino: string, tipo: TipoAresta = "OBRIGATORIO"): Aresta {
  return { origem, destino, tipo };
}

describe("validarNovaAresta", () => {
  it("recusa a disciplina como pré-requisito dela mesma", () => {
    expect(validarNovaAresta([], aresta("A", "A"))).toEqual({ ok: false, motivo: "auto" });
  });

  it("recusa a mesma direção mesmo com outro tipo", () => {
    const existentes = [aresta("A", "B", "OBRIGATORIO")];
    expect(validarNovaAresta(existentes, aresta("A", "B", "RECOMENDADO"))).toEqual({
      ok: false,
      motivo: "duplicada",
    });
  });

  it.each(TIPOS)("recusa a aresta %s que fecha um ciclo", (tipo) => {
    const existentes = [aresta("A", "B", tipo), aresta("B", "C", tipo)];
    expect(validarNovaAresta(existentes, aresta("C", "A", tipo))).toEqual({
      ok: false,
      motivo: "ciclo",
    });
  });

  it("trata a aresta inversa como ciclo, não como duplicada", () => {
    expect(validarNovaAresta([aresta("A", "B")], aresta("B", "A"))).toEqual({
      ok: false,
      motivo: "ciclo",
    });
  });

  it("aceita a aresta que mantém o grafo acíclico", () => {
    const existentes = [aresta("A", "B"), aresta("B", "C")];
    expect(validarNovaAresta(existentes, aresta("A", "C"))).toEqual({ ok: true });
  });
});

describe("detectarCiclo", () => {
  it("devolve null no grafo acíclico", () => {
    expect(detectarCiclo([aresta("A", "B"), aresta("A", "C"), aresta("B", "C")])).toBeNull();
  });

  it("devolve os nós do ciclo na ordem das arestas", () => {
    expect(detectarCiclo([aresta("A", "B"), aresta("B", "C"), aresta("C", "A")])).toEqual([
      "A",
      "B",
      "C",
    ]);
  });

  it("acha o laço de um nó só", () => {
    expect(detectarCiclo([aresta("A", "A")])).toEqual(["A"]);
  });
});

describe("ordenacaoTopologica", () => {
  it("põe toda origem antes do destino e inclui nós sem aresta", () => {
    const nos = ["F", "E", "D", "C", "B", "A"];
    const arestas = [aresta("A", "C"), aresta("B", "C"), aresta("C", "D"), aresta("A", "E")];
    const ordem = ordenacaoTopologica(nos, arestas);

    expect([...ordem].sort()).toEqual([...nos].sort());
    for (const a of arestas) {
      expect(ordem.indexOf(a.origem)).toBeLessThan(ordem.indexOf(a.destino));
    }
  });

  it("desempata em ordem alfabética, igual a cada execução", () => {
    const nos = ["C", "B", "A"];
    expect(ordenacaoTopologica(nos, [])).toEqual(["A", "B", "C"]);
    expect(ordenacaoTopologica(nos, [aresta("C", "A")])).toEqual(["B", "C", "A"]);
  });

  it("devolve lista vazia quando há ciclo", () => {
    expect(ordenacaoTopologica(["A", "B"], [aresta("A", "B"), aresta("B", "A")])).toEqual([]);
  });
});

describe("disciplinasLiberadas", () => {
  const nos = ["A", "B", "C", "D"];
  const arestas = [
    aresta("A", "B", "OBRIGATORIO"),
    aresta("A", "C", "CO_REQUISITO"),
    aresta("B", "D", "RECOMENDADO"),
  ];

  it("sem histórico, libera só o que não depende de nada obrigatório", () => {
    expect(disciplinasLiberadas(nos, arestas, new Set())).toEqual(new Set(["A", "D"]));
  });

  it("pré-requisito aprovado libera o destino e tira a aprovada da lista", () => {
    expect(disciplinasLiberadas(nos, arestas, new Set(["A"]))).toEqual(
      new Set(["B", "C", "D"]),
    );
  });

  it("co-requisito cursando no período libera o destino", () => {
    expect(disciplinasLiberadas(nos, arestas, new Set(), new Set(["A"]))).toEqual(
      new Set(["C", "D"]),
    );
  });
});

describe("disciplinasBloqueadas", () => {
  const nos = ["A", "B", "C", "D"];
  const arestas = [
    aresta("A", "B", "OBRIGATORIO"),
    aresta("A", "C", "CO_REQUISITO"),
    aresta("B", "D", "RECOMENDADO"),
  ];

  it("lista o que falta, sem contar recomendado", () => {
    expect(disciplinasBloqueadas(nos, arestas, new Set())).toEqual(
      new Map([
        ["B", ["A"]],
        ["C", ["A"]],
      ]),
    );
  });

  it("co-requisito cursando deixa de bloquear, obrigatório não", () => {
    expect(disciplinasBloqueadas(nos, arestas, new Set(), new Set(["A"]))).toEqual(
      new Map([["B", ["A"]]]),
    );
  });

  it("nada bloqueado quando o pré-requisito foi aprovado", () => {
    expect(disciplinasBloqueadas(nos, arestas, new Set(["A"])).size).toBe(0);
  });
});
