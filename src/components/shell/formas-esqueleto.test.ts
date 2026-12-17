import { describe, expect, it } from "vitest";

import { formaDoEndereco } from "./formas-esqueleto";

describe("formaDoEndereco", () => {
  it("importações são telas de tarefa", () => {
    expect(formaDoEndereco("/admin/importar")).toBe("tarefa");
    expect(formaDoEndereco("/coordenacao/horarios/importar")).toBe("tarefa");
    expect(formaDoEndereco("/coordenacao/matriz/importar")).toBe("tarefa");
  });

  it("nova, novo, editar e duplicar são formulários, em qualquer seção", () => {
    expect(formaDoEndereco("/admin/cursos/novo")).toBe("formulario");
    expect(formaDoEndereco("/coordenacao/matriz/nova")).toBe("formulario");
    expect(formaDoEndereco("/coordenacao/matriz/abc123/editar")).toBe("formulario");
    expect(formaDoEndereco("/coordenacao/horarios/abc123/duplicar")).toBe("formulario");
    expect(formaDoEndereco("/coordenacao/equivalencias/instituicoes/abc/disciplinas/nova")).toBe("formulario");
  });

  it("a matriz do aluno e a tela de uma matriz são quadro", () => {
    expect(formaDoEndereco("/aluno/matriz")).toBe("quadro");
    expect(formaDoEndereco("/coordenacao/matriz/06b3c9d1-e1b8-57d8-aaca-78db81d3682e")).toBe("quadro");
    expect(formaDoEndereco("/admin/matrizes/06b3c9d1-e1b8-57d8-aaca-78db81d3682e")).toBe("quadro");
    expect(formaDoEndereco("/coordenacao/matriz/modelos")).not.toBe("quadro");
  });

  it("as listas da coordenação e do admin são tabela", () => {
    for (const c of ["/coordenacao/horarios", "/coordenacao/matriz", "/coordenacao/equivalencias/externas", "/admin/universidades", "/admin/periodos"]) {
      expect(formaDoEndereco(c)).toBe("tabela");
    }
    expect(formaDoEndereco("/admin/cursos/")).toBe("tabela");
  });

  it("início e semana do aluno têm formato próprio; o resto fica genérico", () => {
    expect(formaDoEndereco("/aluno")).toBe("inicio");
    expect(formaDoEndereco("/aluno/planejador")).toBe("agenda");
    expect(formaDoEndereco("/aluno/horarios")).toBe("agenda");
    expect(formaDoEndereco("/aluno/perfil")).toBe("lista");
    expect(formaDoEndereco("/coordenacao/horarios/abc123")).toBe("lista");
    expect(formaDoEndereco("/")).toBe("lista");
  });
});
