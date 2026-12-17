// Gera src/components/ds/icones.ts a partir dos SVGs do Font Awesome Free 6.6.0, que saem de
// `npm pack @fortawesome/fontawesome-free@6.6.0`. Para um ícone novo, acrescente-o ao MAPA de mapa-fa.mjs.
// Uso: node scripts/icones/extrair-icones-fa.mjs <pasta package/svgs> [arquivo de saída]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { MAPA } from "./mapa-fa.mjs";

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const [SVGS, ARQUIVO = path.join(raiz, "src", "components", "ds", "icones.ts")] = process.argv.slice(2);
if (!SVGS) throw new Error("Uso: node scripts/icones/extrair-icones-fa.mjs <pasta package/svgs> [arquivo de saída]");
const saida = {};
for (const [lucide, alvo] of Object.entries(MAPA)) {
  if (lucide === "file-search") continue;
  const [estilo, nome] = alvo.includes("/") ? alvo.split("/") : ["solid", alvo];
  const fonte = fs.readFileSync(path.join(SVGS, estilo, `${nome}.svg`), "utf8");
  const vb = /viewBox="0 0 (\d+) 512"/.exec(fonte);
  const caminhos = [...fonte.matchAll(/<path d="([^"]+)"/g)];
  if (!vb || caminhos.length !== 1) throw new Error(`${estilo}/${nome}: viewBox ${vb && vb[1]}, ${caminhos.length} caminhos`);
  if (saida[nome]) throw new Error(`nome repetido: ${nome}`);
  saida[nome] = [Number(vb[1]), caminhos[0][1]];
}
const linhas = [
  "/*! Desenhos de ícones do Font Awesome Free 6.6.0 by @fontawesome, https://fontawesome.com",
  " * Licença dos ícones: CC BY 4.0 (https://fontawesome.com/license/free). Copyright 2024 Fonticons, Inc.",
  ' * Estilo solid, como no portal ufu.br; só "circle" vem do estilo regular. Cada ícone: [largura, caminho], altura 512.',
  " * Gerado por scripts/icones/extrair-icones-fa.mjs. Nome de ícone errado não compila. */",
  "",
  "export const ICONES = {",
  ...Object.entries(saida).map(([nome, [largura, d]]) => `  ${JSON.stringify(nome)}: [${largura}, ${JSON.stringify(d)}],`),
  "} as const satisfies Record<string, readonly [number, string]>;",
  "",
  "export type NomeIcone = keyof typeof ICONES;",
  "",
];
fs.writeFileSync(ARQUIVO, linhas.join("\n"));
console.log(`icones: ${Object.keys(saida).length} em ${path.relative(raiz, ARQUIVO)}`);
