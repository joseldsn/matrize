import { describe, expect, it } from "vitest";

import { parseCarga } from "@/modules/grade-importacao/parser-pdf";

import { cargaComPratica, erroDaDivisao, partePratica, temDivisao } from "./carga";

describe("divisão da carga entre teórica e prática", () => {
  it("fecha quando as duas partes somam a carga horária", () => {
    expect(erroDaDivisao({ cargaHoraria: 60, chTeorica: 30, chPratica: 30 })).toBeNull();
    expect(erroDaDivisao({ cargaHoraria: 440, chTeorica: 0, chPratica: 440 })).toBeNull();
  });

  it("não informada (as duas null) não é erro", () => {
    expect(erroDaDivisao({ cargaHoraria: 60, chTeorica: null, chPratica: null })).toBeNull();
    expect(temDivisao({ chTeorica: null, chPratica: null })).toBe(false);
    expect(temDivisao({ chTeorica: 60, chPratica: 0 })).toBe(true);
  });

  it("uma parte sem a outra pede a que falta", () => {
    expect(erroDaDivisao({ cargaHoraria: 60, chTeorica: 60, chPratica: null })).toEqual({
      campo: "chPratica",
      mensagem: "Informe a carga prática (0 se não houver).",
    });
    expect(erroDaDivisao({ cargaHoraria: 60, chTeorica: null, chPratica: 0 })?.campo).toBe("chTeorica");
  });

  it("soma diferente da carga horária diz as duas contas", () => {
    expect(erroDaDivisao({ cargaHoraria: 60, chTeorica: 30, chPratica: 15 })).toEqual({
      campo: "chPratica",
      mensagem: "Teórica e prática somam 45 h, e a carga horária é 60 h.",
    });
  });

  it("nas listas, só a parte prática acompanha o total", () => {
    expect(partePratica({ chPratica: 30 })).toBe("30 h práticas");
    expect(partePratica({ chPratica: 0 })).toBeNull();
    expect(partePratica({ chPratica: null })).toBeNull();
    expect(cargaComPratica({ cargaHoraria: 60, chPratica: 30 })).toBe("60 h (30 h práticas)");
    expect(cargaComPratica({ cargaHoraria: 60, chPratica: 0 })).toBe("60 h");
  });
});

describe("carga da célula do Histórico Visual", () => {
  it("guarda as duas partes além do total", () => {
    expect(parseCarga("T:30 P:30 RN:1")).toEqual({ carga: 60, teorica: 30, pratica: 30, suspeita: false });
    expect(parseCarga("T:60 P:0")).toEqual({ carga: 60, teorica: 60, pratica: 0, suspeita: false });
  });

  it("parte ausente com a outra lida é 0; sem nenhuma, não informada", () => {
    expect(parseCarga("P:440")).toEqual({ carga: 440, teorica: 0, pratica: 440, suspeita: true });
    expect(parseCarga("")).toEqual({ carga: 0, teorica: null, pratica: null, suspeita: false });
  });
});
