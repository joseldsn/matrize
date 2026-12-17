/**
 * Gera os PDFs sintéticos dos dois históricos da UFU (Validável e Visual) a partir de
 * src/modules/historico-importacao/ufu/amostras.ts e confere a leitura com os leitores do app. Nunca
 * use um histórico real aqui.
 *
 *   echo '{"curso":{"codigo":"PP","nome":"Curso"},"curriculo":"2020-1","disciplinas":[...]}' |
 *     pnpm exec tsx scripts/dados-ficticios/historicos-sinteticos.mts <pasta>
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const { HISTORICO_EXEMPLO, linhasDoVisual, montarValidavel } = require("../../src/modules/historico-importacao/ufu/amostras");
const { extrairItensPdf } = require("../../src/lib/pdf/extrair-itens");
const { extrairTextoPdf } = require("../../src/modules/historico-importacao/service");
const { lerHistoricoValidavel } = require("../../src/modules/historico-importacao/ufu/validavel");
const { lerHistoricoVisual } = require("../../src/modules/historico-importacao/ufu/visual");

interface Texto {
  x: number;
  y: number;
  str: string;
}

const LARGURA: Record<string, number> = { I: 278, J: 500, L: 556, F: 611, T: 611, Z: 611, M: 833, W: 944 };
for (const c of "CDHNRU") LARGURA[c] = 722;
for (const c of "GOQ") LARGURA[c] = 778;
const largura = (s: string, corpo: number) => ([...s].reduce((t, c) => t + (LARGURA[c] ?? (/[A-Z]/.test(c) ? 667 : 556)), 0) * corpo) / 1000;

function literal(s: string): string {
  let saida = "";
  for (const ch of s) {
    const b = ch.codePointAt(0)! <= 0xff ? ch.codePointAt(0)! : 0x3f;
    if (b === 0x28 || b === 0x29 || b === 0x5c) saida += `\\${String.fromCharCode(b)}`;
    else if (b < 0x20 || b > 0x7e) saida += `\\${b.toString(8).padStart(3, "0")}`;
    else saida += String.fromCharCode(b);
  }
  return `(${saida})`;
}

function montarPdf(paginas: Texto[][], [l, a]: [number, number]): Buffer {
  const objetos: Buffer[] = [];
  const fonte = Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>", "latin1");
  objetos.push(Buffer.alloc(0), Buffer.alloc(0), fonte, fonte);
  const filhos: number[] = [];
  for (const textos of paginas) {
    const conteudo = Buffer.from(
      textos.map((t, i) => `BT /F${(i % 2) + 1} 8 Tf 1 0 0 1 ${t.x.toFixed(2)} ${t.y.toFixed(2)} Tm ${literal(t.str)} Tj ET`).join("\n"),
      "latin1",
    );
    const numeroPagina = objetos.length + 1;
    filhos.push(numeroPagina);
    objetos.push(
      Buffer.from(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${l} ${a}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${numeroPagina + 1} 0 R >>`,
        "latin1",
      ),
      Buffer.concat([Buffer.from(`<< /Length ${conteudo.length} >>\nstream\n`, "latin1"), conteudo, Buffer.from("\nendstream", "latin1")]),
    );
  }
  objetos[0] = Buffer.from("<< /Type /Catalog /Pages 2 0 R >>", "latin1");
  objetos[1] = Buffer.from(`<< /Type /Pages /Kids [${filhos.map((n) => `${n} 0 R`).join(" ")}] /Count ${filhos.length} >>`, "latin1");

  const partes: Buffer[] = [Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  let tamanho = partes[0]!.length;
  const posicoes: number[] = [];
  objetos.forEach((o, i) => {
    posicoes.push(tamanho);
    const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, "latin1"), o, Buffer.from("\nendobj\n", "latin1")]);
    partes.push(b);
    tamanho += b.length;
  });
  const xref = [
    "xref",
    `0 ${objetos.length + 1}`,
    "0000000000 65535 f ",
    ...posicoes.map((p) => `${String(p).padStart(10, "0")} 00000 n `),
    "trailer",
    `<< /Size ${objetos.length + 1} /Root 1 0 R >>`,
    "startxref",
    String(tamanho),
    "%%EOF",
  ].join("\n");
  partes.push(Buffer.from(`${xref}\n`, "latin1"));
  return Buffer.concat(partes);
}

interface Pedido {
  curso: { codigo: string; nome: string };
  curriculo: string;
  disciplinas: { codigo: string; nome: string }[];
  emitidoEm?: string;
}

const hoje = () => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date());
function maisDias(data: string, n: number): string {
  const [d, m, a] = data.split("/").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(new Date(Date.UTC(a!, m! - 1, d! + n)));
}

function historicoDoPedido(p: Pedido) {
  if (p.disciplinas.length !== 4) throw new Error("O pedido precisa de quatro disciplinas.");
  const troca = new Map(["EXE001", "EXE002", "EXE003", "EXE004"].map((c, i) => [c, p.disciplinas[i]!]));
  const emitido = p.emitidoEm ?? hoje();
  return {
    ...HISTORICO_EXEMPLO,
    curso: p.curso,
    curriculo: p.curriculo,
    geradoEm: emitido,
    validoAte: maisDias(emitido, 90),
    impressaoVisual: emitido,
    semestres: HISTORICO_EXEMPLO.semestres.map((s: { linhas: { codigo: string; nome: string; nome2?: string }[] }) => ({
      ...s,
      linhas: s.linhas.map((l) => {
        const d = troca.get(l.codigo);
        return d ? { ...l, codigo: d.codigo, nome: d.nome, nome2: undefined } : l;
      }),
    })),
  };
}

async function main() {
  const pasta = process.argv[2];
  if (!pasta) throw new Error("Uso: historicos-sinteticos.mts <pasta> < pedido.json");
  const pedido: Pedido = JSON.parse(fs.readFileSync(0, "utf8"));
  const h = historicoDoPedido(pedido);

  const paginasValidavel: Texto[][] = montarValidavel(h).map((p: { itens: (Texto & { w: number })[] }) =>
    p.itens.map((i) => (i.x < 72 && Math.abs(i.x + i.w - 70) < 0.5 ? { ...i, x: 70 - largura(i.str, 8) } : i)),
  );
  const linhas: string[] = linhasDoVisual(h);
  const paginaVisual: Texto[] = linhas.map((s, i) => ({ x: 20, y: 560 - i * 12, str: s.replace(/\t/g, "   ") }));

  fs.mkdirSync(pasta, { recursive: true });
  const validavel = montarPdf(paginasValidavel, [595, 842]);
  const visual = montarPdf([paginaVisual], [842, 595]);
  fs.writeFileSync(path.join(pasta, "validavel.pdf"), validavel);
  fs.writeFileSync(path.join(pasta, "visual.pdf"), visual);

  const v = lerHistoricoValidavel(await extrairItensPdf(validavel));
  const vi = lerHistoricoVisual(await extrairTextoPdf(visual));
  const esperadas = h.semestres.flatMap((s: { linhas: unknown[] }) => s.linhas).length;
  const problemas = [
    v.tentativas.length !== esperadas && `Validável: ${v.tentativas.length} tentativas, esperadas ${esperadas}`,
    v.curso?.codigo !== pedido.curso.codigo && `Validável: curso ${v.curso?.codigo}`,
    v.curriculo !== pedido.curriculo && `Validável: currículo ${v.curriculo}`,
    v.matricula !== vi.matricula && `matrículas diferentes: ${v.matricula} e ${vi.matricula}`,
    vi.semestres.length !== h.semestres.length && `Visual: ${vi.semestres.length} semestres`,
  ].filter(Boolean);
  if (problemas.length) throw new Error(`Os leitores não leram os PDFs sintéticos: ${problemas.join("; ")}`);
  console.log(
    JSON.stringify({
      tentativas: v.tentativas.map((t: { periodo: string; codigo: string; situacao: string; nota: number | null }) => [t.periodo, t.codigo, t.situacao, t.nota]),
      emitidoEm: v.emitidoEm,
      visual: vi.semestres.map((s: { periodo: string; codigos: string[] }) => [s.periodo, s.codigos.join(" ")]),
    }),
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
