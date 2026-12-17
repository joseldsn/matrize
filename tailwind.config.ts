import type { Config } from "tailwindcss";
import { CORES } from "./src/styles/tokens";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        fundo: CORES.fundo,
        superficie: { DEFAULT: CORES.superficie, sutil: CORES["superficie-sutil"] },
        borda: { DEFAULT: CORES.borda, controle: CORES["borda-controle"], acento: CORES["borda-acento"] },
        texto: {
          DEFAULT: CORES.texto,
          secundario: CORES["texto-secundario"],
          terciario: CORES["texto-terciario"],
          desabilitado: CORES["texto-desabilitado"],
        },
        acento: {
          DEFAULT: CORES.acento,
          forte: CORES["acento-forte"],
          suave: CORES["acento-suave"],
          selecao: CORES["acento-selecao"],
        },
        institucional: CORES.institucional,
        sucesso: { DEFAULT: CORES.sucesso, fundo: CORES["sucesso-fundo"] },
        atencao: { DEFAULT: CORES.atencao, fundo: CORES["atencao-fundo"] },
        perigo: { DEFAULT: CORES.perigo, fundo: CORES["perigo-fundo"] },
        info: { DEFAULT: CORES.info, fundo: CORES["info-fundo"] },
      },
      borderRadius: {
        "raio-1": "4px",
        "raio-2": "6px",
        "raio-3": "12px",
      },
      boxShadow: {
        cabecalho: "0 1px 3px rgba(33, 37, 41, 0.08)",
        sobreposicao: "0 8px 24px rgba(33, 37, 41, 0.12), 0 2px 6px rgba(33, 37, 41, 0.08)",
      },
    },
  },
  plugins: [],
};

export default config;
