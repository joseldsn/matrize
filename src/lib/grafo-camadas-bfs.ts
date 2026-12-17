// Calcula a camada de cada nó de um DAG como o maior caminho, em arestas, a partir de uma raiz (BFS de
// Kahn com max). Nó isolado fica na camada 0 e nó em ciclo fica sem camada, então valide antes com
// detectarCiclo.

export interface ArestaSimples {
  readonly origem: string;
  readonly destino: string;
}

export function calcularCamadasBfs(
  nos: readonly string[],
  arestas: readonly ArestaSimples[],
): Map<string, number> {
  const adjSaida = new Map<string, string[]>();
  const grauEntrada = new Map<string, number>();

  for (const n of nos) {
    adjSaida.set(n, []);
    grauEntrada.set(n, 0);
  }
  for (const a of arestas) {
    if (!adjSaida.has(a.origem)) adjSaida.set(a.origem, []);
    if (!grauEntrada.has(a.destino)) grauEntrada.set(a.destino, 0);
    adjSaida.get(a.origem)!.push(a.destino);
    grauEntrada.set(a.destino, (grauEntrada.get(a.destino) ?? 0) + 1);
  }

  const camada = new Map<string, number>();
  const fila: string[] = [];
  for (const n of nos) {
    if ((grauEntrada.get(n) ?? 0) === 0) {
      camada.set(n, 0);
      fila.push(n);
    }
  }

  while (fila.length > 0) {
    const u = fila.shift()!;
    const camadaU = camada.get(u) ?? 0;
    for (const v of adjSaida.get(u) ?? []) {
      const candidata = camadaU + 1;
      const atual = camada.get(v);
      if (atual === undefined || candidata > atual) {
        camada.set(v, candidata);
      }
      const novoGrau = (grauEntrada.get(v) ?? 0) - 1;
      grauEntrada.set(v, novoGrau);
      if (novoGrau === 0) fila.push(v);
    }
  }

  for (const n of nos) {
    if (!camada.has(n)) camada.set(n, 0);
  }

  return camada;
}
