// Gera src/styles/tokens.css e tokens.ts a partir de src/styles/design-tokens.json. Rode pnpm tokens
// sempre que o design-tokens.json mudar; o teste de tokens acusa quando os arquivos ficam para trás.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const fonte = JSON.parse(readFileSync(join(raiz, "src/styles/design-tokens.json"), "utf8"));

const cores = Object.fromEntries(fonte.color.tokens.map((t) => [t.name, String(t.value)]));
const resolver = (nome, vistos = new Set()) => {
  const v = cores[nome];
  if (v === undefined) throw new Error(`token de cor inexistente: ${nome}`);
  const ref = /^\{(.+)\}$/.exec(v);
  if (!ref) return v.toUpperCase();
  if (vistos.has(nome)) throw new Error(`referência circular em ${nome}`);
  vistos.add(nome);
  return resolver(ref[1], vistos);
};
const cssCor = (v) => {
  const ref = /^\{(.+)\}$/.exec(v);
  return ref ? `var(--${ref[1]})` : v.toUpperCase();
};

const grupo = (chave) => fonte[chave].tokens.map((t) => [t.name, String(t.value)]);
const estilos = fonte.type.groups.flatMap((g) => g.styles);

const linhasCss = [
  "/* Gerado por scripts/gerar-tokens.mjs a partir de src/styles/design-tokens.json.",
  "   Não editar à mão: mudar o design-tokens.json e rodar `pnpm tokens`. */",
  "",
  ":root {",
  "  /* cor */",
  ...fonte.color.tokens.map((t) => `  --${t.name}: ${cssCor(String(t.value))};`),
  "",
  "  /* fonte (as variáveis --font-sans e --font-mono vêm do next/font, no layout raiz) */",
  "  --fonte-sans: var(--font-sans), system-ui, sans-serif;",
  "  --fonte-mono: var(--font-mono), ui-monospace, monospace;",
  ...estilos.flatMap((s) => [`  --${s.name}-tamanho: ${s.fontSize};`, `  --${s.name}-linha: ${s.lineHeight};`]),
  "",
  "  /* espaço, raio, sombra e tamanho */",
  ...grupo("spacing").map(([n, v]) => `  --${n}: ${v};`),
  ...grupo("radius").map(([n, v]) => `  --${n}: ${v};`),
  ...grupo("shadow").map(([n, v]) => `  --${n}: ${v};`),
  ...grupo("size").map(([n, v]) => `  --${n}: ${v};`),
  "",
  "  /* movimento */",
  "  --movimento-controle: 150ms;",
  "  --movimento-folha: 250ms;",
  "  --curva-saida: cubic-bezier(0.2, 0, 0, 1);",
  "}",
  "",
];

const corResolvida = Object.fromEntries(Object.keys(cores).map((n) => [n, resolver(n)]));
const linhasTs = [
  "// Gerado por scripts/gerar-tokens.mjs a partir de src/styles/design-tokens.json.",
  "// Não editar à mão: mudar o design-tokens.json e rodar `pnpm tokens`.",
  "",
  "/** Cores do Design System em hex, com as referências ({acento}) já resolvidas. */",
  `export const CORES = ${JSON.stringify(corResolvida, null, 2)} as const;`,
  "",
  "export type NomeCor = keyof typeof CORES;",
  "",
  "/** Nomes de todas as variáveis CSS definidas em tokens.css (sem o \"--\"). */",
  `export const VARIAVEIS = ${JSON.stringify(
    linhasCss.map((l) => /^\s+--([\w-]+):/.exec(l)?.[1]).filter(Boolean),
    null,
    2,
  )} as const;`,
  "",
];

writeFileSync(join(raiz, "src/styles/tokens.css"), linhasCss.join("\n"));
writeFileSync(join(raiz, "src/styles/tokens.ts"), linhasTs.join("\n"));
console.log(`tokens.css e tokens.ts gerados (${fonte.color.tokens.length} cores).`);
