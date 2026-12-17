import { describe, expect, it } from "vitest";

import {
  contaNoIp,
  decidirLimite,
  ipDoPedido,
  LIMITES,
  maximoDe,
  proxiesConfiaveis,
  textoDoLimite,
  variavelDoLimite,
  type TipoLimite,
} from "./limite-tentativas";

const inicio = new Date("2026-10-23T12:00:00.000Z");
const depois = (min: number) => new Date(inicio.getTime() + min * 60_000);
const decidir = (tipo: TipoLimite, tentativas: number, agora: Date) =>
  decidirLimite(tipo, { inicio, tentativas }, agora);

describe("decidirLimite", () => {
  it("sem janela, pode", () => {
    expect(decidirLimite("login.conta", null, inicio)).toEqual({ pode: true });
  });

  it("pode até o máximo e para no seguinte", () => {
    const { maximo } = LIMITES["login.conta"];
    expect(decidir("login.conta", maximo - 1, depois(1))).toEqual({ pode: true });
    expect(decidir("login.conta", maximo, depois(1))).toEqual({ pode: false, esperaMin: 14 });
  });

  it("a espera arredonda para cima e nunca é zero", () => {
    const quase = new Date(depois(15).getTime() - 1);
    expect(decidir("login.conta", 99, quase)).toEqual({ pode: false, esperaMin: 1 });
    expect(decidir("login.conta", 99, depois(0.5))).toEqual({ pode: false, esperaMin: 15 });
  });

  it("a janela vencida libera, mesmo cheia", () => {
    expect(decidir("login.conta", 99, depois(15))).toEqual({ pode: true });
    expect(decidir("pdf.conta", 99, depois(59))).toEqual({ pode: false, esperaMin: 1 });
    expect(decidir("pdf.conta", 99, depois(60))).toEqual({ pode: true });
  });
});

describe("maximoDe", () => {
  it("o nome da variável sai do tipo", () => {
    expect(variavelDoLimite("login.ip")).toBe("LIMITE_LOGIN_IP");
    expect(variavelDoLimite("senha-atual.conta")).toBe("LIMITE_SENHA_ATUAL_CONTA");
  });

  it("usa a variável quando é inteiro positivo e o padrão nos outros casos", () => {
    const padrao = LIMITES["login.ip"].maximo;
    expect(maximoDe("login.ip", {})).toBe(padrao);
    expect(maximoDe("login.ip", { LIMITE_LOGIN_IP: "250" })).toBe(250);
    expect(maximoDe("login.ip", { LIMITE_LOGIN_IP: " 40 " })).toBe(40);
    expect(maximoDe("login.ip", { LIMITE_LOGIN_IP: "0" })).toBe(padrao);
    expect(maximoDe("login.ip", { LIMITE_LOGIN_IP: "muitos" })).toBe(padrao);
    expect(maximoDe("login.ip", { LIMITE_LOGIN_CONTA: "9" })).toBe(padrao);
  });

  it("a turma no mesmo IP cabe no padrão do login e do cadastro", () => {
    expect(LIMITES["login.ip"].maximo).toBeGreaterThanOrEqual(100);
    expect(LIMITES["cadastro.ip"].maximo).toBeGreaterThanOrEqual(100);
  });

  it("decidirLimite respeita o máximo que recebe", () => {
    expect(decidirLimite("login.ip", { inicio, tentativas: 3 }, depois(1), 4)).toEqual({
      pode: true,
    });
    expect(decidirLimite("login.ip", { inicio, tentativas: 4 }, depois(1), 4)).toEqual({
      pode: false,
      esperaMin: 14,
    });
  });

  it("a recusa parada em máximo + 1 continua recusada", () => {
    const maximo = LIMITES["login.ip"].maximo;
    expect(decidir("login.ip", maximo + 1 - 1, depois(1)).pode).toBe(false);
    expect(decidir("login.ip", maximo - 1, depois(1)).pode).toBe(true);
  });
});

describe("ipDoPedido", () => {
  it("usa o último do x-forwarded-for, o que o proxy acrescentou", () => {
    const cabecalhos = new Headers({ "x-forwarded-for": " 6.6.6.6 , 200.19.1.2" });
    expect(ipDoPedido(cabecalhos, 1)).toBe("200.19.1.2");
  });

  it("com dois proxies, usa o penúltimo", () => {
    const cabecalhos = new Headers({ "x-forwarded-for": "6.6.6.6, 200.19.1.2, 10.0.0.5" });
    expect(ipDoPedido(cabecalhos, 2)).toBe("200.19.1.2");
  });

  it("com um IP só (proxy que sobrescreve o cabeçalho), usa ele", () => {
    expect(ipDoPedido(new Headers({ "x-forwarded-for": "200.19.1.2" }), 1)).toBe("200.19.1.2");
    expect(ipDoPedido(new Headers({ "x-forwarded-for": "200.19.1.2" }), 3)).toBe("200.19.1.2");
  });

  it("tira o prefixo do IPv4 dentro de IPv6", () => {
    expect(ipDoPedido(new Headers({ "x-forwarded-for": "::ffff:200.19.1.2" }), 1)).toBe(
      "200.19.1.2",
    );
    expect(ipDoPedido(new Headers({ "x-forwarded-for": "2804:14c::1" }), 1)).toBe("2804:14c::1");
  });

  it("cai no x-real-ip e depois em local", () => {
    expect(ipDoPedido(new Headers({ "x-real-ip": "200.19.1.3" }), 1)).toBe("200.19.1.3");
    expect(ipDoPedido(new Headers({ "x-forwarded-for": " , " }), 1)).toBe("local");
    expect(ipDoPedido(new Headers(), 1)).toBe("local");
  });

  it("PROXIES_CONFIAVEIS vale quando é inteiro a partir de 1", () => {
    expect(proxiesConfiaveis({})).toBe(1);
    expect(proxiesConfiaveis({ PROXIES_CONFIAVEIS: "2" })).toBe(2);
    expect(proxiesConfiaveis({ PROXIES_CONFIAVEIS: "0" })).toBe(1);
    expect(proxiesConfiaveis({ PROXIES_CONFIAVEIS: "x" })).toBe(1);
  });
});

describe("textos e chaves", () => {
  it("a conta ignora caixa e espaços do email", () => {
    expect(contaNoIp(" Aluno@UFU.br ", "1.2.3.4")).toBe(contaNoIp("aluno@ufu.br", "1.2.3.4"));
    expect(contaNoIp("aluno@ufu.br", "1.2.3.4")).not.toBe(contaNoIp("aluno@ufu.br", "1.2.3.5"));
  });

  it("o aviso diz a espera", () => {
    expect(textoDoLimite(3)).toBe("Muitas tentativas. Tente de novo em 3 min.");
  });
});
