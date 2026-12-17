import { describe, expect, it } from "vitest";

import { INTERVALO_LINK_SEGUNDOS, segundosParaOutroLink } from "./intervalo-links";

const agora = new Date("2026-10-08T12:00:00Z");
const antes = (segundos: number) => new Date(agora.getTime() - segundos * 1000);

describe("segundosParaOutroLink", () => {
  it("sem pedido anterior, pode pedir já", () => {
    expect(segundosParaOutroLink(null, agora)).toBe(0);
    expect(segundosParaOutroLink(undefined, agora)).toBe(0);
  });

  it("conta o que falta para os 60 s, arredondando para cima", () => {
    expect(segundosParaOutroLink(antes(10), agora)).toBe(50);
    expect(segundosParaOutroLink(antes(59.2), agora)).toBe(1);
    expect(segundosParaOutroLink(antes(0), agora)).toBe(INTERVALO_LINK_SEGUNDOS);
  });

  it("a partir de 60 s, libera", () => {
    expect(segundosParaOutroLink(antes(60), agora)).toBe(0);
    expect(segundosParaOutroLink(antes(3600), agora)).toBe(0);
  });

  it("registro no futuro (relógio adiantado) não passa de 60 s", () => {
    expect(segundosParaOutroLink(antes(-30), agora)).toBe(INTERVALO_LINK_SEGUNDOS);
  });
});
