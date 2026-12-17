import { naFilaDoPdf } from "./fila";

export interface ItemPdf {
  str: string;
  x: number;
  y: number;
  w: number;
}

export interface PaginaPdf {
  pagina: number;
  itens: ItemPdf[];
}

/**
 * Prepara o pdfjs e deve ser chamada antes de importar o pdfjs-dist ou o pdf-parse. No Node, o
 * pdfjs-dist 5 tira o DOMMatrix do @napi-rs/canvas e importa o worker por um caminho montado em
 * execução, que o rastreio do build não enxerga. O pdf-parse/worker importa o canvas por caminho
 * literal e define esses globais.
 */
export async function prepararPdfjs(): Promise<void> {
  await import("pdf-parse/worker");
  await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
}

/**
 * Pasta das 14 fontes padrão do pdfjs-dist. Sem ela, PDFs que usam essas fontes perdem as ligaduras,
 * e "ética" sai como "é ca". A busca parte do process.cwd() porque o webpack troca o import.meta.url
 * por um caminho que não existe em execução, e resolve o pdf.mjs porque o package.json do pacote não
 * entra no rastreio. Sem a pasta, a leitura continua sem as fontes.
 */
async function pastaFontesPadrao(): Promise<string | undefined> {
  const { default: nodeModule } = await import("node:module");
  const { join } = await import("node:path");
  try {
    return nodeModule
      .createRequire(join(process.cwd(), "package.json"))
      .resolve("pdfjs-dist/legacy/build/pdf.mjs")
      .replace(/legacy[\\/]build[\\/]pdf\.mjs$/, "standard_fonts/");
  } catch (e) {
    console.warn("[pdf] fontes padrão do pdfjs-dist não encontradas; o texto pode perder ligaduras.", e);
    return undefined;
  }
}

export function extrairItensPdf(buffer: Buffer): Promise<PaginaPdf[]> {
  return naFilaDoPdf(() => lerItensPdf(buffer));
}

async function lerItensPdf(buffer: Buffer): Promise<PaginaPdf[]> {
  await prepararPdfjs();
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const standardFontDataUrl = await pastaFontesPadrao();
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    isEvalSupported: false,
    standardFontDataUrl,
  }).promise;
  try {
    const paginas: PaginaPdf[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const itens: ItemPdf[] = [];
      for (const it of tc.items) {
        if (!("str" in it) || typeof it.str !== "string" || it.str.trim() === "")
          continue;
        itens.push({
          str: it.str,
          x: it.transform[4],
          y: it.transform[5],
          w: it.width,
        });
      }
      paginas.push({ pagina: p, itens });
      page.cleanup();
    }
    return paginas;
  } finally {
    await doc.destroy().catch(() => {});
  }
}
