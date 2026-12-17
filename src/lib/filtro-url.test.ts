import { describe, expect, it } from "vitest";

import { buscaCom, destinoPendente, guardarDestino, segurarDestinos, valoresDaBusca } from "./filtro-url";

describe("filtros no endereço", () => {
  it("lê os filtros do endereço e completa com o padrão", () => {
    const busca = new URLSearchParams("q=sistemas&status=ativos");
    expect(valoresDaBusca(busca, { q: "", curso: "" })).toEqual({ q: "sistemas", curso: "" });
  });

  it("troca só o que mudou e mantém os outros parâmetros", () => {
    expect(buscaCom("q=sistemas&status=ativos", { curso: "c1" })).toBe("q=sistemas&status=ativos&curso=c1");
    expect(buscaCom("q=sistemas&curso=c1", { curso: "c2" })).toBe("q=sistemas&curso=c2");
  });

  it("null, vazio e o valor padrão tiram o parâmetro", () => {
    expect(buscaCom("q=sistemas&curso=c1", { q: null })).toBe("curso=c1");
    expect(buscaCom("q=sistemas&curso=c1", { curso: "" })).toBe("q=sistemas");
    expect(buscaCom("ordem=nome&q=a", { ordem: "nome" }, { ordem: "nome" })).toBe("q=a");
    expect(buscaCom("", {})).toBe("");
  });
});

describe("destino da navegação de filtro pendente", () => {
  const caminho = "/admin/auditoria";

  it("o segundo filtro parte do destino do primeiro, e os dois ficam", () => {
    guardarDestino(caminho, buscaCom("", { tipo: "matriz.publicar" }));
    const soltar = segurarDestinos();
    const segundo = buscaCom(destinoPendente(caminho) ?? "", { pessoa: "p1" });
    expect(segundo).toBe("tipo=matriz.publicar&pessoa=p1");
    soltar();
  });

  it("vale só para o mesmo caminho", () => {
    guardarDestino(caminho, "tipo=x");
    const soltar = segurarDestinos();
    expect(destinoPendente("/coordenacao/auditoria")).toBeUndefined();
    soltar();
  });

  it("sem navegação pendente não vale, e sai quando a última termina", () => {
    guardarDestino(caminho, "tipo=x");
    expect(destinoPendente(caminho)).toBeUndefined();
    const primeira = segurarDestinos();
    const segunda = segurarDestinos();
    primeira();
    expect(destinoPendente(caminho)).toBe("tipo=x");
    segunda();
    const outra = segurarDestinos();
    expect(destinoPendente(caminho)).toBeUndefined();
    outra();
  });
});
