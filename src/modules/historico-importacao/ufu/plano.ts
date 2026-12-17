import type { StatusHistorico } from "@prisma/client";

import type { DisciplinaConsolidada, StatusConsolidado } from "./consolidar";

export interface ValoresHistorico {
  status: StatusHistorico;
  nota: number | null;
  frequencia: number | null;
  periodoCursado: string | null;
  situacaoDocumento: string | null;
}

export interface RegistroAtual extends ValoresHistorico {
  disciplinaId: string;
  atualizadoEm: string;
}

export interface DisciplinaDaMatriz {
  id: string;
  codigo: string;
  nome: string;
}

export interface DisciplinaEquivalente extends DisciplinaDaMatriz {
  valePara: Array<{ codigo: string; nome: string }>;
}

export type AcaoDoItem = "nova" | "atualiza" | "igual" | "conflito";

export interface ItemDoPlano {
  codigo: string;
  nome: string;
  disciplinaId: string;
  acao: AcaoDoItem;
  novo: ValoresHistorico;
  atual: ValoresHistorico | null;
  mudancas: (keyof ValoresHistorico)[];
  marcado: boolean;
  situacaoLida: string;
  reprovacoes: number;
  valePara: DisciplinaEquivalente["valePara"] | null;
}

export interface ForaDaMatriz {
  codigo: string;
  nome: string;
  status: StatusConsolidado;
  periodo: string;
  podeValerPor?: string[];
}

export interface PlanoDeMescla {
  itens: ItemDoPlano[];
  foraDaMatriz: ForaDaMatriz[];
  mantidos: number;
}

export function normalizarPeriodo(p: string | null): string | null {
  const m = p?.trim().match(/^(\d{4})\s*[/.-]\s*0?(\d)$/);
  return m ? `${m[1]}/${m[2]}` : p?.trim() || null;
}

const mesmaNota = (a: number | null, b: number | null) =>
  a === null || b === null ? a === b : Math.round(a * 100) === Math.round(b * 100);

function mudancasEntre(atual: ValoresHistorico, novo: ValoresHistorico): (keyof ValoresHistorico)[] {
  const m: (keyof ValoresHistorico)[] = [];
  if (atual.status !== novo.status) m.push("status");
  if (!mesmaNota(atual.nota, novo.nota)) m.push("nota");
  if (atual.frequencia !== novo.frequencia) m.push("frequencia");
  if (normalizarPeriodo(atual.periodoCursado) !== normalizarPeriodo(novo.periodoCursado)) m.push("periodoCursado");
  return m;
}

const inicioDoDia = (data: string) => Date.parse(`${data}T00:00:00-03:00`);

export const ROTULO_STATUS_HISTORICO: Record<StatusHistorico, string> = {
  APROVADA: "Aprovada",
  REPROVADA: "Reprovada",
  CURSANDO: "Cursando",
  PENDENTE: "Pendente",
};

export function textoForaDaMatriz(f: Pick<ForaDaMatriz, "status" | "podeValerPor">): string {
  if (f.status !== "APROVADA") return "Fora da sua matriz";
  const podeValer = f.podeValerPor?.length
    ? `. Pode valer por ${f.podeValerPor.join(" ou ")} quando a equivalência for lançada no seu histórico`
    : "";
  return `Fora da sua matriz: ainda não aproveitada${podeValer}`;
}

export function comOQuePodeValer(
  plano: Pick<PlanoDeMescla, "itens" | "foraDaMatriz">,
  linhas: readonly { origens: readonly string[]; exigidas: readonly string[] }[],
): ForaDaMatriz[] {
  const cumpridas = new Set(plano.itens.filter((i) => i.novo.status === "APROVADA").map((i) => i.codigo.toUpperCase()));
  const aprovadas = new Set([
    ...cumpridas,
    ...plano.foraDaMatriz.filter((f) => f.status === "APROVADA").map((f) => f.codigo.toUpperCase()),
  ]);
  return plano.foraDaMatriz.map((f) => {
    if (f.status !== "APROVADA") return f;
    const codigo = f.codigo.toUpperCase();
    const origens = linhas
      .filter((l) => l.exigidas.some((c) => c.toUpperCase() === codigo) && l.exigidas.every((c) => aprovadas.has(c.toUpperCase())))
      .flatMap((l) => l.origens)
      .filter((o) => !cumpridas.has(o.toUpperCase()));
    return origens.length ? { ...f, podeValerPor: [...new Set(origens)].sort() } : f;
  });
}

