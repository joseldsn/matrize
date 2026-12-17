/**
 * Gera rascunhos das fichas de disciplina a partir dos PDFs do SEI baixados em
 * dados/ufu/facom/fontes/<grade>/. Tudo sai como PENDENTE_CONFERENCIA até alguém conferir com o PDF.
 *
 *   pnpm exec tsx scripts/coleta-facom/extrair-ficha-pdf.ts --grade bcc-2023-1 [--somente GBC043]
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { extrairItensPdf } from "../../src/lib/pdf/extrair-itens";
import { extrairLinhas } from "./linhas-pdf";

interface ItemInventario {
  codigo: string;
  nome: string;
  periodo: number | null;
  tipo: "OBRIGATORIA" | "OPTATIVA";
  url: string;
}

interface FichaExtraida {
  codigo: string | null;
  nomeNaFicha: string | null;
  sigla: string | null;
  chTeorica: number | null;
  chPratica: number | null;
  chTotal: number | null;
  secoes: Map<string, string>;
  avisos: string[];
}

const SECOES_CONHECIDAS = [
  "OBJETIVOS",
  "EMENTA",
  "PROGRAMA",
  "BIBLIOGRAFIA BÁSICA",
  "BIBLIOGRAFIA COMPLEMENTAR",
  "APROVAÇÃO",
] as const;

const RE_FOOTER = /^Ficha de Componente Curricular .* pg\. \d+$/i;
const RE_SECAO = /^(\d)\s*\.\s*(.+)$/;
// Trabalha sobre o texto sem espaços para tolerar o pdfjs quebrando "horas" em "hor as".
const RE_CH = /(\d+)horas?(\d+)horas?(\d+)horas?/i;
const RE_CODIGO = /^[A-Z]{2,7}\d{2,6}[A-Z]?$/;

function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

function limparConteudo(linhas: string[]): string | null {
  const texto = linhas
    .map((l) => l.replace(/^(\d+)\s+\.\s+/, "$1. "))
    .join("\n")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
  return texto.length > 0 ? texto : null;
}

export async function extrairFicha(buffer: Buffer): Promise<FichaExtraida> {
  const paginas = await extrairItensPdf(buffer);
  const linhas = paginas.flatMap((p) => extrairLinhas(p.itens)).filter((l) => !RE_FOOTER.test(l));

  const ficha: FichaExtraida = {
    codigo: null,
    nomeNaFicha: null,
    sigla: null,
    chTeorica: null,
    chPratica: null,
    chTotal: null,
    secoes: new Map(),
    avisos: [],
  };

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i];
    if (/C[ÓO]DIGO:\s*COMPONENTE CURRICULAR:/i.test(linha) && ficha.codigo === null) {
      const valor = linhas[i + 1] ?? "";
      const [primeiro, ...resto] = valor.split(/\s+/);
      if (primeiro && RE_CODIGO.test(primeiro)) {
        ficha.codigo = primeiro;
        ficha.nomeNaFicha = resto.join(" ").trim() || null;
      } else {
        ficha.avisos.push(`Linha de código/nome inesperada: "${valor.slice(0, 60)}"`);
      }
    }
    if (/UNIDADE ACAD[ÊE]MICA OFERTANTE/i.test(linha) && ficha.sigla === null) {
      // O layout pode vir numa linha só ("... SIGLA: FACOM") ou em duas, com os valores na linha seguinte.
      const inline = linha.match(/SIGLA:\s*([A-Z]{2,12})\b/);
      if (inline) {
        ficha.sigla = inline[1];
      } else {
        const valor = linhas[i + 1] ?? "";
        const tokens = valor.split(/\s+/);
        const ultimo = tokens[tokens.length - 1] ?? "";
        if (/^[A-Z]{2,12}$/.test(ultimo)) ficha.sigla = ultimo;
        else ficha.avisos.push(`Sigla da unidade não reconhecida em: "${valor.slice(0, 60)}"`);
      }
    }
    if (/CH TOTAL TE[ÓO]RICA/i.test(linha) && ficha.chTotal === null) {
      const compactar = (s: string) => s.replace(/\s+/g, "").toLowerCase();
      const junto = compactar(`${linha} ${linhas[i + 1] ?? ""}`);
      const porRotulo = junto.match(
        /te[óo]rica:?(\d+)horas?.*?pr[áa]tica:?(\d+)horas?.*?total:?(\d+)horas?/,
      );
      const m = porRotulo ?? junto.match(RE_CH);
      if (m) {
        ficha.chTeorica = Number(m[1]);
        ficha.chPratica = Number(m[2]);
        ficha.chTotal = Number(m[3]);
      } else {
        ficha.avisos.push(`Linha de CH não reconhecida: "${(linhas[i + 1] ?? linha).slice(0, 60)}"`);
      }
    }
  }

  let secaoAtual: string | null = null;
  let conteudo: string[] = [];
  const fechar = () => {
    if (secaoAtual) {
      const texto = limparConteudo(conteudo);
      if (texto) ficha.secoes.set(secaoAtual, texto);
    }
    conteudo = [];
  };
  for (const linha of linhas) {
    const m = linha.match(RE_SECAO);
    if (m) {
      const titulo = SECOES_CONHECIDAS.find((s) => normalizar(m[2]) === normalizar(s));
      if (titulo) {
        fechar();
        secaoAtual = titulo;
        continue;
      }
    }
    if (secaoAtual) conteudo.push(linha);
  }
  fechar();

  for (const esperada of SECOES_CONHECIDAS) {
    if (esperada !== "APROVAÇÃO" && !ficha.secoes.has(esperada)) {
      ficha.avisos.push(`Seção "${esperada}" ausente ou vazia.`);
    }
  }
  return ficha;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const grade = argv[argv.indexOf("--grade") + 1];
  if (!argv.includes("--grade") || !grade) throw new Error("Informe --grade <slug> (ex.: bcc-2023-1).");
  const somenteIdx = argv.indexOf("--somente");
  const somente = somenteIdx >= 0 ? argv[somenteIdx + 1]?.toUpperCase() : null;

  const raiz = path.join("dados", "ufu", "facom");
  const dirPdf = path.join(raiz, "fontes", grade);
  const dirSaida = path.join(raiz, "fichas", grade);
  const inventario: ItemInventario[] = JSON.parse(
    readFileSync(path.join(dirPdf, "_inventario.json"), "utf-8"),
  );
  mkdirSync(dirSaida, { recursive: true });

  const hoje = new Date().toISOString().slice(0, 10);
  let ok = 0;
  let comAviso = 0;

  for (const item of inventario) {
    if (somente && item.codigo.toUpperCase() !== somente) continue;
    const pdf = path.join(dirPdf, `${item.codigo.toLowerCase()}.pdf`);
    if (!existsSync(pdf)) {
      console.error(`[${item.codigo}] PDF não encontrado: ${pdf}`);
      continue;
    }
    const extraida = await extrairFicha(readFileSync(pdf));

    const avisos = [...extraida.avisos];
    if (extraida.codigo && extraida.codigo !== item.codigo.toUpperCase()) {
      avisos.push(`Código no PDF (${extraida.codigo}) difere do inventário (${item.codigo}).`);
    }
    {
      const amostra = [...extraida.secoes.values()].join(" ");
      const ligaduras = (amostra.match(/\s(fi|fl)\s/g) ?? []).length;
      if (ligaduras >= 3) {
        avisos.push(
          "Texto com perda de ligaduras tipográficas do PDF de origem (ex.: 'é ca' = 'ética', 'fi nal' = 'final'); precisa de revisão humana.",
        );
      }
    }
    if (extraida.nomeNaFicha && normalizar(extraida.nomeNaFicha) !== normalizar(item.nome)) {
      avisos.push(`Nome no PDF ("${extraida.nomeNaFicha}") difere da página de fichas ("${item.nome}").`);
    }

    const observacoes = [
      `Extraído automaticamente do PDF SEI em ${hoje} (scripts/coleta-facom/extrair-ficha-pdf.ts); aguardando conferência humana contra o PDF.`,
      "O modelo SEI desta ficha não traz campos de pré-requisito/có-requisito/núcleo de formação (pré-requisitos constam no fluxo curricular oficial, registrados no arquivo da grade).",
      ...avisos.map((a) => `AVISO DE EXTRAÇÃO: ${a}`),
    ].join(" ");

    const json = {
      codigo: item.codigo.toUpperCase(),
      versao: grade,
      nome: item.nome,
      unidadeOfertante: extraida.sigla,
      chTeorica: extraida.chTeorica,
      chPratica: extraida.chPratica,
      chTotal: extraida.chTotal,
      nucleoFormacao: null,
      preRequisitosTexto: null,
      coRequisitosTexto: null,
      ementa: extraida.secoes.get("EMENTA") ?? null,
      objetivos: extraida.secoes.get("OBJETIVOS") ?? null,
      programa: extraida.secoes.get("PROGRAMA") ?? null,
      bibliografiaBasica: extraida.secoes.get("BIBLIOGRAFIA BÁSICA") ?? null,
      bibliografiaComplementar: extraida.secoes.get("BIBLIOGRAFIA COMPLEMENTAR") ?? null,
      statusValidacao: "PENDENTE_CONFERENCIA",
      statusValidacaoConteudo: "PENDENTE_CONFERENCIA",
      observacoesColeta: observacoes,
      fonte: {
        url: item.url,
        documento: `Ficha de componente curricular ${item.codigo.toUpperCase()}, currículo ${grade} (SEI/UFU)`,
        coletadoEm: hoje,
        metodo: "pdf-texto",
      },
    };

    writeFileSync(
      path.join(dirSaida, `${item.codigo.toLowerCase()}.json`),
      JSON.stringify(json, null, 2) + "\n",
    );
    ok++;
    if (avisos.length > 0) {
      comAviso++;
      console.log(`[${item.codigo}] extraída com ${avisos.length} aviso(s):`);
      for (const a of avisos) console.log(`    - ${a}`);
    }
  }
  console.log(`\n[extrair-ficha-pdf] ${ok} ficha(s) extraída(s), ${comAviso} com aviso.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
