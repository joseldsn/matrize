import type { ItemPdf } from "@/lib/pdf/extrair-itens";

export function pareceValidavel(texto: string): boolean {
  return /HISTÓRICO ESCOLAR/.test(texto) && /Total Créditos\/Carga Horária no Período|Semestre de \d{4}/.test(texto);
}

export function pareceVisual(texto: string): boolean {
  return /Cálculo do CRA/.test(texto) && /Versão do Currículo/.test(texto);
}

export const REGEX_CODIGO = /^[A-Z]{2,8}\d{2,6}[A-Z]?$/;

export function numeroBr(texto: string | null | undefined): number | null {
  const t = (texto ?? "").trim();
  if (!/^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+(,\d+)?$/.test(t)) return null;
  return Number(t.replace(/\./g, "").replace(",", "."));
}

export function dataBr(texto: string | null | undefined): string | null {
  const m = (texto ?? "").trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const [, dia, mes, ano] = m;
  const d = new Date(`${ano}-${mes}-${dia}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.getUTCDate() !== Number(dia)) return null;
  return `${ano}-${mes}-${dia}`;
}

export function anoDoCurriculo(curriculo: string | null): number | null {
  const m = curriculo?.match(/^(\d{4})-\d$/);
  return m ? Number(m[1]) : null;
}

export function ordemDoPeriodo(periodo: string): number {
  const m = periodo.match(/^(\d{4})\/([12])$/);
  return m ? Number(m[1]) * 2 + Number(m[2]) - 1 : 0;
}

export interface LinhaPdf {
  y: number;
  itens: ItemPdf[];
  texto: string;
}

export function linhasDaPagina(itens: readonly ItemPdf[], tolerancia = 2): LinhaPdf[] {
  const ordenados = [...itens].sort((a, b) => b.y - a.y || a.x - b.x);
  const linhas: LinhaPdf[] = [];
  for (const item of ordenados) {
    const ultima = linhas[linhas.length - 1];
    if (ultima && Math.abs(ultima.y - item.y) <= tolerancia) ultima.itens.push(item);
    else linhas.push({ y: item.y, itens: [item], texto: "" });
  }
  for (const l of linhas) {
    l.itens.sort((a, b) => a.x - b.x);
    l.texto = juntar(l.itens);
  }
  return linhas;
}

export function juntar(itens: readonly ItemPdf[]): string {
  let texto = "";
  let fim = -Infinity;
  for (const i of itens) {
    const s = i.str.trim();
    if (!s) continue;
    texto += texto && i.x - fim > 1 ? ` ${s}` : s;
    fim = i.x + i.w;
  }
  return texto.replace(/\s+/g, " ").trim();
}

export const centro = (i: ItemPdf) => i.x + i.w / 2;
