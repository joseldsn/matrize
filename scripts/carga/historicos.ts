import fs from "node:fs";
import path from "node:path";

import { extrairItensPdf } from "../../src/lib/pdf/extrair-itens";
import { extrairTextoPdf } from "../../src/modules/historico-importacao/service";
import {
  linhasDoVisual,
  montarValidavel,
  type HistoricoSintetico,
  type LinhaSintetica,
  type SemestreSintetico,
} from "../../src/modules/historico-importacao/ufu/amostras";
import { lerHistoricoValidavel } from "../../src/modules/historico-importacao/ufu/validavel";
import { lerHistoricoVisual } from "../../src/modules/historico-importacao/ufu/visual";

export const CURSO_SINTETICO = { codigo: "115728BN", nome: "Graduação em Sistemas de Informação: Bacharelado - Noturno" };
export const CURRICULO_SINTETICO = "2022-2";
export const PASTA_PDFS = path.join(process.cwd(), "carga", "pdfs");

const RAIZ_DADOS = path.join(process.cwd(), "dados", "ufu", "facom");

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

interface DisciplinaDaGrade {
  codigo: string;
  nome: string;
  ch: number;
  periodo: number;
}

const lerJson = (arquivo: string): unknown => JSON.parse(fs.readFileSync(arquivo, "utf8"));

function disciplinasDaGrade(): DisciplinaDaGrade[] {
  const grade = lerJson(path.join(RAIZ_DADOS, "grades", "bsi-2022-2.json")) as {
    itens: { codigoFicha: string; periodo: number | null; tipo: string }[];
  };
  return grade.itens
    .filter((i) => i.tipo === "OBRIGATORIA" && i.periodo !== null && i.periodo <= 5)
    .map((i) => {
      const [codigo, pasta] = i.codigoFicha.split("@");
      const ficha = lerJson(path.join(RAIZ_DADOS, "fichas", pasta!, `${codigo!.toLowerCase()}.json`)) as {
        codigo: string;
        nome: string;
        chTotal: number;
      };
      return { codigo: ficha.codigo, nome: ficha.nome, ch: ficha.chTotal, periodo: i.periodo! };
    });
}

let semente = 20261126;
function sortear(min: number, max: number): number {
  semente = (semente * 1103515245 + 12345) % 2147483648;
  return min + (semente % (max - min + 1));
}

function quebrarNome(nome: string): [string, string | undefined] {
  if (nome.length <= 40) return [nome, undefined];
  const corte = nome.lastIndexOf(" ", 40);
  return corte > 0 ? [nome.slice(0, corte), nome.slice(corte + 1)] : [nome, undefined];
}

type Resultado = "aprovado" | "reprovado" | "sem aproveitamento";

interface Cursada {
  linha: LinhaSintetica;
  ch: number;
  nota: number;
}

function cursar(d: DisciplinaDaGrade, resultado: Resultado): Cursada {
  const [nome, nome2] = quebrarNome(d.nome);
  const aulas = Math.round(d.ch * 1.2);
  const base = { codigo: d.codigo, nome, ...(nome2 ? { nome2 } : {}), ch: String(d.ch), aulas: String(aulas) };
  if (resultado === "sem aproveitamento") {
    return { linha: { ...base, nota: "****", faltas: String(Math.ceil(aulas * 0.3)), situacao: "S/Aproveitamento" }, ch: d.ch, nota: 0 };
  }
  const nota = resultado === "aprovado" ? sortear(62, 96) : sortear(20, 55);
  const faltas = sortear(0, Math.floor(aulas * 0.15));
  return {
    linha: { ...base, nota: String(nota), faltas: String(faltas), situacao: resultado === "aprovado" ? "Aprovado" : "Reprovado" },
    ch: d.ch,
    nota,
  };
}

const indice = (n: number) => n.toFixed(3).replace(".", ",");
const media = (c: Cursada[]) => c.reduce((t, x) => t + x.nota * x.ch, 0) / Math.max(1, c.reduce((t, x) => t + x.ch, 0));

const hoje = () => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date());
function maisDias(data: string, n: number): string {
  const [d, m, a] = data.split("/").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(new Date(Date.UTC(a!, m! - 1, d! + n)));
}

