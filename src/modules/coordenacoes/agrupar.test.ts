import { describe, expect, it } from "vitest";

import { agruparCoordenacoes, type CursoDoGrupo, type VinculoDoGrupo } from "./agrupar";

const cursos: CursoDoGrupo[] = [
  { id: "si", nome: "Sistemas de Informação", universidade: "UFU", ativo: true },
  { id: "ia", nome: "Inteligência Artificial", universidade: "UFU", ativo: true },
  { id: "ec", nome: "Engenharia de Computação", universidade: "UFU", ativo: false },
  { id: "cc", nome: "Ciência da Computação", universidade: "UFU", ativo: true },
];
const data = new Date("2026-03-02T12:00:00Z");
const vinculos: VinculoDoGrupo[] = [
  { id: "1", cursoId: "si", pessoa: "Fulano de Tal", email: "fulano@ufu.br", ativa: false, criadoEm: data },
  { id: "2", cursoId: "si", pessoa: "Coordenação de SI", email: "coord@ufu.br", ativa: true, criadoEm: data },
  { id: "3", cursoId: "cc", pessoa: "Beltrana Souza", email: "beltrana@ufu.br", ativa: true, criadoEm: data },
];

describe("coordenações agrupadas por curso", () => {
  it("todos os grupos em ordem, ativa antes de inativa, e o curso sem coordenação ativa", () => {
    const { grupos, contagem } = agruparCoordenacoes(cursos, vinculos, { status: "todas" });
    expect(grupos.map((g) => g.curso.id)).toEqual(["cc", "ia", "si"]);
    expect(grupos.find((g) => g.curso.id === "si")!.vinculos.map((v) => v.id)).toEqual(["2", "1"]);
    expect(grupos.find((g) => g.curso.id === "ia")).toMatchObject({ semCoordenacaoAtiva: true, vinculos: [] });
    expect(contagem).toEqual({ todas: 3, ativas: 2, inativas: 1 });
  });

  it("curso inativo sem vínculo não aparece", () => {
    const { grupos } = agruparCoordenacoes(cursos, vinculos, { status: "todas" });
    expect(grupos.some((g) => g.curso.id === "ec")).toBe(false);
  });

  it("status escolhe os vínculos; o aviso fica fora de Ativas", () => {
    const ativas = agruparCoordenacoes(cursos, vinculos, { status: "ativas" });
    expect(ativas.grupos.map((g) => g.curso.id)).toEqual(["cc", "si"]);
    const inativas = agruparCoordenacoes(cursos, vinculos, { status: "inativas" });
    expect(inativas.grupos.map((g) => [g.curso.id, g.vinculos.length])).toEqual([
      ["ia", 0],
      ["si", 1],
    ]);
  });

  it("busca por pessoa, email ou curso, sem acento; chips contam o que a busca deixa", () => {
    const porPessoa = agruparCoordenacoes(cursos, vinculos, { status: "todas", busca: "fulano" });
    expect(porPessoa.grupos.map((g) => [g.curso.id, g.vinculos.map((v) => v.id)])).toEqual([["si", ["1"]]]);
    expect(porPessoa.contagem).toEqual({ todas: 1, ativas: 0, inativas: 1 });
    const porCurso = agruparCoordenacoes(cursos, vinculos, { status: "todas", busca: "inteligencia" });
    expect(porCurso.grupos.map((g) => g.curso.id)).toEqual(["ia"]);
  });

  it("curso escolhido mostra só o grupo dele", () => {
    const { grupos } = agruparCoordenacoes(cursos, vinculos, { status: "todas", cursoId: "si" });
    expect(grupos.map((g) => g.curso.id)).toEqual(["si"]);
    expect(grupos[0]!.total).toBe(2);
  });
});
