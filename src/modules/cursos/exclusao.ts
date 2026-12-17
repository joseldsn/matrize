import { listaPorExtenso, plural } from "@/lib/contagem";

export interface LigacoesCurso {
  historicos: number;
  planejamentos: number;
  naFila: number;
  matrizes: number;
  disciplinas: number;
  periodos: number;
  ofertas: number;
  equivalencias: number;
  coordenacoes: number;
  alunosNoPerfil: number;
}

export type AvaliacaoExclusao =
  | { permitido: false; recusa: string }
  | { permitido: true; consequencias: string[] };

export function avaliarExclusaoCurso(l: LigacoesCurso): AvaliacaoExclusao {
  if (l.historicos > 0 || l.planejamentos > 0 || l.naFila > 0) {
    const dados = [
      l.historicos > 0 ? plural(l.historicos, "registro de histórico", "registros de histórico") : null,
      l.planejamentos > 0 ? plural(l.planejamentos, "planejamento", "planejamentos") : null,
      l.naFila > 0 ? plural(l.naFila, "entrada na fila de espera", "entradas na fila de espera") : null,
    ].filter((x): x is string => Boolean(x));
    return {
      permitido: false,
      recusa: `Há dados de alunos ligados a este curso: ${listaPorExtenso(dados)}. Desative o curso para preservar esses dados.`,
    };
  }
  const junto = [
    l.matrizes > 0 ? plural(l.matrizes, "matriz", "matrizes") : null,
    l.disciplinas > 0 ? plural(l.disciplinas, "disciplina", "disciplinas") : null,
    l.periodos > 0 ? plural(l.periodos, "oferta", "ofertas") : null,
    l.ofertas > 0 ? plural(l.ofertas, "turma", "turmas") : null,
    l.equivalencias > 0 ? plural(l.equivalencias, "equivalência", "equivalências") : null,
    l.coordenacoes > 0 ? plural(l.coordenacoes, "vínculo de coordenação", "vínculos de coordenação") : null,
  ].filter((x): x is string => Boolean(x));
  const consequencias = [junto.length ? `o curso é apagado com ${listaPorExtenso(junto)}` : "o curso é apagado; não há nada ligado a ele"];
  if (l.alunosNoPerfil > 0) {
    consequencias.push(
      l.alunosNoPerfil === 1 ? "1 aluno tem o curso no perfil e fica sem curso" : `${l.alunosNoPerfil} alunos têm o curso no perfil e ficam sem curso`,
    );
  }
  return { permitido: true, consequencias };
}