export function historicoSintetico(emitidoEm = hoje()): HistoricoSintetico {
  const disciplinas = disciplinasDaGrade();
  const doPeriodo = (p: number) => {
    const lista = disciplinas.filter((d) => d.periodo === p);
    if (lista.length < 3) throw new Error(`A grade BSI 2022-2 tem só ${lista.length} obrigatória(s) no ${p}º período.`);
    return lista;
  };
  const [p1, p2, p3, p4, p5] = [1, 2, 3, 4, 5].map(doPeriodo) as [DisciplinaDaGrade[], DisciplinaDaGrade[], DisciplinaDaGrade[], DisciplinaDaGrade[], DisciplinaDaGrade[]];
  const reprovadaP1 = p1[1]!;
  const semAproveitamentoP3 = p3[2]!;

  const plano: { ano: number; semestre: 1 | 2; cursadas: Cursada[] }[] = [
    { ano: 2024, semestre: 1, cursadas: p1.map((d) => cursar(d, d === reprovadaP1 ? "reprovado" : "aprovado")) },
    { ano: 2024, semestre: 2, cursadas: [...p2, reprovadaP1].map((d) => cursar(d, "aprovado")) },
    { ano: 2025, semestre: 1, cursadas: p3.map((d) => cursar(d, d === semAproveitamentoP3 ? "sem aproveitamento" : "aprovado")) },
    { ano: 2025, semestre: 2, cursadas: [...p4, semAproveitamentoP3].map((d) => cursar(d, "aprovado")) },
    { ano: 2026, semestre: 1, cursadas: p5.map((d) => cursar(d, "aprovado")) },
  ];

  const acumuladas: Cursada[] = [];
  const semestres: SemestreSintetico[] = plano.map((s) => {
    acumuladas.push(...s.cursadas);
    return {
      ano: s.ano,
      semestre: s.semestre,
      linhas: s.cursadas.map((c) => c.linha),
      total: { ch: String(s.cursadas.reduce((t, c) => t + c.ch, 0)), mga: indice(media(s.cursadas)), cra: indice(media(acumuladas)) },
    };
  });
  const cra = indice(media(acumuladas));

  return {
    matricula: "12411XYZ900",
    nome: "Aluno Sintético de Carga",
    curso: CURSO_SINTETICO,
    curriculo: CURRICULO_SINTETICO,
    ingresso: { ano: 2024, semestre: 1 },
    geradoEm: emitidoEm,
    validoAte: maisDias(emitidoEm, 90),
    impressaoVisual: emitidoEm,
    semestres,
    geral: { mga: cra, cra },
  };
}

export interface HistoricosGerados {
  validavel: Buffer;
  visual: Buffer;
  tentativas: number;
  semestres: number;
}

export async function gerarHistoricos(pasta = PASTA_PDFS): Promise<HistoricosGerados> {
  const h = historicoSintetico();

  const paginasValidavel: Texto[][] = montarValidavel(h).map((p) =>
    p.itens.map((i) => (i.x < 72 && Math.abs(i.x + i.w - 70) < 0.5 ? { ...i, x: 70 - largura(i.str, 8) } : i)),
  );
  const paginaVisual: Texto[] = linhasDoVisual(h).map((s, i) => ({ x: 20, y: 560 - i * 12, str: s.replace(/\t/g, "   ") }));
  const validavel = montarPdf(paginasValidavel, [595, 842]);
  const visual = montarPdf([paginaVisual], [842, 595]);

  const v = lerHistoricoValidavel(await extrairItensPdf(validavel));
  const vi = lerHistoricoVisual(await extrairTextoPdf(visual));
  const esperadas = h.semestres.flatMap((s) => s.linhas).length;
  const problemas = [
    v.tentativas.length !== esperadas && `Validável: ${v.tentativas.length} tentativas, esperadas ${esperadas}`,
    v.curso?.codigo !== h.curso.codigo && `Validável: curso ${v.curso?.codigo}`,
    v.curriculo !== h.curriculo && `Validável: currículo ${v.curriculo}`,
    v.matricula !== vi.matricula && `matrículas diferentes: ${v.matricula} e ${vi.matricula}`,
    vi.semestres.length !== h.semestres.length && `Visual: ${vi.semestres.length} semestres, esperados ${h.semestres.length}`,
  ].filter(Boolean);
  if (problemas.length) throw new Error(`Os leitores não leram os PDFs sintéticos: ${problemas.join("; ")}`);

  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(path.join(pasta, "validavel.pdf"), validavel);
  fs.writeFileSync(path.join(pasta, "visual.pdf"), visual);
  return { validavel, visual, tentativas: esperadas, semestres: h.semestres.length };
}

if (require.main === module) {
  const pasta = process.argv[2] ? path.resolve(process.argv[2]) : PASTA_PDFS;
  gerarHistoricos(pasta)
    .then((g) => {
      console.log(
        `PDFs sintéticos em ${path.relative(process.cwd(), pasta) || "."}: Validável com ${g.tentativas} linhas ` +
          `(${(g.validavel.length / 1024).toFixed(0)} KB) e Visual com ${g.semestres} semestres (${(g.visual.length / 1024).toFixed(0)} KB).`,
      );
      process.exit(0);
    })
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
