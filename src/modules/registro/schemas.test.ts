import { describe, expect, it } from "vitest";

import { validarNovaSenha, validarTrocaSenha } from "../recuperar-senha/schemas";
import { MSG_EMAIL_FORA_DO_DOMINIO, validarCadastro } from "./schemas";

const valido = { nome: "Bianca Lima", email: "bianca.lima@ufu.br", senha: "abcd1234" };

describe("validarCadastro", () => {
  it("aceita o cadastro completo, com a senha digitada uma vez", () => {
    expect(validarCadastro(valido)).toEqual({});
  });

  it("devolve todos os erros de uma vez", () => {
    expect(validarCadastro({ nome: "B", email: "bianca", senha: "abcd" })).toEqual({
      nome: "Informe seu nome completo.",
      email: "Informe um email válido.",
      senha: "A senha precisa ter ao menos 8 caracteres.",
    });
  });

  it("recusa email fora do domínio no próprio campo", () => {
    expect(validarCadastro({ ...valido, email: "bianca@gmail.com" })).toEqual({ email: MSG_EMAIL_FORA_DO_DOMINIO });
  });
});

describe("validarNovaSenha", () => {
  it("aceita senhas iguais com 8 caracteres", () => {
    expect(validarNovaSenha({ senha: "abcd1234", confirmarSenha: "abcd1234" })).toEqual({});
  });

  it("mostra senha curta e confirmação diferente juntas", () => {
    expect(validarNovaSenha({ senha: "abc", confirmarSenha: "abd" })).toEqual({
      senha: "A senha precisa ter ao menos 8 caracteres.",
      confirmarSenha: "As senhas não conferem.",
    });
  });

  it("pede a confirmação vazia", () => {
    expect(validarNovaSenha({ senha: "abcd1234", confirmarSenha: "" })).toEqual({
      confirmarSenha: "Confirme a nova senha.",
    });
  });
});

describe("validarTrocaSenha", () => {
  const valida = { senhaAtual: "provisoria1", senha: "abcd1234", confirmarSenha: "abcd1234" };

  it("aceita a troca completa", () => {
    expect(validarTrocaSenha(valida)).toEqual({});
  });

  it("pede a senha atual junto com os erros da nova", () => {
    expect(validarTrocaSenha({ senhaAtual: "", senha: "abc", confirmarSenha: "" })).toEqual({
      senhaAtual: "Informe a senha atual.",
      senha: "A senha precisa ter ao menos 8 caracteres.",
      confirmarSenha: "Confirme a nova senha.",
    });
  });

  it("recusa a nova igual à atual", () => {
    expect(validarTrocaSenha({ ...valida, senhaAtual: "abcd1234" })).toEqual({ senha: "A nova senha precisa ser diferente da atual." });
  });
});
