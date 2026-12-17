import { describe, expect, it } from "vitest";

import { ACOES } from "../../src/modules/auditoria/catalogo";
import { ACOES_DA_COORDENACAO, destinoDaEquivalencia, type ConteudoDaEquivalencia } from "./equivalencias";

function doDataset(d: Partial<ConteudoDaEquivalencia> = {}): ConteudoDaEquivalencia {
  return {
    tipo: "TOTAL",
    cargaHoraria: 60,
    observacoes: "Quadro de equivalências do currículo 2016-1.",
    statusValidacao: "OFICIAL_CONFERIDO",
    fonteUrl: "https://facom.ufu.br/graduacao/bsi",
    itens: [
      { disciplinaId: "id-GSI006", lado: "ORIGEM" },
      { disciplinaId: "id-FACOM32201", lado: "EQUIVALENTE" },
    ],
    ...d,
  };
}

const noBanco = (d: Partial<ConteudoDaEquivalencia> = {}, ativa = true) => ({ ...doDataset(d), ativa });

describe("db:facom diante da decisão da coordenação", () => {
  it("igual ao dataset fica como está, ativa ou inativa", () => {
    expect(destinoDaEquivalencia(noBanco(), doDataset(), false)).toBe("inalterada");
    expect(destinoDaEquivalencia(noBanco({}, false), doDataset(), false)).toBe("inalterada");
    expect(destinoDaEquivalencia(noBanco(), doDataset(), true)).toBe("inalterada");
  });

  it("a ordem dos itens não conta", () => {
    const invertida = doDataset({ itens: [...doDataset().itens].reverse() });
    expect(destinoDaEquivalencia(noBanco(), invertida, false)).toBe("inalterada");
  });

  it("o dataset mudou e ninguém mexeu nela: atualiza", () => {
    expect(destinoDaEquivalencia(noBanco({ observacoes: "Texto antigo." }), doDataset(), false)).toBe("atualizar");
    expect(destinoDaEquivalencia(noBanco({ cargaHoraria: null }), doDataset(), false)).toBe("atualizar");
  });

  it("inativa não volta a valer, mesmo com o dataset diferente", () => {
    expect(destinoDaEquivalencia(noBanco({ observacoes: "Texto antigo." }, false), doDataset(), false)).toBe("preservada");
  });

  it("o que a coordenação editou ou analisou não volta ao dataset", () => {
    const editada = noBanco({ observacoes: "Vale só para quem ingressou até 2021." });
    expect(destinoDaEquivalencia(editada, doDataset(), true)).toBe("preservada");
    const comOutraDisciplina = noBanco({
      itens: [
        { disciplinaId: "id-GSI006", lado: "ORIGEM" },
        { disciplinaId: "id-FACOM32302", lado: "EQUIVALENTE" },
      ],
    });
    expect(destinoDaEquivalencia(comOutraDisciplina, doDataset(), true)).toBe("preservada");
  });

  it("procura as ações com os nomes que a auditoria grava", () => {
    for (const acao of ACOES_DA_COORDENACAO) expect(ACOES[acao], acao).toBeDefined();
  });
});
