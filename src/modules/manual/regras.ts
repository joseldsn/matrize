import type { Manual } from "./tipos";

export interface GrupoDoSumario {
  titulo: string;
  secoes: Array<{ id: string; titulo: string }>;
}

export function sumarioDoManual(manual: Manual): GrupoDoSumario[] {
  return manual.grupos.map((g) => ({ titulo: g.titulo, secoes: g.secoes.map((s) => ({ id: s.id, titulo: s.titulo })) }));
}

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const TRAVESSAO = String.fromCharCode(0x2014);
const MEIA_RISCA = String.fromCharCode(0x2013);
const ASPAS_CURVAS = [String.fromCharCode(0x201c), String.fromCharCode(0x201d)];

export interface NomeCitado {
  secao: string;
  nome: string;
}

export function nomesCitados(manual: Manual): NomeCitado[] {
  const nomes: NomeCitado[] = [];
  for (const grupo of manual.grupos) {
    for (const s of grupo.secoes) {
      for (const texto of [s.resumo, ...s.passos, ...(s.avisos ?? [])]) {
        for (const m of texto.matchAll(/"([^"]+)"/g)) nomes.push({ secao: s.id, nome: m[1]! });
      }
    }
  }
  return nomes;
}

function meiaRiscaFora(texto: string): boolean {
  for (let i = 0; i < texto.length; i++) {
    if (texto[i] !== MEIA_RISCA) continue;
    if (!/\d/.test(texto[i - 1] ?? "") || !/\d/.test(texto[i + 1] ?? "")) return true;
  }
  return false;
}

export function problemasDoManual(manual: Manual, prefixo: string): string[] {
  const problemas: string[] = [];
  const texto = (onde: string, valor: string) => {
    if (valor.includes(TRAVESSAO)) problemas.push(`${onde}: travessão no texto`);
    if (ASPAS_CURVAS.some((a) => valor.includes(a))) problemas.push(`${onde}: use aspas retas nos nomes da tela`);
    if (meiaRiscaFora(valor)) problemas.push(`${onde}: meia-risca fora de intervalo numérico`);
  };

  texto("título do manual", manual.titulo);
  texto("introdução", manual.introducao);

  const ids = new Set<string>();
  const titulos = new Set<string>();
  const grupos = new Set<string>();
  for (const grupo of manual.grupos) {
    texto(`grupo "${grupo.titulo}"`, grupo.titulo);
    if (grupos.has(grupo.titulo)) problemas.push(`grupo "${grupo.titulo}": título de grupo repetido`);
    grupos.add(grupo.titulo);
    if (grupo.secoes.length === 0) problemas.push(`grupo "${grupo.titulo}": sem seção`);
    for (const s of grupo.secoes) {
      const onde = `seção "${s.id}"`;
      if (!KEBAB.test(s.id)) problemas.push(`${onde}: id fora de kebab-case`);
      if (ids.has(s.id)) problemas.push(`${onde}: id repetido`);
      ids.add(s.id);
      if (titulos.has(s.titulo)) problemas.push(`${onde}: título repetido ("${s.titulo}")`);
      titulos.add(s.titulo);
      if (s.passos.length === 0) problemas.push(`${onde}: sem passo`);
      texto(onde, s.titulo);
      texto(onde, s.resumo);
      for (const p of s.passos) texto(onde, p);
      for (const a of s.avisos ?? []) texto(onde, a);
      if (s.tela) {
        texto(onde, s.tela.rotulo);
        const { href } = s.tela;
        if (/[[\]]/.test(href)) problemas.push(`${onde}: href "${href}" com segmento dinâmico`);
        if (href !== prefixo && !href.startsWith(`${prefixo}/`) && !href.startsWith(`${prefixo}?`) && !href.startsWith(`${prefixo}#`)) {
          problemas.push(`${onde}: href "${href}" fora do prefixo ${prefixo}`);
        }
      }
    }
  }
  return problemas;
}

function segmentos(caminho: string): string[] {
  return caminho.split("/").filter((s) => s !== "" && !(s.startsWith("(") && s.endsWith(")")));
}

export function rotaExiste(href: string, rotas: readonly string[]): boolean {
  const caminho = href.split("#")[0]!.split("?")[0]!;
  const alvo = segmentos(caminho);
  return rotas.some((rota) => {
    const seg = segmentos(rota);
    return seg.length === alvo.length && seg.every((s, i) => (s.startsWith("[") && s.endsWith("]") ? true : s === alvo[i]));
  });
}
