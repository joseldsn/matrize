import { describe, expect, it } from "vitest";

import {
  alteracoesProibidas,
  diferencaPreRequisitos,
  podeEditarCampo,
  regrasDaDisciplina,
  temDiferenca,
  type ValoresDisciplina,
} from "./regras";

const base: ValoresDisciplina = {
  codigo: "GBC013",
  nome: "Análise de Algoritmos",
  cargaHoraria: 60,
  periodo: 4,
  tipo: "OBRIGATORIA",
  cor: null,
  ementa: null,
};

describe("o que se edita em cada estado da matriz", () => {
  it("rascunho libera tudo", () => {
    const r = regrasDaDisciplina("RASCUNHO");
    expect(r).toMatchObject({ editar: true, criar: true, excluir: true, ativar: true, mover: true, inserirPeriodo: true });
    expect(r.motivoBloqueio).toBeNull();
    expect(podeEditarCampo("RASCUNHO", "preRequisitos")).toBe(true);
  });

  it("publicada edita só nome, divisão da carga, período, cor e ementa, com o motivo do cadeado", () => {
    const r = regrasDaDisciplina("PUBLICADA");
    expect(r.editaveis).toEqual(["nome", "divisaoCarga", "periodo", "cor", "ementa"]);
    expect(r.motivoBloqueio).toBe("Bloqueado em matriz publicada");
    expect(r).toMatchObject({ editar: true, criar: false, excluir: false, ativar: false, mover: false, inserirPeriodo: false });
    expect(podeEditarCampo("PUBLICADA", "ementa")).toBe(true);
    expect(podeEditarCampo("PUBLICADA", "cargaHoraria")).toBe(false);
    expect(podeEditarCampo("PUBLICADA", "preRequisitos")).toBe(false);
  });

  it("arquivada é somente leitura", () => {
    const r = regrasDaDisciplina("ARQUIVADA");
    expect(r.editar).toBe(false);
    expect(r.editaveis).toEqual([]);
    expect(r.motivoBloqueio).toBe("Matriz arquivada é somente leitura.");
  });
});

describe("alterações proibidas", () => {
  it("na publicada, código, carga e tipo não mudam; nome, período, cor e ementa sim", () => {
    const depois = { ...base, codigo: "gbc099", cargaHoraria: 90, tipo: "OPTATIVA" as const, nome: "Outro", periodo: 5, cor: "TEAL", ementa: "Nova" };
    expect(alteracoesProibidas("PUBLICADA", base, depois)).toEqual(["codigo", "cargaHoraria", "tipo"]);
    expect(alteracoesProibidas("RASCUNHO", base, depois)).toEqual([]);
  });

  it("na publicada, a divisão entre teórica e prática se corrige; na arquivada, não", () => {
    const antes = { ...base, chTeorica: 60, chPratica: 0 };
    const depois = { ...antes, chTeorica: 30, chPratica: 30 };
    expect(alteracoesProibidas("PUBLICADA", antes, depois)).toEqual([]);
    expect(alteracoesProibidas("ARQUIVADA", antes, depois)).toEqual(["divisaoCarga"]);
    expect(alteracoesProibidas("ARQUIVADA", antes, { ...base })).toEqual([]);
  });

  it("código só com caixa ou espaço diferente não conta como mudança", () => {
    expect(alteracoesProibidas("PUBLICADA", base, { ...base, codigo: " gbc013 " })).toEqual([]);
  });

  it("ementa ausente do formulário não conta; na arquivada qualquer mudança é proibida", () => {
    expect(alteracoesProibidas("ARQUIVADA", { ...base, ementa: "Texto" }, { ...base, ementa: undefined })).toEqual([]);
    expect(alteracoesProibidas("ARQUIVADA", base, { ...base, nome: "Outro", ementa: "Texto" })).toEqual(["nome", "ementa"]);
  });
});

describe("diferença de pré-requisitos da folha", () => {
  it("separa o que entra, o que sai e o que muda de tipo", () => {
    const d = diferencaPreRequisitos(
      [
        { origemId: "a", tipo: "OBRIGATORIO" },
        { origemId: "b", tipo: "OBRIGATORIO" },
        { origemId: "c", tipo: "RECOMENDADO" },
      ],
      [
        { origemId: "a", tipo: "OBRIGATORIO" },
        { origemId: "c", tipo: "CO_REQUISITO" },
        { origemId: "d", tipo: "OBRIGATORIO" },
      ],
    );
    expect(d).toEqual({
      criar: [{ origemId: "d", tipo: "OBRIGATORIO" }],
      remover: [{ origemId: "b", tipo: "OBRIGATORIO" }],
      alterar: [{ origemId: "c", de: "RECOMENDADO", para: "CO_REQUISITO" }],
    });
    expect(temDiferenca(d)).toBe(true);
  });

  it("mesma lista em outra ordem não muda nada", () => {
    const lista = [
      { origemId: "a", tipo: "OBRIGATORIO" as const },
      { origemId: "b", tipo: "RECOMENDADO" as const },
    ];
    expect(temDiferenca(diferencaPreRequisitos(lista, [...lista].reverse()))).toBe(false);
  });
});
