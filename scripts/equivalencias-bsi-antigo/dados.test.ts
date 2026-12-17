import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  CAMINHO_PADRAO,
  carregarQuadro,
  chaveEquivalencia,
  decidirAcao,
  ErroQuadro,
  lerQuadro,
  observacaoDoItem,
  type CabecalhoDesejado,
  type EquivalenciaExistente,
} from "./dados";

const { quadro } = carregarQuadro(CAMINHO_PADRAO);

describe("arquivo do quadro", () => {
  it("passa no esquema estrito com os 42 pares de uma disciplina só", () => {
    expect(quadro.itens).toHaveLength(42);
    expect(new Set(quadro.itens.map((i) => `${i.origem}=${i.equivalente}`)).size).toBe(42);
    expect(new Set(quadro.itens.map((i) => i.linha)).size).toBe(42);
    expect(quadro.statusValidacao).toBe("PENDENTE_CONFERENCIA");
    expect(quadro.fonte.sha256).toBe("7a15e2c7621f5b7500af5a302f0caf7b1f8ffb045902c0210f139d4ba88aab8c");
  });

  it("toda origem é GSI da matriz antiga do BSI", () => {
    for (const item of quadro.itens) expect(item.origem).toMatch(/^GSI\d{3}$/);
  });

  it("rejeita campo a mais", () => {
    const bruto = JSON.parse(readFileSync(CAMINHO_PADRAO, "utf8"));
    bruto.itens[0].extra = true;
    expect(() => lerQuadro(JSON.stringify(bruto))).toThrow(ErroQuadro);
  });

  it("rejeita par repetido", () => {
    const bruto = JSON.parse(readFileSync(CAMINHO_PADRAO, "utf8"));
    bruto.itens.push({ ...bruto.itens[0], linha: 9999 });
    expect(() => lerQuadro(JSON.stringify(bruto))).toThrow(/Par repetido/);
  });
});

describe("chave e textos", () => {
  it("a chave é única por par e nunca cai no escopo do db:facom", () => {
    const chaves = quadro.itens.map(chaveEquivalencia);
    expect(new Set(chaves).size).toBe(quadro.itens.length);
    for (const c of chaves) {
      expect(c.startsWith("ufu-facom:")).toBe(false);
      expect(c.startsWith("quadro-bsi-antigo:eq:bsi-2016-1/")).toBe(true);
    }
    expect(chaveEquivalencia({ origem: "GSI005", equivalente: "GBC016" })).toBe(
      "quadro-bsi-antigo:eq:bsi-2016-1/GSI005=bcc/GBC016",
    );
  });

  it("a observação cita o quadro e a alternativa, sem travessão", () => {
    const gsi005 = quadro.itens.find((i) => i.origem === "GSI005" && i.equivalente === "GBC016")!;
    expect(observacaoDoItem(gsi005, quadro)).toBe(
      "Quadro de equivalências do BSI, currículo antigo (FACOM/UFU, 23/07/2026), alternativa 2.",
    );
    for (const item of quadro.itens) expect(observacaoDoItem(item, quadro)).not.toContain("—");
  });

  it("nenhum texto do arquivo tem travessão", () => {
    expect(readFileSync(CAMINHO_PADRAO, "utf8")).not.toContain("—");
  });
});

describe("decidirAcao", () => {
  const desejado: CabecalhoDesejado = {
    cursoId: "curso-bsi",
    tipo: "TOTAL",
    escopo: "INTERNA",
    cargaHoraria: 60,
    observacoes: "Quadro de equivalências do BSI, currículo antigo (FACOM/UFU, 23/07/2026), alternativa 2.",
    statusValidacao: "PENDENTE_CONFERENCIA",
    fonteUrl: quadro.fonte.url,
    coletadoEm: new Date("2026-10-09"),
  };
  const itens = [
    { disciplinaId: "gsi005", lado: "ORIGEM" as const },
    { disciplinaId: "gbc016", lado: "EQUIVALENTE" as const },
  ];
  const existente = (mudar: Partial<EquivalenciaExistente> = {}): EquivalenciaExistente => ({
    ...desejado,
    itens: itens.map((i) => ({ ...i, disciplinaExternaId: null })),
    ...mudar,
  });

  it("cria quando não existe", () => {
    expect(decidirAcao(null, desejado, itens).acao).toBe("criar");
  });

  it("mantém quando nada mudou, mesmo com a ordem dos itens trocada", () => {
    const igual = existente({ itens: [...existente().itens].reverse() });
    expect(decidirAcao(igual, desejado, itens)).toEqual({ acao: "manter", diferencas: [], itensMudam: false });
  });

  it("atualiza o cabeçalho sem trocar os itens", () => {
    const d = decidirAcao(existente({ observacoes: "outra" }), desejado, itens);
    expect(d).toEqual({ acao: "atualizar", diferencas: ["observacoes"], itensMudam: false });
  });

  it("troca os itens quando a disciplina equivalente muda de matriz", () => {
    const outraMatriz = existente({
      itens: [
        { disciplinaId: "gsi005", disciplinaExternaId: null, lado: "ORIGEM" },
        { disciplinaId: "gbc016-2012", disciplinaExternaId: null, lado: "EQUIVALENTE" },
      ],
    });
    expect(decidirAcao(outraMatriz, desejado, itens)).toMatchObject({ acao: "atualizar", itensMudam: true });
  });

  it("não decide por cima de outro curso de origem", () => {
    expect(decidirAcao(existente({ cursoId: "outro" }), desejado, itens).acao).toBe("conflito");
  });

  it("ignora status, parecer e ativa (decisão da coordenação)", () => {
    const decidida = { ...existente(), status: "REJEITADA", parecer: "não", ativa: false };
    expect(decidirAcao(decidida, desejado, itens).acao).toBe("manter");
  });
});
