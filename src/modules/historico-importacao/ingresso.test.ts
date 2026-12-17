import { describe, expect, it } from "vitest";

import { resolverIngresso } from "./ingresso";

const antes = { ano: 2024, semestre: 1 };

describe("resolverIngresso", () => {
  it("ano e semestre válidos substituem os dois", () => {
    expect(resolverIngresso(antes, { ano: 2025, semestre: 2 })).toEqual({ ano: 2025, semestre: 2 });
  });

  it("ano válido sem semestre válido: o semestre de antes só fica se o ano não mudou", () => {
    expect(resolverIngresso(antes, { ano: 2024, semestre: null })).toEqual({ ano: 2024, semestre: 1 });
    expect(resolverIngresso(antes, { ano: 2024, semestre: 3 })).toEqual({ ano: 2024, semestre: 1 });
    expect(resolverIngresso(antes, { ano: 2025, semestre: null })).toEqual({ ano: 2025, semestre: null });
  });

  it("ano ausente ou inválido deixa tudo como estava e ignora o semestre lido", () => {
    expect(resolverIngresso(antes, null)).toEqual(antes);
    expect(resolverIngresso(antes, { ano: null, semestre: 2 })).toEqual(antes);
  });

  it("ano 1989 com 2º semestre não vira 2024/2", () => {
    expect(resolverIngresso(antes, { ano: 1989, semestre: 2 })).toEqual({ ano: 2024, semestre: 1 });
  });
});
