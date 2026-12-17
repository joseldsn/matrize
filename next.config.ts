import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: "standalone",
  // pdf-parse e pdfjs-dist ficam fora do bundle porque, empacotados, quebram na Server Action com
  // "Object.defineProperty called on non-object".
  serverExternalPackages: ["pdf-parse", "pdfjs-dist"],
  // As fontes padrão do pdfjs-dist são lidas por um caminho montado em execução, que o rastreio do
  // build não enxerga. Sem elas, o texto extraído do PDF perde as ligaduras.
  outputFileTracingIncludes: {
    "/**": ["./node_modules/.pnpm/pdfjs-dist@*/node_modules/pdfjs-dist/standard_fonts/**"],
  },
  // As importações aceitam PDF de até 4 MB, e o padrão das Server Actions é 1 MB. Com o padrão, o
  // arquivo maior cairia num erro genérico antes da validação.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
};

export default config;
