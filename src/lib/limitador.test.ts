import { describe, expect, it } from "vitest";

import { criarLimitador, inteiroDoAmbiente } from "./limitador";

function tarefaControlada() {
  let terminar!: () => void;
  let falhar!: (e: Error) => void;
  const promessa = new Promise<void>((ok, erro) => {
    terminar = ok;
    falhar = erro;
  });
  return { promessa, terminar, falhar };
}

const esperarMicrotarefas = () => new Promise((r) => setTimeout(r, 0));

describe("criarLimitador", () => {
  it("nunca passa do máximo e atende na ordem de chegada", async () => {
    const limitar = criarLimitador(2);
    const tarefas = Array.from({ length: 5 }, tarefaControlada);
    let rodando = 0;
    let pico = 0;
    const ordem: number[] = [];
    const execucoes = tarefas.map((t, i) =>
      limitar(async () => {
        rodando++;
        pico = Math.max(pico, rodando);
        ordem.push(i);
        await t.promessa;
        rodando--;
      }),
    );
    await esperarMicrotarefas();
    expect(ordem).toEqual([0, 1]);

    tarefas[1].terminar();
    await esperarMicrotarefas();
    expect(ordem).toEqual([0, 1, 2]);

    const nova = tarefaControlada();
    const execucaoNova = limitar(async () => {
      rodando++;
      pico = Math.max(pico, rodando);
      ordem.push(5);
      await nova.promessa;
      rodando--;
    });
    tarefas[0].terminar();
    await esperarMicrotarefas();
    expect(ordem).toEqual([0, 1, 2, 3]);

    for (const t of [...tarefas, nova]) t.terminar();
    await Promise.all([...execucoes, execucaoNova]);
    expect(ordem).toEqual([0, 1, 2, 3, 4, 5]);
    expect(pico).toBe(2);
  });

  it("a tarefa que falha libera a vaga e devolve o erro", async () => {
    const limitar = criarLimitador(1);
    const primeira = tarefaControlada();
    const falha = limitar(() => primeira.promessa);
    const segunda = limitar(async () => "ok");
    primeira.falhar(new Error("PDF quebrado"));
    await expect(falha).rejects.toThrow("PDF quebrado");
    await expect(segunda).resolves.toBe("ok");
  });

  it("recusa máximo que não é inteiro positivo", () => {
    expect(() => criarLimitador(0)).toThrow();
    expect(() => criarLimitador(1.5)).toThrow();
  });
});

describe("inteiroDoAmbiente", () => {
  it("usa o valor quando é inteiro positivo e o padrão nos outros casos", () => {
    expect(inteiroDoAmbiente("4", 2)).toBe(4);
    expect(inteiroDoAmbiente(" 3 ", 2)).toBe(3);
    expect(inteiroDoAmbiente(undefined, 2)).toBe(2);
    expect(inteiroDoAmbiente("", 2)).toBe(2);
    expect(inteiroDoAmbiente("0", 2)).toBe(2);
    expect(inteiroDoAmbiente("dois", 2)).toBe(2);
    expect(inteiroDoAmbiente("2.5", 2)).toBe(2);
  });
});
