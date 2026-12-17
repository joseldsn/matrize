import type { CorDisciplina } from "@prisma/client";

export type CorDs = Lowercase<CorDisciplina>;

export interface ConfiguracaoCor {
  cor: CorDisciplina;
  rotulo: string;
  bg: string;
  bgLeve: string;
  texto: string;
  borda: string;
}

export const CORES_DISCIPLINA: ConfiguracaoCor[] = [
  { cor: "ROSE", rotulo: "Rosa", bg: "#e11d48", bgLeve: "#ffe4e6", texto: "#ffffff", borda: "#9f1239" },
  { cor: "PINK", rotulo: "Pink", bg: "#db2777", bgLeve: "#fce7f3", texto: "#ffffff", borda: "#9d174d" },
  { cor: "FUCHSIA", rotulo: "Fúcsia", bg: "#c026d3", bgLeve: "#fae8ff", texto: "#ffffff", borda: "#86198f" },
  { cor: "PURPLE", rotulo: "Roxo", bg: "#9333ea", bgLeve: "#f3e8ff", texto: "#ffffff", borda: "#6b21a8" },
  { cor: "VIOLET", rotulo: "Violeta", bg: "#7c3aed", bgLeve: "#ede9fe", texto: "#ffffff", borda: "#5b21b6" },
  { cor: "INDIGO", rotulo: "Índigo", bg: "#4f46e5", bgLeve: "#e0e7ff", texto: "#ffffff", borda: "#3730a3" },
  { cor: "BLUE", rotulo: "Azul", bg: "#2563eb", bgLeve: "#dbeafe", texto: "#ffffff", borda: "#1e40af" },
  { cor: "SKY", rotulo: "Azul céu", bg: "#0284c7", bgLeve: "#e0f2fe", texto: "#ffffff", borda: "#075985" },
  { cor: "CYAN", rotulo: "Ciano", bg: "#0891b2", bgLeve: "#cffafe", texto: "#ffffff", borda: "#155e75" },
  { cor: "TEAL", rotulo: "Petróleo", bg: "#0d9488", bgLeve: "#ccfbf1", texto: "#ffffff", borda: "#115e59" },
  { cor: "EMERALD", rotulo: "Esmeralda", bg: "#059669", bgLeve: "#d1fae5", texto: "#ffffff", borda: "#065f46" },
  { cor: "GREEN", rotulo: "Verde", bg: "#16a34a", bgLeve: "#dcfce7", texto: "#ffffff", borda: "#166534" },
  { cor: "LIME", rotulo: "Lima", bg: "#65a30d", bgLeve: "#ecfccb", texto: "#ffffff", borda: "#3f6212" },
  { cor: "YELLOW", rotulo: "Amarelo", bg: "#ca8a04", bgLeve: "#fef9c3", texto: "#ffffff", borda: "#854d0e" },
  { cor: "AMBER", rotulo: "Âmbar", bg: "#d97706", bgLeve: "#fef3c7", texto: "#ffffff", borda: "#92400e" },
  { cor: "ORANGE", rotulo: "Laranja", bg: "#ea580c", bgLeve: "#ffedd5", texto: "#ffffff", borda: "#9a3412" },
  { cor: "RED", rotulo: "Vermelho", bg: "#dc2626", bgLeve: "#fee2e2", texto: "#ffffff", borda: "#991b1b" },
  { cor: "SLATE", rotulo: "Ardósia", bg: "#475569", bgLeve: "#f1f5f9", texto: "#ffffff", borda: "#1e293b" },
];

const POR_COR = new Map<CorDisciplina, ConfiguracaoCor>(CORES_DISCIPLINA.map((c) => [c.cor, c] as const));

export function obterCor(cor: CorDisciplina | null | undefined): ConfiguracaoCor | null {
  if (!cor) return null;
  return POR_COR.get(cor) ?? null;
}

function fnv1a32(chave: string): number {
  const FNV_PRIME = 0x01000193;
  let hash = 0x811c9dc5;
  for (let i = 0; i < chave.length; i++) {
    hash ^= chave.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash;
}

function indiceReserva(codigo: string, nome?: string): number {
  return (fnv1a32(codigo + (nome ?? "")) % 12) + 1;
}

const RESERVA: CorDisciplina[] = [
  "TEAL", "VIOLET", "SKY", "EMERALD", "AMBER", "ROSE", "PINK", "ORANGE", "LIME", "FUCHSIA", "CYAN", "INDIGO",
];

export interface DisciplinaComCor {
  codigo: string;
  nome?: string | null;
  cor?: CorDisciplina | null;
}

export function corDsDaDisciplina(d: DisciplinaComCor): CorDs {
  const cor = d.cor ?? RESERVA[indiceReserva(d.codigo, d.nome ?? undefined) - 1]!;
  return cor.toLowerCase() as CorDs;
}

export function nomeDaCor(cor: CorDisciplina | null | undefined): string {
  return obterCor(cor)?.rotulo ?? "Automática";
}

export function sugerirCorPorIndice(indice: number): CorDisciplina {
  return CORES_DISCIPLINA[indice % CORES_DISCIPLINA.length]!.cor;
}
