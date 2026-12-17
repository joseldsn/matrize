import type { ProgressoDisciplina } from "@/lib/historico-derivacao";

export interface IngressoAluno {
  ano: number | null;
  semestre: number | null;
}

export interface SemestreOferta {
  ano: number;
  semestre: number;
}

export interface DisciplinaParaPendentes {
  id: string;
  codigo: string;
  periodo: number;
  optativa: boolean;
  progresso: ProgressoDisciplina;
}

export type EstadoPendentes = "sem-ingresso" | "sem-historico" | "ok";

export interface ResultadoPendentes {
  estado: EstadoPendentes;
  periodoAtual: number | null;
  pendentes: string[];
}

export function periodoDoAluno(ingresso: IngressoAluno, oferta: SemestreOferta): number | null {
  if (ingresso.ano === null || ingresso.semestre === null) return null;
  return 2 * (oferta.ano - ingresso.ano) + (oferta.semestre - ingresso.semestre) + 1;
}

export function pendentesDoAluno(entrada: {
  ingresso: IngressoAluno;
  oferta: SemestreOferta;
  temHistorico: boolean;
  disciplinas: readonly DisciplinaParaPendentes[];
}): ResultadoPendentes {
  const periodoAtual = periodoDoAluno(entrada.ingresso, entrada.oferta);
  if (periodoAtual === null) return { estado: "sem-ingresso", periodoAtual: null, pendentes: [] };
  if (!entrada.temHistorico) return { estado: "sem-historico", periodoAtual, pendentes: [] };
  const pendentes = entrada.disciplinas
    .filter((d) => !d.optativa && d.periodo < periodoAtual && d.progresso !== "APROVADA" && d.progresso !== "CURSANDO")
    .sort((a, b) => a.periodo - b.periodo || a.codigo.localeCompare(b.codigo))
    .map((d) => d.id);
  return { estado: "ok", periodoAtual, pendentes };
}
