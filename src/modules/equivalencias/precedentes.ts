import type { StatusEquivalencia } from "@prisma/client";

import { plural } from "@/lib/contagem";

export type ContagemStatus = Record<StatusEquivalencia, number>;

export interface AnaliseCitada {
  status: StatusEquivalencia;
  ativa: boolean;
  cursoId: string;
}

export interface PrecedentesDaDisciplina {
  seuCurso: ContagemStatus | null;
  outrosCursos: ContagemStatus | null;
  podeRegistrar: boolean;
}

const vazia = (): ContagemStatus => ({ APROVADA: 0, EM_ANALISE: 0, REJEITADA: 0 });

export function precedentesDaDisciplina(analises: readonly AnaliseCitada[], cursosDaCoordenacao: readonly string[]): PrecedentesDaDisciplina {
  const meus = new Set(cursosDaCoordenacao);
  let seuCurso: ContagemStatus | null = null;
  let outrosCursos: ContagemStatus | null = null;
  for (const a of analises) {
    if (!a.ativa) continue;
    if (meus.has(a.cursoId)) {
      seuCurso ??= vazia();
      seuCurso[a.status] += 1;
    } else {
      outrosCursos ??= vazia();
      outrosCursos[a.status] += 1;
    }
  }
  return { seuCurso, outrosCursos, podeRegistrar: seuCurso === null };
}

export function textoDaContagem(c: ContagemStatus): string {
  return [plural(c.APROVADA, "aprovada", "aprovadas"), `${c.EM_ANALISE.toLocaleString("pt-BR")} em análise`, plural(c.REJEITADA, "rejeitada", "rejeitadas")].join(", ");
}

export function linhasDosPrecedentes(p: PrecedentesDaDisciplina, cursosDaCoordenacao: number): string[] {
  if (!p.seuCurso && !p.outrosCursos) return ["Nenhuma análise"];
  const seu = cursosDaCoordenacao > 1 ? "Seus cursos" : "Seu curso";
  return [p.seuCurso ? `${seu}: ${textoDaContagem(p.seuCurso)}` : null, p.outrosCursos ? `Outros cursos: ${textoDaContagem(p.outrosCursos)}` : null].filter(
    (l): l is string => Boolean(l),
  );
}
