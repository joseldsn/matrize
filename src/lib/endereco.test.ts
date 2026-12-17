import { describe, expect, it } from "vitest";

import { comPontos } from "./contagem";
import { enderecoCom } from "./endereco";

describe("endereço dos chips e linha de metadados", () => {
  it("troca um parâmetro e mantém os outros", () => {
    expect(enderecoCom("/admin/cursos", { q: "sistemas", status: undefined }, { status: "ativos" })).toBe(
      "/admin/cursos?q=sistemas&status=ativos",
    );
    expect(enderecoCom("/admin/cursos", { q: "sistemas", status: "ativos" }, { status: null })).toBe("/admin/cursos?q=sistemas");
    expect(enderecoCom("/admin/cursos", {}, {})).toBe("/admin/cursos");
  });

  it("ponto colado ao item anterior, sem vazios", () => {
    expect(comPontos(["UFU", null, "BSI", "", "Noturno"])).toBe("UFU · BSI · Noturno");
  });
});
