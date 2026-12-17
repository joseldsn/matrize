import { describe, expect, it } from "vitest";

import { destinoSeguro, validarEntrada } from "./entrar";

describe("validarEntrada", () => {
  it("aceita email e senha preenchidos", () => {
    expect(validarEntrada({ email: " Ana.Lima@ufu.br ", senha: "x" })).toEqual({});
  });

  it("mostra os dois erros de uma vez, cada um no seu campo", () => {
    expect(validarEntrada({ email: "ana", senha: "" })).toEqual({
      email: "Informe um email válido.",
      senha: "Informe sua senha.",
    });
  });
});

describe("destinoSeguro", () => {
  it("mantém caminho do próprio site, com parâmetros", () => {
    expect(destinoSeguro("/aluno/matriz?disciplina=abc", "/aluno")).toBe("/aluno/matriz?disciplina=abc");
  });

  it("usa o padrão sem destino ou com endereço de fora", () => {
    expect(destinoSeguro(undefined, "/aluno")).toBe("/aluno");
    expect(destinoSeguro("", "/aluno")).toBe("/aluno");
    expect(destinoSeguro("https://exemplo.com", "/aluno")).toBe("/aluno");
    expect(destinoSeguro("//exemplo.com", "/aluno")).toBe("/aluno");
    expect(destinoSeguro("/\\exemplo.com", "/aluno")).toBe("/aluno");
    expect(destinoSeguro("/aluno\r\nSet-Cookie: x=1", "/aluno")).toBe("/aluno");
  });
});
