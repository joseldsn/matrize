// Imprime as linhas de texto de um PDF, para conferir o layout antes de ajustar um extrator.
// Uso: pnpm exec tsx scripts/coleta-facom/dump-linhas-pdf.ts <arquivo.pdf> [páginas]

import { readFileSync } from "node:fs";
import { extrairItensPdf } from "../../src/lib/pdf/extrair-itens";
import { extrairLinhas } from "./linhas-pdf";

async function main(): Promise<void> {
  const arquivo = process.argv[2];
  if (!arquivo) throw new Error("Informe o caminho do PDF.");
  const maxPaginas = Number(process.argv[3] ?? 99);

  const paginas = await extrairItensPdf(readFileSync(arquivo));
  for (const p of paginas.slice(0, maxPaginas)) {
    console.log(`=== página ${p.pagina} ===`);
    for (const linha of extrairLinhas(p.itens)) {
      console.log(linha.slice(0, 120));
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
