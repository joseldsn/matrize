import { ordemDoPeriodo } from "./leitura";
import type { Tentativa } from "./tipos";

export type StatusConsolidado = "APROVADA" | "REPROVADA" | "CURSANDO";

export interface DisciplinaConsolidada {
  codigo: string;
  nome: string;
  status: StatusConsolidado;
  nota: number | null;
  frequencia: number | null;
  periodo: string;
  situacaoLida: string;
  tentativas: number;
  reprovacoes: number;
}

export function notaDoApp(nota: number | null): number | null {
  if (nota === null || nota < 0 || nota > 100) return null;
  return Math.round(nota * 100) / 100;
}

export function frequenciaDaTentativa(t: Pick<Tentativa, "faltas" | "aulas" | "situacaoLida">): number | null {
  if (t.faltas === null || !t.aulas || t.faltas > t.aulas) return null;
  if (/^equival/i.test(t.situacaoLida)) return null;
  return Math.round(((t.aulas - t.faltas) / t.aulas) * 100);
}

export function consolidarTentativas(tentativas: readonly Tentativa[]): DisciplinaConsolidada[] {
  const porCodigo = new Map<string, Tentativa[]>();
  const ordenadas = tentativas
    .map((t, i) => ({ t, i }))
    .sort((a, b) => ordemDoPeriodo(a.t.periodo) - ordemDoPeriodo(b.t.periodo) || a.i - b.i)
    .map(({ t }) => t);
  for (const t of ordenadas) porCodigo.set(t.codigo, [...(porCodigo.get(t.codigo) ?? []), t]);

  const consolidadas: DisciplinaConsolidada[] = [];
  for (const [codigo, lista] of porCodigo) {
    const ultima = (situacao: StatusConsolidado) => lista.filter((t) => t.situacao === situacao).pop();
    const valeu = ultima("APROVADA") ?? ultima("CURSANDO") ?? ultima("REPROVADA");
    if (!valeu) continue;
    const status = valeu.situacao as StatusConsolidado;
    const contam = lista.filter((t) => t.situacao !== "OUTRA");
    consolidadas.push({
      codigo,
      nome: valeu.nome,
      status,
      nota: status === "CURSANDO" ? null : notaDoApp(valeu.nota),
      frequencia: status === "CURSANDO" ? null : frequenciaDaTentativa(valeu),
      periodo: valeu.periodo,
      situacaoLida: valeu.situacaoLida,
      tentativas: contam.length,
      reprovacoes: contam.filter((t) => t.situacao === "REPROVADA").length,
    });
  }
  return consolidadas.sort((a, b) => a.codigo.localeCompare(b.codigo));
}
