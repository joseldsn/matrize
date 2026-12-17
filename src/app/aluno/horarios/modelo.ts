import type { ChoqueOferta } from "@/components/ds/cartoes";
import type { OfertaAluno } from "@/modules/aluno/consultas";
import type { AbaHorarios, DadosHorarios } from "@/modules/aluno/horarios";
import type { ProgressoDisciplina } from "@/modules/aluno/matriz-derivacao";
import type { AcaoOferta } from "@/modules/aluno/ofertas";
import type { Turno } from "@/modules/aluno/quadro";
import type { Dia } from "@/modules/aluno/semana";

export type { AbaHorarios, DadosHorarios, OfertaAluno };

export type FiltroOfertas = "posso" | "todas";
export type VistaOfertas = "lista" | "quadro";

export interface FiltrosOfertas {
  busca: string;
  filtro: FiltroOfertas;
  vista: VistaOfertas;
  turno: Turno | null;
  semConflito: boolean;
}

export interface PropsTelaHorarios extends FiltrosOfertas {
  aba: AbaHorarios;
  dados: DadosHorarios;
  hoje: Dia | null;
  abrirConflitos: boolean;
}

export interface ItemOferta {
  o: OfertaAluno;
  progresso: ProgressoDisciplina | undefined;
  acao: AcaoOferta | null;
  conflito: ChoqueOferta[] | null;
}

function consulta(pares: Record<string, string | null | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(pares)) if (v) p.set(k, v);
  const q = p.toString();
  return q ? `?${q}` : "";
}

export const parametrosDosFiltros = (f: Partial<FiltrosOfertas>): Record<string, string | null> => ({
  busca: f.busca?.trim() || null,
  ver: f.filtro === "todas" ? "todas" : null,
  vista: f.vista === "quadro" ? "quadro" : null,
  turno: f.turno ?? null,
  semconflito: f.semConflito ? "1" : null,
});

export const hrefSemana = (
  curso: string | null | undefined,
  periodo: string | null | undefined,
  extra: Record<string, string | null | undefined> = {},
) => `/aluno/planejador${consulta({ curso, semana: periodo, ...extra })}`;

export const hrefOfertas = (
  curso: string | null | undefined,
  periodo: string | null | undefined,
  extra: Record<string, string | null | undefined> = {},
) => `/aluno/horarios${consulta({ curso, periodo, ...extra })}`;

export const comoTurma = (o: OfertaAluno) => ({
  id: o.id,
  disciplinaId: o.disciplina.id,
  codigo: o.disciplina.codigo,
  horarios: o.horarios,
});
