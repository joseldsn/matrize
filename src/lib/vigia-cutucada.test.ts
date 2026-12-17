import { describe, expect, it } from "vitest";

import {
  INTERVALO_MS,
  navegacaoVigiada,
  RITMO_INICIAL,
  voltaDaVigia,
  type Navegacao,
  type Resposta,
  type Ritmo,
} from "./vigia-cutucada";

function cutucadas(navegacao: Navegacao, duracao: number, respostas: readonly Resposta[]) {
  const horas: number[] = [];
  let ritmo: Ritmo = RITMO_INICIAL;
  for (let passou = INTERVALO_MS; passou <= duracao; passou += INTERVALO_MS) {
    const volta = voltaDaVigia(navegacao.inicio + passou, navegacao, respostas, ritmo);
    ritmo = volta.ritmo;
    if (volta.cutucar) horas.push(passou);
  }
  return horas;
}

const marcada = navegacaoVigiada(1000, 1030);

describe("vigia contra a navegação parada", () => {
  it("não cutuca enquanto a resposta do servidor não chega", () => {
    expect(cutucadas(marcada, 1900, [])).toEqual([]);
  });

  it("cutuca 100 ms depois que a resposta chega, se a tela não mudou", () => {
    expect(cutucadas(marcada, 500, [[1010, 1350]])).toEqual([500]);
  });

  it("ignora a resposta da navegação anterior, como a primeira parte de uma busca", () => {
    expect(cutucadas(marcada, 1900, [[580, 700]])).toEqual([]);
  });

  it("no link, conta a resposta que começou no clique, antes de a vigia ligar", () => {
    const link = navegacaoVigiada(0, 1000);
    expect(cutucadas(link, 100, [[950, 990]])).toEqual([100]);
    expect(cutucadas(link, 1900, [[400, 450]])).toEqual([]);
  });

  it("espaça as cutucadas: 100, 200, 400 e 800 ms, depois a cada 1,6 s", () => {
    expect(cutucadas(marcada, 6000, [[1000, 1020]])).toEqual([200, 300, 500, 900, 1700, 3300, 4900]);
  });

  it("sem resposta nova (cache do router), cutuca a partir dos 2 s", () => {
    expect(cutucadas(marcada, 2400, [])).toEqual([2000, 2100, 2300]);
  });
});
