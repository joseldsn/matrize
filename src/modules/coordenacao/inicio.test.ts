import { describe, expect, it } from "vitest";

import {
  metasAcessoRapido,
  pendenciasCoordenacao,
  resumoPorCurso,
  textoCursosCoordenados,
  type DadosInicioCoordenacao,
  type PeriodoDoInicio,
} from "./inicio";

const periodo = (p: Partial<PeriodoDoInicio> & Pick<PeriodoDoInicio, "id" | "nome">): PeriodoDoInicio => ({
  cursoId: "si",
  status: "PUBLICADO",
  ano: 2026,
  semestre: 1,
  ofertas: 10,
  conflitos: { sala: 0, professor: 0 },
  ...p,
});

const dados: DadosInicioCoordenacao = {
  cursos: [
    { id: "si", nome: "Sistemas de Informação" },
    { id: "bcc", nome: "Ciência da Computação" },
  ],
  matrizes: [
    { cursoId: "si", status: "PUBLICADA" },
    { cursoId: "si", status: "RASCUNHO" },
    { cursoId: "bcc", status: "ARQUIVADA" },
  ],
  periodos: [
    periodo({ id: "p1", nome: "2025/2", ano: 2025, semestre: 2, conflitos: { sala: 1, professor: 0 } }),
    periodo({ id: "p2", nome: "2026/1", conflitos: { sala: 2, professor: 1 } }),
    periodo({ id: "p3", nome: "2026/2", semestre: 2, status: "RASCUNHO", ofertas: 0 }),
    periodo({ id: "p4", nome: "2024/1", ano: 2024, status: "ARQUIVADO", conflitos: { sala: 5, professor: 5 } }),
  ],
  analises: { internas: 1, externas: 2 },
};

describe("início da coordenação", () => {
  it("pendências na ordem de urgência, cada uma com o destino filtrado", () => {
    expect(pendenciasCoordenacao(dados).map((p) => [p.texto, p.href])).toEqual([
      ["3 conflitos em 2026/1 (2 de sala, 1 de professor)", "/coordenacao/horarios/p2?aba=conflitos"],
      ["1 conflito de sala em 2025/2", "/coordenacao/horarios/p1?aba=conflitos"],
      ["2 análises externas aguardando decisão", "/coordenacao/equivalencias/externas?status=em-analise"],
      ["1 equivalência interna em análise", "/coordenacao/equivalencias?status=em-analise"],
      ["Ciência da Computação sem matriz publicada", "/coordenacao/matriz?curso=bcc"],
      ["1 matriz em rascunho", "/coordenacao/matriz?status=rascunho"],
      ["Oferta 2026/2 em rascunho sem turmas", "/coordenacao/horarios/p3"],
    ]);
    expect(pendenciasCoordenacao(dados)[0]).toMatchObject({ icone: "triangle-exclamation", tom: "atencao" });
  });

  it("sem nada pendente, lista vazia", () => {
    expect(
      pendenciasCoordenacao({
        ...dados,
        matrizes: [
          { cursoId: "si", status: "PUBLICADA" },
          { cursoId: "bcc", status: "PUBLICADA" },
        ],
        periodos: [periodo({ id: "x", nome: "2026/1" }), periodo({ id: "y", nome: "2026/1", cursoId: "bcc" })],
        analises: { internas: 0, externas: 0 },
      }),
    ).toEqual([]);
  });

  it("curso que o aluno ainda não vê: primeiro a matriz, depois a oferta", () => {
    const vazio = { ...dados, periodos: [], analises: { internas: 0, externas: 0 } };
    expect(pendenciasCoordenacao({ ...vazio, matrizes: [] }).map((p) => p.texto)).toEqual([
      "Sistemas de Informação sem matriz publicada",
      "Ciência da Computação sem matriz publicada",
    ]);
    expect(
      pendenciasCoordenacao({ ...vazio, matrizes: [{ cursoId: "si", status: "PUBLICADA" }] }).map((p) => [p.texto, p.href]),
    ).toEqual([
      ["Sistemas de Informação sem oferta publicada", "/coordenacao/horarios?curso=si"],
      ["Ciência da Computação sem matriz publicada", "/coordenacao/matriz?curso=bcc"],
    ]);
  });

  it("resumo por curso", () => {
    expect(resumoPorCurso(dados)).toEqual([
      {
        cursoId: "si",
        nome: "Sistemas de Informação",
        matrizes: "Matrizes: 1 publicada, 1 em rascunho",
        periodoAtual: "Oferta atual: 2026/1",
      },
      { cursoId: "bcc", nome: "Ciência da Computação", matrizes: "Matrizes: só arquivadas", periodoAtual: null },
    ]);
  });

  it("linhas do acesso rápido", () => {
    expect(metasAcessoRapido(dados)).toEqual({ matrizes: "1 em rascunho", periodos: "4 conflitos", analises: "2 aguardando" });
    expect(metasAcessoRapido({ ...dados, matrizes: [], periodos: [], analises: { internas: 0, externas: 0 } })).toEqual({
      matrizes: undefined,
      periodos: undefined,
      analises: undefined,
    });
    expect(textoCursosCoordenados(1)).toBe("1 curso coordenado");
    expect(textoCursosCoordenados(4)).toBe("4 cursos coordenados");
  });
});
