export const LARGURA_NO = 176;
export const ALTURA_NO = 76;
export const VAO_X = 56;
export const VAO_Y = 32;

const FOLGA_PONTA = 2;
const FOLGA_ESQUERDA = 6;
const FOLGA_DIREITA = 16;
const FOLGA_CORREDOR = 6;
const DESVIO_PONTA = 14;

export interface Ponto {
  x: number;
  y: number;
}

type Faixa = (canal: number, grupo: string) => number;
type Porta = (vao: number, grupo: string, altura: number) => number;

interface Canal {
  grupos: Map<string, number>;
  antes: Array<[string, string]>;
}

export function tracarArestas(
  nos: ReadonlyArray<{ id: string; x: number; y: number }>,
  arestas: ReadonlyArray<{ chave: string; de: string; para: string }>,
): Map<string, Ponto[]> {
  const pos = new Map(nos.map((n) => [n.id, n]));
  const xs = [...new Set(nos.map((n) => n.x))].sort((a, b) => a - b);
  const ys = [...new Set(nos.map((n) => n.y))].sort((a, b) => a - b);
  const coluna = (n: { x: number }) => xs.indexOf(n.x);
  const linha = (n: { y: number }) => ys.indexOf(n.y);
  const ocupadas = new Set(nos.map((n) => `${coluna(n)}:${linha(n)}`));
  const livre = (l: number, de: number, ate: number) => {
    for (let c = de; c <= ate; c++) if (ocupadas.has(`${c}:${l}`)) return false;
    return true;
  };

  const vaos = new Map<number, Canal>();
  const corredores = new Map<number, Canal>();
  const pedir = (mapa: Map<number, Canal>, i: number, grupo: string, ordem: number) => {
    const c = mapa.get(i) ?? { grupos: new Map(), antes: [] };
    if (!c.grupos.has(grupo)) c.grupos.set(grupo, ordem);
    mapa.set(i, c);
  };
  const bordas = new Map<
    string,
    { vao: number; y: number; saem: Set<string>; chegam: Map<string, number> }
  >();
  const borda = (vao: number, y: number) => {
    const k = `${vao}:${y}`;
    const b = bordas.get(k) ?? {
      vao,
      y,
      saem: new Set<string>(),
      chegam: new Map<string, number>(),
    };
    bordas.set(k, b);
    return b;
  };
  const chega = (vao: number, y: number, grupo: string, lado: number) => {
    const { chegam } = borda(vao, y);
    if (!chegam.has(grupo)) chegam.set(grupo, lado);
  };

  const rotas: Array<[string, (x: Faixa, y: Faixa, porta: Porta) => Ponto[]]> = [];
  for (const e of arestas) {
    const a = pos.get(e.de);
    const b = pos.get(e.para);
    if (!a || !b || a === b) continue;
    const [ca, cb, la, lb] = [coluna(a), coluna(b), linha(a), linha(b)];
    const de = { x: a.x + LARGURA_NO, y: a.y + ALTURA_NO / 2 };
    const saida = `s:${a.id}`;
    const chegada = `t:${b.id}`;

    if (ca === cb) {
      const para = { x: b.x + LARGURA_NO + FOLGA_PONTA, y: b.y + (ALTURA_NO * 3) / 4 };
      pedir(vaos, ca, saida, de.y);
      borda(ca, de.y).saem.add(saida);
      rotas.push([
        e.chave,
        (x) => [de, { x: x(ca, saida), y: de.y }, { x: x(ca, saida), y: para.y }, para],
      ]);
      continue;
    }

    const para = { x: b.x - FOLGA_PONTA, y: b.y + ALTURA_NO / 2 };
    if (cb === ca + 1 || (cb > ca + 1 && livre(la, ca + 1, cb - 1))) {
      if (de.y === para.y) {
        rotas.push([e.chave, () => [de, para]]);
        continue;
      }
      const vao = cb - 1;
      const grupo = cb === ca + 1 ? saida : chegada;
      pedir(vaos, vao, grupo, cb === ca + 1 ? de.y : para.y);
      borda(vao, de.y).saem.add(grupo);
      chega(vao, para.y, grupo, Math.sign(de.y - para.y));
      rotas.push([
        e.chave,
        (x, _, porta) => {
          const y = porta(vao, grupo, para.y);
          return [de, { x: x(vao, grupo), y: de.y }, { x: x(vao, grupo), y }, { x: para.x, y }];
        },
      ]);
      continue;
    }

    const corredor = lb > la ? lb - 1 : lb;
    const vaoChegada = cb - 1;
    pedir(vaos, ca, saida, de.y);
    borda(ca, de.y).saem.add(saida);
    pedir(corredores, corredor, chegada, b.x);
    pedir(vaos, vaoChegada, chegada, para.y);
    chega(vaoChegada, para.y, chegada, corredor < lb ? -1 : 1);
    rotas.push([
      e.chave,
      (x, y, porta) => {
        const ponta = porta(vaoChegada, chegada, para.y);
        return [
          de,
          { x: x(ca, saida), y: de.y },
          { x: x(ca, saida), y: y(corredor, chegada) },
          { x: x(vaoChegada, chegada), y: y(corredor, chegada) },
          { x: x(vaoChegada, chegada), y: ponta },
          { x: para.x, y: ponta },
        ];
      },
    ]);
  }

  for (const { vao, saem, chegam } of bordas.values()) {
    const c = vaos.get(vao);
    if (c) for (const s of saem) for (const g of chegam.keys()) if (s !== g) c.antes.push([s, g]);
  }

  const x = faixas(vaos, (i) => [
    (i >= 0 ? xs[i]! + LARGURA_NO : xs[0]! - VAO_X / 2) + FOLGA_ESQUERDA,
    (i + 1 < xs.length ? xs[i + 1]! : xs[i]! + LARGURA_NO + VAO_X / 2) - FOLGA_DIREITA,
  ]);
  const y = faixas(corredores, (i) => [
    ys[i]! + ALTURA_NO + FOLGA_CORREDOR,
    (i + 1 < ys.length ? ys[i + 1]! : ys[i]! + ALTURA_NO + VAO_Y) - FOLGA_CORREDOR,
  ]);
  const desvios = new Map<string, number>();
  for (const { vao, y: altura, saem, chegam } of bordas.values())
    for (const [g, lado] of chegam)
      if ([...saem].some((s) => s !== g)) desvios.set(`${vao}|${g}|${altura}`, lado * DESVIO_PONTA);
  const porta: Porta = (vao, grupo, altura) =>
    altura + (desvios.get(`${vao}|${grupo}|${altura}`) ?? 0);
  return new Map(rotas.map(([chave, rota]) => [chave, rota(x, y, porta)]));
}

