// Encontra os K caminhos mais pesados de um DAG com ordenação topológica e programação dinâmica com
// max (Cormen, seção 24.2). Com ciclo, devolve vazio, então valide antes com detectarCiclo.

import type { ArestaSimples } from "./grafo-camadas-bfs";

export interface CaminhoCritico {
  readonly nosOrdenados: readonly string[];
  readonly nosSet: ReadonlySet<string>;
  readonly arestasSet: ReadonlySet<string>;
  readonly cargaTotal: number;
}

export interface ResultadoCaminhosCriticos {
  readonly caminhos: readonly CaminhoCritico[];
  readonly nosSet: ReadonlySet<string>;
  readonly arestasSet: ReadonlySet<string>;
  readonly indicePorNo: ReadonlyMap<string, number>;
}

const VAZIO: ResultadoCaminhosCriticos = {
  caminhos: [],
  nosSet: new Set(),
  arestasSet: new Set(),
  indicePorNo: new Map(),
};

export function calcularCaminhosCriticos(
  nos: readonly string[],
  arestas: readonly ArestaSimples[],
  pesoPorNo: ReadonlyMap<string, number>,
  topK = 3,
): ResultadoCaminhosCriticos {
  if (nos.length === 0 || topK <= 0) return VAZIO;

  const adjSaida = new Map<string, string[]>();
  const grauEntrada = new Map<string, number>();
  const grauSaida = new Map<string, number>();
  for (const n of nos) {
    adjSaida.set(n, []);
    grauEntrada.set(n, 0);
    grauSaida.set(n, 0);
  }
  for (const a of arestas) {
    if (!adjSaida.has(a.origem)) adjSaida.set(a.origem, []);
    if (!grauEntrada.has(a.destino)) grauEntrada.set(a.destino, 0);
    if (!grauSaida.has(a.origem)) grauSaida.set(a.origem, 0);
    adjSaida.get(a.origem)!.push(a.destino);
    grauEntrada.set(a.destino, (grauEntrada.get(a.destino) ?? 0) + 1);
    grauSaida.set(a.origem, (grauSaida.get(a.origem) ?? 0) + 1);
  }

  const grauKahn = new Map(grauEntrada);

  const topo: string[] = [];
  const fila: string[] = [];
  for (const n of nos) if ((grauKahn.get(n) ?? 0) === 0) fila.push(n);
  while (fila.length > 0) {
    const u = fila.shift()!;
    topo.push(u);
    for (const v of adjSaida.get(u) ?? []) {
      const g = (grauKahn.get(v) ?? 0) - 1;
      grauKahn.set(v, g);
      if (g === 0) fila.push(v);
    }
  }
  if (topo.length !== nos.length) return VAZIO;

  const dist = new Map<string, number>();
  const pai = new Map<string, string | null>();
  for (const n of nos) {
    dist.set(n, pesoPorNo.get(n) ?? 0);
    pai.set(n, null);
  }
  for (const u of topo) {
    const distU = dist.get(u) ?? 0;
    for (const v of adjSaida.get(u) ?? []) {
      const candidato = distU + (pesoPorNo.get(v) ?? 0);
      if (candidato > (dist.get(v) ?? 0)) {
        dist.set(v, candidato);
        pai.set(v, u);
      }
    }
  }

  const folhas: { id: string; carga: number }[] = [];
  for (const n of nos) {
    const semSucessor = (grauSaida.get(n) ?? 0) === 0;
    const temPredecessor = (grauEntrada.get(n) ?? 0) > 0;
    if (semSucessor && temPredecessor) {
      folhas.push({ id: n, carga: dist.get(n) ?? 0 });
    }
  }
  folhas.sort((a, b) => b.carga - a.carga);

  const escolhidas = folhas.slice(0, topK);
  if (escolhidas.length === 0) return VAZIO;

  const caminhos: CaminhoCritico[] = [];
  const nosUniao = new Set<string>();
  const arestasUniao = new Set<string>();
  const indicePorNo = new Map<string, number>();

  for (let i = 0; i < escolhidas.length; i++) {
    const folha = escolhidas[i];
    const nosCaminho: string[] = [];
    const arestasCaminho = new Set<string>();
    let atual: string | null = folha.id;
    while (atual !== null) {
      nosCaminho.push(atual);
      const anterior: string | null = pai.get(atual) ?? null;
      if (anterior !== null) arestasCaminho.add(`${anterior}->${atual}`);
      atual = anterior;
    }
    nosCaminho.reverse();

    for (const n of nosCaminho) {
      nosUniao.add(n);
      if (!indicePorNo.has(n)) indicePorNo.set(n, i);
    }
    for (const e of arestasCaminho) arestasUniao.add(e);

    caminhos.push({
      nosOrdenados: nosCaminho,
      nosSet: new Set(nosCaminho),
      arestasSet: arestasCaminho,
      cargaTotal: folha.carga,
    });
  }

  return {
    caminhos,
    nosSet: nosUniao,
    arestasSet: arestasUniao,
    indicePorNo,
  };
}
