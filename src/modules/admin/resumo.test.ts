import { describe, expect, it } from "vitest";

import { metasDosTotais, pendenciasAdmin } from "./resumo";

describe("início da administração", () => {
  it("pendências com concordância, só as que existem", () => {
    expect(pendenciasAdmin({ cursosSemCoordenacao: 2, vinculosInativos: 1 }).map((p) => p.texto)).toEqual([
      "2 cursos ativos sem coordenação ativa",
      "1 vínculo de coordenação inativo",
    ]);
    expect(pendenciasAdmin({ cursosSemCoordenacao: 1, vinculosInativos: 3 }).map((p) => p.texto)).toEqual([
      "1 curso ativo sem coordenação ativa",
      "3 vínculos de coordenação inativos",
    ]);
    expect(pendenciasAdmin({ cursosSemCoordenacao: 0, vinculosInativos: 0 })).toEqual([]);
  });

  it("linhas curtas do acesso rápido", () => {
    expect(
      metasDosTotais({
        universidades: { ativas: 3, inativas: 0 },
        cursos: { ativos: 5, inativos: 1 },
        coordenacoes: { ativas: 4, inativas: 0 },
      }),
    ).toEqual({ universidades: "3 ativas", cursos: "5 ativos · 1 inativo", coordenacoes: "4 ativas" });
  });
});
