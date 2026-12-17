import { describe, expect, it } from "vitest";

import { fechoDoCaminho, montarCaminho, navegacaoDoPasso, passoInicial, textoProgresso, type DefinicaoPasso } from "./caminho";

const passo = (chave: string, p: Partial<DefinicaoPasso> = {}): DefinicaoPasso => ({
  chave,
  titulo: chave,
  texto: "",
  feito: false,
  acoes: [],
  ...p,
});

const estados = (defs: DefinicaoPasso[]) => montarCaminho(defs, "Depois do passo 1.").map((p) => p.estado);

describe("montarCaminho", () => {
  it("o primeiro passo livre é o atual e os seguintes ficam disponíveis", () => {
    expect(estados([passo("a", { feito: true }), passo("b"), passo("c")])).toEqual(["feito", "atual", "disponivel"]);
  });

  it("bloqueio pelos dados leva o motivo e não vira atual", () => {
    const passos = montarCaminho([passo("a", { bloqueio: "Falta a universidade." }), passo("b")], "");
    expect(passos.map((p) => [p.estado, p.motivo])).toEqual([
      ["bloqueado", "Falta a universidade."],
      ["atual", undefined],
    ]);
  });

  it("obrigatório pendente bloqueia todos os outros com o mesmo motivo", () => {
    const passos = montarCaminho([passo("senha", { obrigatorio: true }), passo("b"), passo("c", { bloqueio: "x" })], "Depois da senha.");
    expect(passos.map((p) => [p.estado, p.motivo])).toEqual([
      ["atual", undefined],
      ["bloqueado", "Depois da senha."],
      ["bloqueado", "Depois da senha."],
    ]);
  });

  it("o que já foi feito aparece feito mesmo com o obrigatório pendente", () => {
    expect(estados([passo("senha", { obrigatorio: true }), passo("b", { feito: true }), passo("c")])).toEqual([
      "atual",
      "feito",
      "bloqueado",
    ]);
  });

  it("numera a partir de 1", () => {
    expect(montarCaminho([passo("a"), passo("b")], "").map((p) => p.numero)).toEqual([1, 2]);
  });
});

describe("fechoDoCaminho", () => {
  it("sem botão enquanto falta o obrigatório", () => {
    expect(fechoDoCaminho(montarCaminho([passo("a", { obrigatorio: true }), passo("b")], ""))).toBe("obrigatorio");
    expect(fechoDoCaminho(montarCaminho([passo("a", { obrigatorio: true, bloqueio: "Sem curso." })], ""))).toBe("obrigatorio");
  });

  it("concluir quando não sobra nada a fazer agora", () => {
    expect(fechoDoCaminho(montarCaminho([passo("a", { feito: true }), passo("b", { feito: true })], ""))).toBe("concluir");
    expect(fechoDoCaminho(montarCaminho([passo("a", { feito: true }), passo("b", { bloqueio: "Espera a coordenação." })], ""))).toBe(
      "concluir",
    );
  });

  it("pular quando ainda há passo livre", () => {
    expect(fechoDoCaminho(montarCaminho([passo("a", { feito: true }), passo("b")], ""))).toBe("pular");
  });

  it("sem Pular, o fim depois do obrigatório é Concluir", () => {
    const livre = montarCaminho([passo("a", { obrigatorio: true, feito: true }), passo("b")], "");
    expect(fechoDoCaminho(livre, { pular: false })).toBe("concluir");
    const pendente = montarCaminho([passo("a", { obrigatorio: true }), passo("b")], "");
    expect(fechoDoCaminho(pendente, { pular: false })).toBe("obrigatorio");
  });
});

describe("passoInicial", () => {
  it("abre no primeiro passo não feito, mesmo bloqueado", () => {
    expect(passoInicial(montarCaminho([passo("a", { feito: true }), passo("b", { bloqueio: "x" }), passo("c")], ""))).toBe(1);
  });

  it("com tudo feito, abre no último", () => {
    expect(passoInicial(montarCaminho([passo("a", { feito: true }), passo("b", { feito: true })], ""))).toBe(1);
  });
});

describe("navegacaoDoPasso", () => {
  const acao = [{ rotulo: "Importar", href: "/x" }];
  const aberto = { aberto: true, comFormulario: false };

  it("o obrigatório por fazer não deixa seguir: o formulário leva adiante", () => {
    const passos = montarCaminho([passo("curso", { obrigatorio: true }), passo("b"), passo("c")], "");
    expect(navegacaoDoPasso(passos, 0, { aberto: true, comFormulario: true })).toEqual({ voltar: false, seguir: null, principal: false });
  });

  it("passo livre com ação: Continuar secundário; feito ou bloqueado: principal", () => {
    const passos = montarCaminho(
      [passo("a", { obrigatorio: true, feito: true }), passo("b", { acoes: acao }), passo("c", { bloqueio: "x" }), passo("d")],
      "",
    );
    expect(navegacaoDoPasso(passos, 0, aberto)).toEqual({ voltar: false, seguir: "continuar", principal: true });
    expect(navegacaoDoPasso(passos, 1, aberto)).toEqual({ voltar: true, seguir: "continuar", principal: false });
    expect(navegacaoDoPasso(passos, 2, aberto)).toEqual({ voltar: true, seguir: "continuar", principal: true });
  });

  it("último passo: Concluir com o caminho aberto, nada com ele encerrado", () => {
    const passos = montarCaminho([passo("a", { obrigatorio: true, feito: true }), passo("b", { acoes: acao })], "");
    expect(navegacaoDoPasso(passos, 1, aberto)).toEqual({ voltar: true, seguir: "concluir", principal: false });
    expect(navegacaoDoPasso(passos, 1, { aberto: false, comFormulario: false }).seguir).toBeNull();
  });
});

describe("textoProgresso", () => {
  it("conta os feitos", () => {
    expect(textoProgresso(montarCaminho([passo("a", { feito: true }), passo("b"), passo("c")], ""))).toBe("1 de 3 passos feitos.");
  });
});
