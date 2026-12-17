import { comPontos, listaPorExtenso, plural } from "@/lib/contagem";

export function localDaInstituicao(cidade: string | null, estado: string | null): string | null {
  const partes = [cidade?.trim(), estado?.trim()].filter(Boolean);
  return partes.length ? partes.join(", ") : null;
}

export function nomeCurtoDaInstituicao(i: { sigla: string | null; nome: string }): string {
  return i.sigla?.trim() || i.nome;
}

export function resumoDaInstituicao(cursos: number, disciplinas: number): string {
  return comPontos([plural(cursos, "curso", "cursos"), plural(disciplinas, "disciplina", "disciplinas")]);
}

export function resumoDoCurso(grau: string | null, disciplinas: number): string {
  return comPontos([grau?.trim(), plural(disciplinas, "disciplina", "disciplinas")]);
}

export function metaDaDisciplinaExterna(d: { periodo: number | null; ano: number | null; temEmenta: boolean }): string {
  return comPontos([d.periodo ? `${d.periodo}º período` : null, d.ano ? `ano ${d.ano}` : null, d.temEmenta ? null : "sem ementa"]);
}

export function motivoSemNovoCurso(instituicaoAtiva: boolean): string | null {
  return instituicaoAtiva ? null : "Reative a instituição para adicionar cursos.";
}

export function motivoSemNovaDisciplina(instituicaoAtiva: boolean, cursoAtivo: boolean): string | null {
  if (!instituicaoAtiva) return "Reative a instituição para adicionar disciplinas.";
  if (!cursoAtivo) return "Reative o curso para adicionar disciplinas.";
  return null;
}

export interface LigacoesInstituicao {
  analises: number;
  cursos: number;
  disciplinas: number;
  ativa: boolean;
}

export type AvaliacaoExclusaoInstituicao =
  | { permitido: false; recusa: string; podeInativar: boolean }
  | { permitido: true; consequencias: string[] };

export function avaliarExclusaoInstituicao(l: LigacoesInstituicao): AvaliacaoExclusaoInstituicao {
  if (l.analises > 0) {
    const citam = l.analises === 1 ? "1 análise de equivalência cita" : `${l.analises.toLocaleString("pt-BR")} análises de equivalência citam`;
    return {
      permitido: false,
      recusa: l.ativa
        ? `${citam} disciplinas desta instituição. Inative a instituição para preservar o histórico.`
        : `${citam} disciplinas desta instituição. Ela já está inativa e fica fora das análises novas.`,
      podeInativar: l.ativa,
    };
  }
  const junto = [
    l.cursos > 0 ? plural(l.cursos, "curso", "cursos") : null,
    l.disciplinas > 0 ? plural(l.disciplinas, "disciplina", "disciplinas") : null,
  ].filter((x): x is string => Boolean(x));
  return {
    permitido: true,
    consequencias: [
      junto.length ? `a instituição é apagada com ${listaPorExtenso(junto)}` : "a instituição é apagada; não há curso nem disciplina cadastrados nela",
    ],
  };
}

export type ObjetoDoCatalogo = "instituicao" | "curso" | "disciplina";

export interface TextosAtivacaoCatalogo {
  titulo: string;
  consequencias: string[];
  confirmar: string;
}

export function citacoesDaDisciplina(analises: number): string {
  return analises === 0
    ? "Nenhuma análise cita esta disciplina."
    : `${plural(analises, "análise cita", "análises citam")} esta disciplina, somando todos os cursos.`;
}

export function textosDaAtivacao(objeto: ObjetoDoCatalogo, nome: string, ativar: boolean): TextosAtivacaoCatalogo {
  if (objeto === "instituicao") {
    return ativar
      ? {
          titulo: `Reativar a instituição ${nome}?`,
          consequencias: ["a instituição volta aos seletores de análises novas", "volta a receber curso e disciplina"],
          confirmar: "Reativar instituição",
        }
      : {
          titulo: `Inativar a instituição ${nome}?`,
          consequencias: [
            "a instituição sai dos seletores de análises novas",
            "não recebe curso nem disciplina enquanto estiver inativa",
            "as análises que já citam a instituição continuam como estão",
          ],
          confirmar: "Inativar instituição",
        };
  }
  if (objeto === "curso") {
    return ativar
      ? {
          titulo: `Reativar o curso ${nome}?`,
          consequencias: ["o curso volta aos seletores de análises novas", "volta a receber disciplina"],
          confirmar: "Reativar curso",
        }
      : {
          titulo: `Inativar o curso ${nome}?`,
          consequencias: [
            "o curso sai dos seletores de análises novas",
            "não recebe disciplina enquanto estiver inativo",
            "as análises que já citam disciplinas dele continuam como estão",
          ],
          confirmar: "Inativar curso",
        };
  }
  return ativar
    ? {
        titulo: `Reativar a disciplina ${nome}?`,
        consequencias: ["a disciplina volta aos seletores de análises novas"],
        confirmar: "Reativar disciplina",
      }
    : {
        titulo: `Inativar a disciplina ${nome}?`,
        consequencias: ["a disciplina sai dos seletores de análises novas", "as análises que já a citam continuam como estão"],
        confirmar: "Inativar disciplina",
      };
}

export function opcoesDePeriodo(atual?: number | null): Array<{ valor: string; rotulo: string }> {
  const ultimo = Math.max(12, atual ?? 0);
  return Array.from({ length: ultimo }, (_, i) => ({ valor: String(i + 1), rotulo: `${i + 1}º período` }));
}
