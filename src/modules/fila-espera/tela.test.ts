import { describe, expect, it } from "vitest";

import type { AlunoDaFila, TurmaDaFila } from "./regras";
import { estadoDaFila } from "./tela";

const RELATORIO = new Date("2026-12-01T13:00:00Z");
const CURSO = "curso-si";
const OUTRO_CURSO = "curso-cc";
const SO_DO_CURSO = "Somente alunos do curso podem matr.";

const aluno = (o: Partial<AlunoDaFila> = {}): AlunoDaFila => ({ role: "ALUNO", ativo: true, cursoAtualId: CURSO, universidadeId: "univ-a", ...o });

function turma(
  o: Partial<Omit<TurmaDaFila, "periodoLetivo">> & { periodoLetivo?: Partial<TurmaDaFila["periodoLetivo"]> } = {},
): TurmaDaFila {
  const { periodoLetivo, ...resto } = o;
  return {
    ativa: true,
    vagas: 40,
    vagasOcupadas: 40,
    escopoMatricula: null,
    ...resto,
    periodoLetivo: { status: "PUBLICADO", vagasAtualizadasEm: RELATORIO, cursoId: CURSO, curso: { universidadeId: "univ-a" }, ...periodoLetivo },
  };
}

describe("estado da fila de uma turma na tela", () => {
  it("na fila: a posição, mesmo se a turma voltou a ter vaga", () => {
    expect(estadoDaFila(aluno(), turma({ vagasOcupadas: 30 }), "Sistemas de Informação", { posicao: 2, total: 3 })).toEqual({
      estado: "na-fila",
      posicao: 2,
      total: 3,
    });
  });
  it("cheia e permitida: o aviso de privacidade com o curso dono", () => {
    expect(estadoDaFila(aluno(), turma(), "Sistemas de Informação", null)).toEqual({
      estado: "pode-entrar",
      aviso: "A coordenação de Sistemas de Informação verá o seu nome e o seu email.",
    });
  });
  it("cheia e só do outro curso: o motivo com o nome do curso", () => {
    const t = turma({ escopoMatricula: SO_DO_CURSO, periodoLetivo: { cursoId: OUTRO_CURSO } });
    expect(estadoDaFila(aluno(), t, "Ciência da Computação", null)).toEqual({
      estado: "recusada",
      motivo: "Esta turma aceita só alunos de Ciência da Computação.",
    });
  });
  it("cheia e de outra universidade: o motivo", () => {
    const t = turma({ periodoLetivo: { curso: { universidadeId: "univ-b" } } });
    expect(estadoDaFila(aluno(), t, "Ciência da Computação", null)).toEqual({
      estado: "recusada",
      motivo: "Esta turma é de outra universidade.",
    });
  });
  it("com vaga e fora da fila: nada", () => {
    expect(estadoDaFila(aluno(), turma({ vagasOcupadas: 39 }), "Sistemas de Informação", null)).toBeNull();
  });
  it("vagas sem data: nada, porque a turma não aparece cheia", () => {
    expect(estadoDaFila(aluno(), turma({ periodoLetivo: { vagasAtualizadasEm: null } }), "Sistemas de Informação", null)).toBeNull();
  });
});
