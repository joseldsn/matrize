import type { ItemPdf } from "../../src/lib/pdf/extrair-itens";

const TOLERANCIA_Y = 4;

const RE_CONTROLES = new RegExp("[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]", "g");

export function extrairLinhas(itens: ItemPdf[]): string[] {
  const ordenados = [...itens]
    .filter((i) => i.str.trim().length > 0)
    .sort((a, b) => b.y - a.y || a.x - b.x);

  const linhas: string[] = [];
  let atualY: number | null = null;
  let atual: ItemPdf[] = [];
  const fechar = () => {
    if (atual.length === 0) return;
    const texto = atual
      .sort((a, b) => a.x - b.x)
      .map((i) => i.str)
      .join(" ")
      .replace(RE_CONTROLES, "")
      .replace(/\s+/g, " ")
      .trim();
    if (texto) linhas.push(texto);
    atual = [];
  };
  for (const item of ordenados) {
    if (atualY === null || Math.abs(item.y - atualY) > TOLERANCIA_Y) {
      fechar();
      atualY = item.y;
    }
    atual.push(item);
  }
  fechar();
  return linhas;
}
