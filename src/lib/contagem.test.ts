import { describe, expect, it } from "vitest";

import { gerarSenha, TAMANHO_SENHA_GERADA } from "./auth/gerar-senha";
import { listaPorExtenso, plural, resumoAtivos } from "./contagem";

describe("contagens por extenso", () => {
  it("plural e lista", () => {
    expect(plural(1, "curso", "cursos")).toBe("1 curso");
    expect(plural(0, "curso", "cursos")).toBe("0 cursos");
    expect(listaPorExtenso(["A", "B", "C"])).toBe("A, B e C");
    expect(listaPorExtenso([])).toBe("");
  });

  it("concordância de ativos e inativos", () => {
    expect(resumoAtivos(3, 0, "f")).toBe("3 ativas");
    expect(resumoAtivos(5, 1, "m")).toBe("5 ativos · 1 inativo");
    expect(resumoAtivos(0, 2, "f")).toBe("2 inativas");
    expect(resumoAtivos(0, 0, "f")).toBe("Nenhuma cadastrada");
    expect(resumoAtivos(0, 0, "m")).toBe("Nenhum cadastrado");
  });
});

describe("Gerar senha", () => {
  it("12 caracteres, com letra e dígito, sem os que se confundem", () => {
    for (let i = 0; i < 200; i++) {
      const s = gerarSenha();
      expect(s).toHaveLength(TAMANHO_SENHA_GERADA);
      expect(s).toMatch(/[a-zA-Z]/);
      expect(s).toMatch(/\d/);
      expect(s).not.toMatch(/[0O1lI]/);
    }
  });

  it("garante o dígito mesmo quando o sorteio só dá letras", () => {
    const soLetras = (n: number) => new Uint32Array(n).fill(0);
    const s = gerarSenha(soLetras);
    expect(s).toMatch(/\d/);
    expect(s).toMatch(/[a-zA-Z]/);
  });
});
