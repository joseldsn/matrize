import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { CORES, VARIAVEIS } from "./tokens";

const raiz = join(__dirname, "..", "..");
const ler = (caminho: string) => readFileSync(join(raiz, caminho), "utf8");

const DE_EXECUCAO = ["font-sans", "font-mono", "mz-acesso-colunas", "mz-indicador-colunas", "rodape-ocupado", "topo-fixo", "barra-inferior-ocupada", "bandeja-ocupada", "semana-fixa-ocupada", "semana-agenda-max", "faixa-inst", "faixa-visivel"];

describe("tokens", () => {
  it("tokens.ts e tokens.css estão em dia com o design-tokens.json", () => {
    const fonte = JSON.parse(ler("src/styles/design-tokens.json")) as {
      color: { tokens: Array<{ name: string; value: string }> };
    };
    const css = ler("src/styles/tokens.css");
    for (const t of fonte.color.tokens) {
      expect(css, `--${t.name} no tokens.css`).toContain(`--${t.name}:`);
      if (!t.value.startsWith("{")) {
        expect(CORES[t.name as keyof typeof CORES], t.name).toBe(t.value.toUpperCase());
      }
    }
  });

  it("todo var() do CSS do app existe", () => {
    const definidas = new Set<string>([...VARIAVEIS, ...DE_EXECUCAO]);
    for (const arquivo of ["src/styles/ds.css", "src/styles/tokens.css", "src/app/globals.css"]) {
      const usadas = [...ler(arquivo).matchAll(/var\(--([\w-]+)/g)].map((m) => m[1]);
      const faltando = [...new Set(usadas)].filter((v) => !definidas.has(v));
      expect(faltando, arquivo).toEqual([]);
    }
  });

  it("o CSS do Design System não traz valor de reserva nos var()", () => {
    expect(ler("src/styles/ds.css")).not.toMatch(/var\(--[\w-]+,/);
  });
});

const luminancia = (hex: string) => {
  const [r, g, b] = (hex.replace("#", "").match(/../g) ?? []).map((x) => {
    const v = parseInt(x, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const razao = (a: string, b: string) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

type Cor = keyof typeof CORES;
const pares: Array<[Cor, Cor, number]> = [];
const neutros: Cor[] = ["superficie", "fundo", "superficie-sutil"];
for (const t of [
  "texto", "texto-secundario", "texto-terciario", "acento", "acento-forte",
  "institucional", "sucesso", "atencao", "perigo", "info",
] as Cor[]) {
  for (const f of neutros) pares.push([t, f, 4.5]);
}
for (const f of neutros) {
  pares.push(["borda-controle", f, 3]);
  pares.push(["acento", f, 3]);
}
pares.push(["acento", "acento-suave", 4.5]);
pares.push(["acento-forte", "acento-suave", 4.5]);
pares.push(["texto-secundario", "acento-suave", 4.5]);
pares.push(["texto", "acento-suave", 4.5]);
for (const t of [
  "texto", "texto-secundario", "texto-terciario", "sucesso", "atencao", "perigo", "info", "acento",
] as Cor[]) {
  pares.push([t, "acento-selecao", 4.5]);
}
pares.push(["sobre-acento", "acento", 4.5]);
pares.push(["sobre-acento", "acento-forte", 4.5]);
pares.push(["sobre-acento", "perigo", 4.5]);

describe("contraste", () => {
  it("são os 51 pares do Design System", () => {
    expect(pares).toHaveLength(51);
  });

  it.each(pares)("%s sobre %s passa de %s:1", (texto, fundo, minimo) => {
    expect(razao(CORES[texto], CORES[fundo])).toBeGreaterThanOrEqual(minimo);
  });

  it("os semânticos passam de 4,5:1 no próprio fundo", () => {
    for (const s of ["sucesso", "atencao", "perigo", "info"] as const) {
      expect(razao(CORES[s], CORES[`${s}-fundo`]), s).toBeGreaterThanOrEqual(4.5);
    }
  });
});
