import { calcularCamadasBfs } from "@/lib/grafo-camadas-bfs";

import type { RelacaoMatriz } from "@/modules/matrizes/visao";

import type { DisciplinaComProgresso } from "./matriz-derivacao";

export {
  ALTURA_NO,
  LARGURA_NO,
  cadeiasCriticas,
  posicionarGrafo,
  relacoesEntreObrigatorias,
  type Cadeia,
  type LayoutGrafo,
  type NoPosicionado,
} from "@/modules/matrizes/relacoes";

export interface OrdemPossivel {
  semestres: string[][];
  cursandoSupostas: number;
}

export function ordemPossivelDeCursar(disciplinas: readonly DisciplinaComProgresso[], relacoes: readonly RelacaoMatriz[]): OrdemPossivel {
  const restantes = disciplinas.filter((d) => !d.optativa && d.progresso !== "APROVADA" && d.progresso !== "CURSANDO");
  const ids = new Set(restantes.map((d) => d.id));
  const arestas = relacoes
    .filter((r) => r.tipo === "OBRIGATORIO" && ids.has(r.origemId) && ids.has(r.destinoId))
    .map((r) => ({ origem: r.origemId, destino: r.destinoId }));
  const camadas = calcularCamadasBfs([...ids], arestas);
  const semestres: string[][] = [];
  for (const d of restantes) {
    const c = camadas.get(d.id) ?? 0;
    (semestres[c] ??= []).push(d.id);
  }
  return {
    semestres: semestres.filter((s) => s && s.length > 0),
    cursandoSupostas: disciplinas.filter((d) => !d.optativa && d.progresso === "CURSANDO").length,
  };
}