export function planejarMescla(
  consolidadas: readonly DisciplinaConsolidada[],
  disciplinas: readonly DisciplinaDaMatriz[],
  atuais: readonly RegistroAtual[],
  emitidoEm: string | null,
  equivalentes: readonly DisciplinaEquivalente[] = [],
): PlanoDeMescla {
  const porCodigo = new Map(disciplinas.map((d) => [d.codigo.toUpperCase(), d]));
  const equivalentePorCodigo = new Map<string, DisciplinaEquivalente>();
  for (const d of equivalentes) {
    const chave = d.codigo.toUpperCase();
    if (!porCodigo.has(chave) && !equivalentePorCodigo.has(chave)) equivalentePorCodigo.set(chave, d);
  }
  const atualPorDisciplina = new Map(atuais.map((r) => [r.disciplinaId, r]));
  const itens: ItemDoPlano[] = [];
  const foraDaMatriz: ForaDaMatriz[] = [];
  const citadas = new Set<string>();

  for (const c of consolidadas) {
    const equivalente = equivalentePorCodigo.get(c.codigo.toUpperCase());
    const disciplina = porCodigo.get(c.codigo.toUpperCase()) ?? equivalente;
    if (!disciplina) {
      foraDaMatriz.push({ codigo: c.codigo, nome: c.nome, status: c.status, periodo: c.periodo });
      continue;
    }
    if (citadas.has(disciplina.id)) continue;
    citadas.add(disciplina.id);
    const registro = atualPorDisciplina.get(disciplina.id);
    const atual: ValoresHistorico | null = registro
      ? {
          status: registro.status,
          nota: registro.nota,
          frequencia: registro.frequencia,
          periodoCursado: registro.periodoCursado,
          situacaoDocumento: registro.situacaoDocumento,
        }
      : null;
    const mesmaSituacao = atual?.status === c.status;
    const novo: ValoresHistorico = {
      status: c.status,
      nota: c.nota ?? (mesmaSituacao ? atual!.nota : null),
      frequencia: c.frequencia ?? (mesmaSituacao ? atual!.frequencia : null),
      periodoCursado: c.periodo,
      situacaoDocumento: c.situacaoLida,
    };
    const mudancas = atual ? mudancasEntre(atual, novo) : [];
    let acao: AcaoDoItem;
    if (!atual) acao = "nova";
    else if (!mudancas.length) acao = "igual";
    else if (!emitidoEm || Date.parse(registro!.atualizadoEm) >= inicioDoDia(emitidoEm)) acao = "conflito";
    else acao = "atualiza";
    itens.push({
      codigo: disciplina.codigo,
      nome: disciplina.nome,
      disciplinaId: disciplina.id,
      acao,
      novo,
      atual,
      mudancas,
      marcado: acao === "nova" || acao === "atualiza",
      situacaoLida: c.situacaoLida,
      reprovacoes: c.reprovacoes,
      valePara: equivalente?.valePara ?? null,
    });
  }

  return {
    itens,
    foraDaMatriz,
    mantidos: atuais.filter((r) => r.status !== "PENDENTE" && !citadas.has(r.disciplinaId)).length,
  };
}

export interface ResumoDoPlano {
  novas: number;
  atualiza: number;
  iguais: number;
  conflitos: number;
  fora: number;
  mantidos: number;
}

export function resumirPlano(plano: PlanoDeMescla): ResumoDoPlano {
  const conta = (acao: AcaoDoItem) => plano.itens.filter((i) => i.acao === acao).length;
  return {
    novas: conta("nova"),
    atualiza: conta("atualiza"),
    iguais: conta("igual"),
    conflitos: conta("conflito"),
    fora: plano.foraDaMatriz.length,
    mantidos: plano.mantidos,
  };
}
