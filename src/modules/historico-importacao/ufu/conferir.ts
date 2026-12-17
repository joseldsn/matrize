import { listaPorExtenso } from "@/lib/contagem";

import type { HistoricoValidavel, HistoricoVisual } from "./tipos";

export interface Conferencia {
  bloqueios: string[];
  avisos: string[];
}

export const DIAS_ENTRE_EMISSOES = 30;

export const dataPt = (iso: string) => iso.split("-").reverse().join("/");
const indice = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const dias = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / 86_400_000);

export function conferirHistoricos(validavel: HistoricoValidavel, visual: HistoricoVisual | null, hoje: string): Conferencia {
  const bloqueios: string[] = [];
  const avisos: string[] = [];
  if (!visual) return { bloqueios, avisos: avisoDeValidade(validavel, hoje) };

  if (validavel.matricula && visual.matricula && validavel.matricula !== visual.matricula) {
    bloqueios.push("Os dois históricos são de matrículas diferentes. Envie os dois do mesmo aluno.");
  } else if (!validavel.matricula || !visual.matricula) {
    avisos.push("Não achamos a matrícula nos dois históricos. Confira se os dois são seus.");
  }

  if (validavel.curso && visual.curso && validavel.curso.codigo !== visual.curso.codigo) {
    avisos.push(
      `Os históricos são de cursos diferentes (${validavel.curso.codigo} e ${visual.curso.codigo}). Vale o curso do Validável.`,
    );
  }
  if (validavel.curriculo && visual.curriculo && validavel.curriculo !== visual.curriculo) {
    avisos.push(
      `Os históricos são de currículos diferentes (${validavel.curriculo} e ${visual.curriculo}). Vale o currículo do Validável.`,
    );
  }

  if (validavel.emitidoEm && visual.emitidoEm) {
    const distancia = Math.abs(dias(validavel.emitidoEm, visual.emitidoEm));
    if (distancia > DIAS_ENTRE_EMISSOES) {
      avisos.push(
        `Os históricos foram emitidos com ${distancia} dias de diferença. Se algo mudou entre as datas, emita os dois de novo.`,
      );
    }
  }
  avisos.push(...avisoDeValidade(validavel, hoje));

  const doValidavel = new Map<string, Set<string>>();
  for (const t of validavel.tentativas) {
    if (!doValidavel.has(t.periodo)) doValidavel.set(t.periodo, new Set());
    doValidavel.get(t.periodo)!.add(t.codigo);
  }
  const naoBatem = visual.semestres
    .filter((s) => s.codigos.some((c) => !doValidavel.get(s.periodo)?.has(c)))
    .map((s) => s.periodo);
  if (naoBatem.length) {
    avisos.push(
      `O Histórico Visual tem disciplinas que o Validável não traz em ${listaPorExtenso(naoBatem)}. Emita os dois no mesmo dia.`,
    );
  }

  if (validavel.cra !== null && visual.cra !== null && Math.abs(validavel.cra - visual.cra) > 0.0005) {
    avisos.push(`O CRA dos históricos é diferente (${indice(validavel.cra)} e ${indice(visual.cra)}). Vale o do Validável.`);
  }

  return { bloqueios, avisos };
}

function avisoDeValidade(validavel: HistoricoValidavel, hoje: string): string[] {
  if (!validavel.validoAte || validavel.validoAte >= hoje || !validavel.emitidoEm) return [];
  return [
    `O Histórico Validável venceu em ${dataPt(validavel.validoAte)}. Se você cursou algo depois de ${dataPt(validavel.emitidoEm)}, emita um novo.`,
  ];
}
