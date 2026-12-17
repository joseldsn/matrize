import { describe, expect, it } from "vitest";

import { sessaoVale } from "./sessao-vale";

describe("sessaoVale", () => {
  it("vale com a conta ativa e o mesmo perfil", () => {
    expect(sessaoVale({ ativo: true, role: "ALUNO" }, "ALUNO")).toBe(true);
  });

  it("cai quando a conta não existe mais (banco recriado ou outro banco)", () => {
    expect(sessaoVale(null, "ALUNO")).toBe(false);
  });

  it("cai com a conta desativada", () => {
    expect(sessaoVale({ ativo: false, role: "ALUNO" }, "ALUNO")).toBe(false);
  });

  it("cai quando o perfil mudou ou o token não tem perfil", () => {
    expect(sessaoVale({ ativo: true, role: "COORDENACAO" }, "ALUNO")).toBe(false);
    expect(sessaoVale({ ativo: true, role: "ALUNO" }, undefined)).toBe(false);
  });
});
