import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { posicionarGrafo } from "@/modules/matrizes/relacoes";
import type { DisciplinaMatriz, RelacaoMatriz } from "@/modules/matrizes/visao";

import {
  ALTURA_NO,
  LARGURA_NO,
  caminhoArredondado,
  tracarArestas,
  type Ponto,
} from "./grafo-rotas";

const PASTA_GRADES = join(__dirname, "..", "..", "dados", "ufu", "facom", "grades");

interface Grade {
  itens: Array<{
    codigoFicha: string;
    periodo?: number | null;
    tipo: string;
    preRequisitos: Array<{ codigo: string; tipo: RelacaoMatriz["tipo"] }>;
  }>;
}

function lerGrade(arquivo: string) {
  const grade = JSON.parse(readFileSync(join(PASTA_GRADES, arquivo), "utf8")) as Grade;
  const codigo = (i: Grade["itens"][number]) => i.codigoFicha.split("@")[0]!;
  const disciplinas: DisciplinaMatriz[] = grade.itens.map((i) => ({
    id: codigo(i),
    codigo: codigo(i),
    nome: codigo(i),
    periodo: i.periodo ?? 0,
    cargaHoraria: 60,
    chTeorica: 60,
    chPratica: 0,
    optativa: i.tipo !== "OBRIGATORIA",
    cor: "blue",
  }));
  const ids = new Set(disciplinas.map((d) => d.id));
  const relacoes: RelacaoMatriz[] = grade.itens.flatMap((i) =>
    i.preRequisitos
      .filter((p) => ids.has(p.codigo))
      .map((p) => ({ origemId: p.codigo, destinoId: codigo(i), tipo: p.tipo })),
  );
  return { disciplinas, relacoes };
}

function desenhar(
  disciplinas: DisciplinaMatriz[],
  relacoes: RelacaoMatriz[],
  soComRelacao = false,
) {
  const layout = posicionarGrafo(disciplinas, relacoes, { filtro: "todas", soComRelacao });
  const visiveis = new Set(layout.nos.map((n) => n.id));
  const arestas = relacoes
    .filter((r) => visiveis.has(r.origemId) && visiveis.has(r.destinoId))
    .map((r) => ({ chave: `${r.origemId}>${r.destinoId}`, de: r.origemId, para: r.destinoId }));
  return { layout, arestas, rotas: tracarArestas(layout.nos, arestas) };
}

type Trecho = [Ponto, Ponto];
const trechos = (pontos: Ponto[]): Trecho[] => pontos.slice(1).map((p, i) => [pontos[i]!, p]);

function cruza([a, b]: Trecho, n: { x: number; y: number }) {
  const [x1, x2] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
  const [y1, y2] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
  return x2 > n.x + 1 && x1 < n.x + LARGURA_NO - 1 && y2 > n.y + 1 && y1 < n.y + ALTURA_NO - 1;
}

const PERTO = 12;

function encostam([a, b]: Trecho, [c, d]: Trecho) {
  const sobra = (p: number, q: number, r: number, s: number) =>
    Math.min(Math.max(p, q), Math.max(r, s)) - Math.max(Math.min(p, q), Math.min(r, s));
  if (a.y === b.y && c.y === d.y && a.y === c.y) return sobra(a.x, b.x, c.x, d.x) > -PERTO;
  if (a.x === b.x && c.x === d.x && a.x === c.x) return sobra(a.y, b.y, c.y, d.y) >= 0;
  return false;
}

const semPontaEmComum = (
  rotas: Map<string, Ponto[]>,
  arestas: Array<{ chave: string; de: string; para: string }>,
) => {
  const lista = arestas.map((e) => ({ e, t: trechos(rotas.get(e.chave)!) }));
  const encostadas: string[] = [];
  for (const [i, p] of lista.entries())
    for (const q of lista.slice(i + 1)) {
      if (p.e.de === q.e.de || p.e.para === q.e.para) continue;
      if (p.t.some((a) => q.t.some((b) => encostam(a, b))))
        encostadas.push(`${p.e.chave} e ${q.e.chave}`);
    }
  return encostadas;
};

const grades = readdirSync(PASTA_GRADES).filter((f) => f.endsWith(".json"));
const casos = grades.flatMap((arquivo) =>
  [false, true].map((soComRelacao) => [arquivo, soComRelacao] as const),
);

describe("traçado das setas nas grades da FACOM", () => {
  it("as grades do dataset estão na pasta", () => {
    expect(grades).toContain("bsi-2022-2.json");
  });

  it.each(grades)(
    "%s: toda seta sai da direita da origem e nenhuma passa por cima de um cartão",
    (arquivo) => {
      const { disciplinas, relacoes } = lerGrade(arquivo);
      const { layout, arestas, rotas } = desenhar(disciplinas, relacoes);
      const pos = new Map(layout.nos.map((n) => [n.id, n]));
      expect(rotas.size).toBe(arestas.length);
      for (const e of arestas) {
        const pontos = rotas.get(e.chave)!;
        const origem = pos.get(e.de)!;
        expect(pontos[0]).toEqual({ x: origem.x + LARGURA_NO, y: origem.y + ALTURA_NO / 2 });
        for (const t of trechos(pontos)) {
          expect(t[0].x === t[1].x || t[0].y === t[1].y, `${e.chave}: trecho ortogonal`).toBe(true);
          for (const n of layout.nos)
            expect(cruza(t, n), `${e.chave} por cima de ${n.id}`).toBe(false);
        }
      }
    },
  );

  it.each(casos)(
    "%s (só com relação: %s): setas sem origem nem destino em comum não se encostam",
    (arquivo, soComRelacao) => {
      const { disciplinas, relacoes } = lerGrade(arquivo);
      const { arestas, rotas } = desenhar(disciplinas, relacoes, soComRelacao);
      expect(semPontaEmComum(rotas, arestas)).toEqual([]);
    },
  );

  it("BSI 2022-2: a cadeia de Algoritmos fica numa linha só", () => {
    const { disciplinas, relacoes } = lerGrade("bsi-2022-2.json");
    const { layout } = desenhar(disciplinas, relacoes);
    const y = new Map(layout.nos.map((n) => [n.id, n.y]));
    expect(new Set(["FACOM32102", "FACOM32201", "FACOM32302"].map((id) => y.get(id))).size).toBe(1);
  });
});

