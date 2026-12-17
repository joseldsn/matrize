import { describe, expect, it } from "vitest";

import { alturaDaHoraQueCabe, cabeNoGrupo, inicioComMaisAulas, linhasDoGrupo, rolagemParaMostrar } from "./agenda";

const altura = (minutos: number, alturaHora: number) => (minutos / 60) * alturaHora - 3;

describe("bloco de conflito da agenda", () => {
  it("aula de 1h40 com 28 px por hora: as duas turmas, sem título nem horário", () => {
    const linhas = linhasDoGrupo(altura(100, 28));
    expect(linhas).toBe(2);
    expect(cabeNoGrupo(2, linhas, false)).toEqual({ titulo: false, hora: false, turmas: 2 });
  });

  it("com a menor hora da agenda (24 px), as duas turmas ainda cabem numa aula de 1h40", () => {
    expect(cabeNoGrupo(2, linhasDoGrupo(altura(100, 24)), false)).toEqual({ titulo: false, hora: false, turmas: 2 });
  });

  it("com folga, título, turmas e horário", () => {
    expect(cabeNoGrupo(2, linhasDoGrupo(altura(100, 48)), false)).toEqual({ titulo: true, hora: true, turmas: 2 });
    expect(cabeNoGrupo(2, linhasDoGrupo(altura(160, 28)), false)).toEqual({ titulo: true, hora: true, turmas: 2 });
    expect(cabeNoGrupo(2, 3, false)).toEqual({ titulo: true, hora: false, turmas: 2 });
  });

  it("sem lugar para todas, as últimas viram +N", () => {
    expect(cabeNoGrupo(2, linhasDoGrupo(20), false)).toEqual({ titulo: false, hora: false, turmas: 1 });
    expect(cabeNoGrupo(3, 2, false)).toEqual({ titulo: false, hora: false, turmas: 2 });
  });

  it("a nota da prévia fica e toma uma linha", () => {
    expect(cabeNoGrupo(2, 3, true)).toEqual({ titulo: false, hora: false, turmas: 2 });
    expect(cabeNoGrupo(2, 2, true)).toEqual({ titulo: false, hora: false, turmas: 1 });
  });

  it("o aviso de borda tira linhas do bloco que ele cobre", () => {
    expect(linhasDoGrupo(altura(100, 48))).toBe(4);
    expect(linhasDoGrupo(altura(100, 48), true)).toBe(3);
    expect(linhasDoGrupo(altura(100, 48), true, true)).toBe(2);
  });
});

describe("altura da hora que cabe no espaço", () => {
  it("a hora cresce até preencher o espaço, com teto de 64 px", () => {
    expect(alturaDaHoraQueCabe(4, 235)).toBe(58);
    expect(alturaDaHoraQueCabe(2, 400)).toBe(64);
  });

  it("sem lugar, a hora fica em 24 px e a agenda rola por dentro", () => {
    expect(alturaDaHoraQueCabe(15, 89)).toBe(24);
    expect(alturaDaHoraQueCabe(4, 96)).toBe(24);
    expect(cabeNoGrupo(2, linhasDoGrupo(altura(100, alturaDaHoraQueCabe(15, 89))), false).turmas).toBe(2);
  });

  it("sem horas, o teto", () => {
    expect(alturaDaHoraQueCabe(0, 300)).toBe(64);
  });
});

describe("rolagem da agenda até a prévia", () => {
  const vista = { rolagem: 0, altura: 200, cabecalho: 36 };

  it("prévia à vista: não rola", () => {
    expect(rolagemParaMostrar({ ...vista, topo: 60, base: 120 })).toBeNull();
  });

  it("prévia abaixo: rola só até ela aparecer, com 8 px de folga", () => {
    expect(rolagemParaMostrar({ ...vista, topo: 300, base: 340 })).toBe(148);
  });

  it("prévia escondida sob a linha dos dias: rola para cima", () => {
    expect(rolagemParaMostrar({ ...vista, rolagem: 150, topo: 160, base: 200 })).toBe(116);
  });

  it("prévia maior que a vista: mostra o começo dela", () => {
    expect(rolagemParaMostrar({ ...vista, topo: 300, base: 700 })).toBe(256);
  });

  it("nunca rola para antes do começo", () => {
    expect(rolagemParaMostrar({ ...vista, rolagem: 20, topo: 30, base: 50 })).toBe(0);
  });
});

describe("onde a agenda que rola abre", () => {
  const aula = (inicio: number, minutos = 100) => ({ topo: (inicio - 8) * 24, base: (inicio - 8) * 24 + (minutos / 60) * 24 });

  it("abre nas horas com mais aula à vista, alinhada ao começo da primeira", () => {
    const blocos = [aula(8), aula(8), aula(8), aula(19), aula(19), aula(19), aula(19), aula(20.83), aula(20.83)];
    expect(inicioComMaisAulas(blocos, 126)).toBe(aula(19).topo);
  });

  it("na janela pequena, a noite cheia vence a manhã com o mesmo número de aulas inteiras", () => {
    const quarta = { topo: aula(19).topo, base: aula(22.5, 0).topo };
    const blocos = [aula(8), aula(8), aula(8), aula(19), aula(19), aula(19), quarta, aula(20.83), aula(20.83)];
    expect(inicioComMaisAulas(blocos, 82)).toBe(aula(19).topo);
  });

  it("no empate, a mais cedo", () => {
    expect(inicioComMaisAulas([aula(8), aula(19)], 100)).toBe(0);
  });

  it("sem aulas, o começo", () => {
    expect(inicioComMaisAulas([], 100)).toBe(0);
  });
});