function faixas(canais: Map<number, Canal>, pontas: (i: number) => [number, number]): Faixa {
  const posicao = new Map<string, number>();
  for (const [i, canal] of canais) {
    const ordem = ordenar(canal);
    const [inicio, fim] = pontas(i);
    const passo = Math.max(0, fim - inicio) / (ordem.length + 1);
    ordem.forEach((g, k) => posicao.set(`${i}|${g}`, Math.round(inicio + passo * (k + 1))));
  }
  return (i, grupo) => posicao.get(`${i}|${grupo}`) ?? 0;
}

function ordenar({ grupos, antes }: Canal): string[] {
  const depois = new Map<string, Set<string>>(
    [...grupos.keys()].map((g) => [g, new Set<string>()]),
  );
  const faltam = new Map<string, number>([...grupos.keys()].map((g) => [g, 0]));
  for (const [a, b] of antes) {
    const seguintes = depois.get(a);
    if (!seguintes || !faltam.has(b) || seguintes.has(b)) continue;
    seguintes.add(b);
    faltam.set(b, faltam.get(b)! + 1);
  }
  const primeiro = (lista: string[]) =>
    lista.reduce((m, g) => {
      const [pg, pm] = [grupos.get(g)!, grupos.get(m)!];
      return pg < pm || (pg === pm && g < m) ? g : m;
    });
  const resto = new Set(grupos.keys());
  const ordem: string[] = [];
  while (resto.size) {
    const livres = [...resto].filter((g) => faltam.get(g)! <= 0);
    const g = primeiro(livres.length ? livres : [...resto]);
    resto.delete(g);
    ordem.push(g);
    for (const h of depois.get(g)!) faltam.set(h, faltam.get(h)! - 1);
  }
  return ordem;
}

export function caminhoArredondado(pontos: readonly Ponto[], raio = 6): string {
  const unicos = pontos.filter(
    (p, i) => i === 0 || p.x !== pontos[i - 1]!.x || p.y !== pontos[i - 1]!.y,
  );
  const p = unicos.filter((q, i) => {
    if (i === 0 || i === unicos.length - 1) return true;
    const [a, c] = [unicos[i - 1]!, unicos[i + 1]!];
    return !((a.x === q.x && q.x === c.x) || (a.y === q.y && q.y === c.y));
  });
  if (p.length < 2) return "";
  const partes = [`M ${p[0]!.x} ${p[0]!.y}`];
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1]!, p[i]!, p[i + 1]!];
    const r = Math.min(raio, distancia(a, b) / 2, distancia(b, c) / 2);
    const antes = andar(b, a, r);
    const depois = andar(b, c, r);
    partes.push(`L ${antes.x} ${antes.y}`, `Q ${b.x} ${b.y} ${depois.x} ${depois.y}`);
  }
  const fim = p[p.length - 1]!;
  partes.push(`L ${fim.x} ${fim.y}`);
  return partes.join(" ");
}

const distancia = (a: Ponto, b: Ponto) => Math.hypot(b.x - a.x, b.y - a.y);

const andar = (de: Ponto, para: Ponto, d: number): Ponto => {
  const t = d / (distancia(de, para) || 1);
  return { x: de.x + (para.x - de.x) * t, y: de.y + (para.y - de.y) * t };
};