describe("tracarArestas", () => {
  const no = (id: string, coluna: number, linha: number) => ({
    id,
    x: 28 + coluna * 232,
    y: 40 + linha * 108,
  });
  const centro = (linha: number) => 40 + linha * 108 + ALTURA_NO / 2;

  it("vizinho na mesma linha: reta", () => {
    const rotas = tracarArestas(
      [no("a", 0, 0), no("b", 1, 0)],
      [{ chave: "ab", de: "a", para: "b" }],
    );
    expect(rotas.get("ab")).toEqual([
      { x: 28 + LARGURA_NO, y: centro(0) },
      { x: 260 - 2, y: centro(0) },
    ]);
  });

  it("setas da mesma origem dividem a faixa do vão", () => {
    const rotas = tracarArestas(
      [no("a", 0, 0), no("b", 1, 1), no("c", 1, 2)],
      [
        { chave: "ab", de: "a", para: "b" },
        { chave: "ac", de: "a", para: "c" },
      ],
    );
    const [ab, ac] = [rotas.get("ab")!, rotas.get("ac")!];
    expect(ab).toHaveLength(4);
    expect(ab[1]!.x).toBe(ac[1]!.x);
    expect(ab[1]!.x).toBeGreaterThan(28 + LARGURA_NO);
    expect(ab[1]!.x).toBeLessThan(260);
  });

  it("pula período com a linha ocupada: atravessa pelo corredor", () => {
    const rotas = tracarArestas(
      [no("a", 0, 0), no("m", 1, 0), no("b", 2, 0)],
      [{ chave: "ab", de: "a", para: "b" }],
    );
    const ab = rotas.get("ab")!;
    expect(ab).toHaveLength(6);
    const corredor = ab[2]!.y;
    expect(corredor).toBeGreaterThan(40 + ALTURA_NO);
    expect(corredor).toBeLessThan(40 + ALTURA_NO + 32);
    expect(ab.at(-1)).toEqual({ x: 492 - 2, y: centro(0) });
  });

  it("pula período com a linha livre: segue reto", () => {
    const rotas = tracarArestas(
      [no("a", 0, 0), no("m", 1, 1), no("b", 2, 0)],
      [{ chave: "ab", de: "a", para: "b" }],
    );
    expect(rotas.get("ab")).toHaveLength(2);
  });

  it("mesmo período (co-requisito): pelo vão à direita, entrando pela direita do destino", () => {
    const rotas = tracarArestas(
      [no("a", 0, 0), no("b", 0, 1)],
      [{ chave: "ab", de: "a", para: "b" }],
    );
    const ab = rotas.get("ab")!;
    expect(ab[1]!.x).toBeGreaterThan(28 + LARGURA_NO);
    expect(ab.at(-1)!.x).toBe(28 + LARGURA_NO + 2);
  });

  it("quem sai numa altura fica antes de quem chega na mesma altura", () => {
    const rotas = tracarArestas(
      [no("d", 0, 0), no("a", 0, 1), no("b", 1, 1), no("c", 1, 2)],
      [
        { chave: "ac", de: "a", para: "c" },
        { chave: "db", de: "d", para: "b" },
      ],
    );
    expect(rotas.get("ac")![1]!.x).toBeLessThan(rotas.get("db")![1]!.x);
  });

  it("chegada na altura de uma saída do vizinho: a ponta sai do meio, para o lado de onde vem", () => {
    const arestas = [
      { chave: "ad", de: "a", para: "d" },
      { chave: "bc", de: "b", para: "c" },
    ];
    const rotas = tracarArestas(
      [no("a", 0, 0), no("b", 0, 1), no("c", 1, 0), no("d", 1, 1)],
      arestas,
    );
    expect(rotas.get("ad")!.at(-1)).toEqual({ x: 260 - 2, y: centro(1) - 14 });
    expect(rotas.get("bc")!.at(-1)).toEqual({ x: 260 - 2, y: centro(0) + 14 });
    expect(semPontaEmComum(rotas, arestas)).toEqual([]);
  });
});

describe("caminhoArredondado", () => {
  it("reta sem cantos e cantos com o raio", () => {
    expect(
      caminhoArredondado([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ]),
    ).toBe("M 0 0 L 10 0");
    expect(
      caminhoArredondado([
        { x: 0, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 20 },
      ]),
    ).toBe("M 0 0 L 14 0 Q 20 0 20 6 L 20 20");
  });

  it("tira ponto repetido e ponto no meio de uma reta", () => {
    expect(
      caminhoArredondado([
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 5, y: 0 },
        { x: 10, y: 0 },
      ]),
    ).toBe("M 0 0 L 10 0");
  });
});
