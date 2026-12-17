import { describe, expect, it } from "vitest";

import {
  agruparRevisao,
  contarFiltros,
  entraNaImportacao,
  marcarExistentes,
  modoDaImportacao,
  nomeSugerido,
  periodosDaImportacao,
  resumoDaLeitura,
  rotuloAplicar,
  situacaoDaLinha,
  type LinhaRevisaoGrade,
} from "./revisao";

const linha = (codigo: string, periodo: number | null, extra: Partial<LinhaRevisaoGrade> = {}): LinhaRevisaoGrade => ({
  chave: codigo,
  codigo,
  nome: `Disciplina ${codigo}`,
  cargaHoraria: 60,
  chTeorica: 60,
  chPratica: 0,
  periodo,
  aviso: false,
  jaExiste: false,
  incluir: true,
  ...extra,
});

describe("periodosDaImportacao", () => {
  it("usa o maior período das obrigatórias, no mínimo 8 e no máximo 20", () => {
    expect(periodosDaImportacao([{ periodoRecomendado: 3 }, { periodoRecomendado: null }])).toBe(8);
    expect(periodosDaImportacao([{ periodoRecomendado: 10 }, { periodoRecomendado: 2 }])).toBe(10);
    expect(periodosDaImportacao([{ periodoRecomendado: 25 }])).toBe(20);
    expect(periodosDaImportacao([])).toBe(8);
  });
});

describe("modo e botão", () => {
  it("decide o destino pela matriz que já existe no curso e no ano", () => {
    expect(modoDaImportacao(null)).toBe("criar");
    expect(modoDaImportacao({ status: "RASCUNHO" })).toBe("completar");
    expect(modoDaImportacao({ status: "PUBLICADA" })).toBe("copia");
    expect(modoDaImportacao({ status: "ARQUIVADA" })).toBe("copia");
  });

  it("o botão diz o que acontece e quantas entram", () => {
    expect(rotuloAplicar("criar", 92)).toBe("Criar matriz e importar 92");
    expect(rotuloAplicar("completar", 12)).toBe("Completar o rascunho com 12");
    expect(rotuloAplicar("copia", 5)).toBe("Criar cópia e importar 5");
    expect(rotuloAplicar("criar", 0)).toBe("Criar matriz e importar");
  });

  it("sugere o nome pela sigla e pelo ano", () => {
    expect(nomeSugerido("UFU", 2016)).toBe("UFU 2016");
    expect(nomeSugerido("UFU", null)).toBe("UFU");
    expect(nomeSugerido(null, null)).toBe("");
  });

  it("com matriz no curso, usa o prefixo dela e a versão do currículo", () => {
    expect(nomeSugerido("UFU", "2022-2", ["BSI 2016-1"])).toBe("BSI 2022-2");
    expect(nomeSugerido("UFU", 2023, ["BCC 2012"])).toBe("BCC 2023");
    expect(nomeSugerido("UFU", "2022-2", ["BSI — Currículo 2016-1", "Matriz nova"])).toBe("UFU 2022-2");
  });
});

describe("linhas da revisão", () => {
  it("situação: já na matriz vence, depois desmarcada, depois aviso", () => {
    expect(situacaoDaLinha(linha("A", 1, { jaExiste: true, aviso: true }))).toBe("ja-existe");
    expect(situacaoDaLinha(linha("A", 1, { incluir: false, aviso: true }))).toBe("fora");
    expect(situacaoDaLinha(linha("A", 1, { aviso: true }))).toBe("aviso");
    expect(situacaoDaLinha(linha("A", 1))).toBe("nova");
  });

  it("só entra a linha nova e marcada", () => {
    expect(entraNaImportacao(linha("A", 1))).toBe(true);
    expect(entraNaImportacao(linha("A", 1, { incluir: false }))).toBe(false);
    expect(entraNaImportacao(linha("A", 1, { jaExiste: true }))).toBe(false);
  });

  it("marca as que já existem sem diferenciar maiúsculas", () => {
    const marcadas = marcarExistentes([linha("gbc001", 1), linha("GBC002", 1)], ["GBC001"]);
    expect(marcadas.map((l) => l.jaExiste)).toEqual([true, false]);
  });

  it("conta os filtros: com aviso e novas ignoram as que já existem", () => {
    const linhas = [
      linha("A", 1, { aviso: true }),
      linha("B", 1, { aviso: true, jaExiste: true }),
      linha("C", null),
      linha("D", 2, { incluir: false }),
    ];
    expect(contarFiltros(linhas)).toEqual({ todas: 4, aviso: 1, novas: 3 });
  });

  it("resume a leitura em obrigatórias e optativas (sem período)", () => {
    expect(resumoDaLeitura([linha("A", 1), linha("B", null), linha("C", null)])).toEqual({
      total: 3,
      obrigatorias: 1,
      optativas: 2,
    });
  });
});

describe("agruparRevisao", () => {
  const linhas = [
    linha("C", 3, { aviso: true, cargaHoraria: 360 }),
    linha("O", null),
    linha("A", 1),
    linha("B", 1, { cargaHoraria: 30 }),
    linha("D", 3),
  ];

  it("ordena por período e põe as optativas no fim, com os totais do período", () => {
    const grupos = agruparRevisao(linhas);
    expect(grupos.map((g) => g.titulo)).toEqual(["1º período", "3º período", "Optativas (sem período)"]);
    expect(grupos[0]).toMatchObject({ quantidade: 2, horas: 90 });
    expect(grupos[1]).toMatchObject({ quantidade: 2, horas: 420 });
  });

  it("com filtro, mostra só as linhas que passam e mantém os totais do período inteiro", () => {
    const grupos = agruparRevisao(linhas, "aviso");
    expect(grupos).toHaveLength(1);
    expect(grupos[0]!.linhas.map((l) => l.codigo)).toEqual(["C"]);
    expect(grupos[0]).toMatchObject({ titulo: "3º período", quantidade: 2, horas: 420 });
  });
});
