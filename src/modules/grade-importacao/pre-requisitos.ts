import { detectarCiclo, type Aresta } from "@/lib/grafo";

export interface ParOrigemDestino {
  origem: string;
  destino: string;
}

export function arestasDoCurriculo(disciplinas: ReadonlyArray<{ codigo: string; preRequisitos: readonly string[] }>): ParOrigemDestino[] {
  return disciplinas.flatMap((d) => d.preRequisitos.map((origem) => ({ origem, destino: d.codigo })));
}

export function arestasDaImportacao(
  doRelatorio: readonly ParOrigemDestino[],
  idPorCodigo: ReadonlyMap<string, string>,
  novas: ReadonlySet<string>,
  existentes: readonly ParOrigemDestino[],
): { criar: ParOrigemDestino[]; emCiclo: number } {
  const aceitas: Aresta[] = existentes.map((a) => ({ ...a, tipo: "OBRIGATORIO" }));
  const vistas = new Set(existentes.map((a) => `${a.origem}>${a.destino}`));
  const criar: ParOrigemDestino[] = [];
  let emCiclo = 0;
  for (const a of doRelatorio) {
    const origem = a.origem.toUpperCase();
    const destino = a.destino.toUpperCase();
    if (!novas.has(origem) && !novas.has(destino)) continue;
    const o = idPorCodigo.get(origem);
    const d = idPorCodigo.get(destino);
    if (!o || !d || o === d || vistas.has(`${o}>${d}`)) continue;
    const nova: Aresta = { origem: o, destino: d, tipo: "OBRIGATORIO" };
    if (detectarCiclo([...aceitas, nova])) {
      emCiclo++;
      continue;
    }
    aceitas.push(nova);
    vistas.add(`${o}>${d}`);
    criar.push({ origem: o, destino: d });
  }
  return { criar, emCiclo };
}
