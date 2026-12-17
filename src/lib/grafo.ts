export type TipoAresta = "OBRIGATORIO" | "RECOMENDADO" | "CO_REQUISITO";

export interface Aresta {
  origem: string;
  destino: string;
  tipo: TipoAresta;
}

export type MotivoInvalido = "auto" | "duplicada" | "ciclo";

export interface ResultadoValidacao {
  ok: boolean;
  motivo?: MotivoInvalido;
}

export function validarNovaAresta(arestas: Aresta[], nova: Aresta): ResultadoValidacao {
  if (nova.origem === nova.destino) {
    return { ok: false, motivo: "auto" };
  }
  if (arestas.some((a) => a.origem === nova.origem && a.destino === nova.destino)) {
    return { ok: false, motivo: "duplicada" };
  }
  if (detectarCiclo([...arestas, nova])) {
    return { ok: false, motivo: "ciclo" };
  }
  return { ok: true };
}

export function detectarCiclo(arestas: Aresta[]): string[] | null {
  const adjacencia = construirAdjacencia(arestas);
  const cor = new Map<string, "branco" | "cinza" | "preto">();
  const parente = new Map<string, string | null>();

  const nos = Array.from(adjacencia.keys());
  for (const n of nos) cor.set(n, "branco");

  let cicloEncontrado: string[] | null = null;

  function dfs(u: string): void {
    if (cicloEncontrado) return;
    cor.set(u, "cinza");
    const vizinhos = adjacencia.get(u) ?? [];
    for (const v of vizinhos) {
      const corV = cor.get(v) ?? "branco";
      if (corV === "cinza") {
        const seq = [u];
        let atual = parente.get(u);
        while (atual && atual !== v) {
          seq.push(atual);
          atual = parente.get(atual);
        }
        if (atual === v) seq.push(v);
        cicloEncontrado = seq.reverse();
        return;
      }
      if (corV === "branco") {
        parente.set(v, u);
        dfs(v);
        if (cicloEncontrado) return;
      }
    }
    cor.set(u, "preto");
  }

  for (const n of nos) {
    if (cor.get(n) === "branco") {
      parente.set(n, null);
      dfs(n);
      if (cicloEncontrado) return cicloEncontrado;
    }
  }
  return null;
}

export function ordenacaoTopologica(nosCompletos: string[], arestas: Aresta[]): string[] {
  const adj = construirAdjacencia(arestas, nosCompletos);
  const grauEntrada = new Map<string, number>();
  for (const n of nosCompletos) grauEntrada.set(n, 0);
  for (const a of arestas) {
    grauEntrada.set(a.destino, (grauEntrada.get(a.destino) ?? 0) + 1);
  }

  const fila: string[] = [];
  for (const [n, g] of grauEntrada) if (g === 0) fila.push(n);
  fila.sort();

  const resultado: string[] = [];
  while (fila.length > 0) {
    const u = fila.shift()!;
    resultado.push(u);
    for (const v of adj.get(u) ?? []) {
      const g = (grauEntrada.get(v) ?? 0) - 1;
      grauEntrada.set(v, g);
      if (g === 0) fila.push(v);
    }
    fila.sort();
  }

  if (resultado.length !== nosCompletos.length) return [];
  return resultado;
}

export function disciplinasLiberadas(
  nos: string[],
  arestas: Aresta[],
  aprovadas: ReadonlySet<string>,
  cursandoAtual: ReadonlySet<string> = new Set(),
): Set<string> {
  const liberadas = new Set<string>();

  for (const no of nos) {
    if (aprovadas.has(no)) continue;
    if (cursandoAtual.has(no)) continue;
    const entradas = arestas.filter((a) => a.destino === no);
    const ok = entradas.every((a) => {
      if (a.tipo === "OBRIGATORIO") return aprovadas.has(a.origem);
      if (a.tipo === "CO_REQUISITO") {
        return aprovadas.has(a.origem) || cursandoAtual.has(a.origem);
      }
      return true;
    });
    if (ok) liberadas.add(no);
  }

  return liberadas;
}

export function disciplinasBloqueadas(
  nos: string[],
  arestas: Aresta[],
  aprovadas: ReadonlySet<string>,
  cursandoAtual: ReadonlySet<string> = new Set(),
): Map<string, string[]> {
  const bloqueadas = new Map<string, string[]>();

  for (const no of nos) {
    if (aprovadas.has(no)) continue;
    const entradas = arestas.filter((a) => a.destino === no);
    const faltando: string[] = [];
    for (const a of entradas) {
      if (a.tipo === "OBRIGATORIO" && !aprovadas.has(a.origem)) {
        faltando.push(a.origem);
      } else if (
        a.tipo === "CO_REQUISITO" &&
        !aprovadas.has(a.origem) &&
        !cursandoAtual.has(a.origem)
      ) {
        faltando.push(a.origem);
      }
    }
    if (faltando.length > 0) bloqueadas.set(no, faltando);
  }

  return bloqueadas;
}

function construirAdjacencia(
  arestas: Aresta[],
  nosCompletos?: string[],
): Map<string, string[]> {
  const adj = new Map<string, string[]>();
  if (nosCompletos) for (const n of nosCompletos) adj.set(n, []);
  for (const a of arestas) {
    if (!adj.has(a.origem)) adj.set(a.origem, []);
    if (!adj.has(a.destino)) adj.set(a.destino, []);
    adj.get(a.origem)!.push(a.destino);
  }
  return adj;
}
