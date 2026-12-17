import { describe, expect, it } from "vitest";

import type { FilaDoAluno } from "./consultas";
import { paraFilaDoInicio } from "./inicio";

type Mudancas = Omit<Partial<FilaDoAluno>, "periodo"> & { periodo?: Partial<FilaDoAluno["periodo"]> };

function fila(over: Mudancas = {}): FilaDoAluno {
  const { periodo, ...resto } = over;
  return {
    entradaId: "entrada-1",
    ofertaId: "oferta-1",
    posicao: 1,
    total: 1,
    entrouEm: new Date("2026-12-01T12:00:00Z"),
    turma: "B",
    ativa: true,
    disciplina: { codigo: "FSI502", nome: "Inteligência Artificial" },
    periodo: { id: "periodo-1", nome: "2026/1", ano: 2026, semestre: 1, status: "PUBLICADO", ...periodo },
    curso: { id: "curso-si", nome: "Sistemas de Informação" },
    vagas: null,
    vagasOcupadas: null,
    ...resto,
  };
}

describe("paraFilaDoInicio", () => {
  it("turma ativa de oferta publicada: link para a turma nos Horários", () => {
    const r = paraFilaDoInicio(fila({ posicao: 2, total: 3 }));
    expect(r.href).toBe("/aluno/horarios?curso=curso-si&periodo=periodo-1&ver=todas&busca=FSI502");
    expect(r.aviso).toBeNull();
    expect(r.posicao).toBe("Você está na posição 2 de 3.");
    expect(r).toMatchObject({ ofertaId: "oferta-1", codigo: "FSI502", disciplina: "Inteligência Artificial", turma: "B", oferta: "2026/1" });
  });
  it("turma desativada: aviso e sem link", () => {
    const r = paraFilaDoInicio(fila({ ativa: false }));
    expect(r).toMatchObject({ href: null, aviso: "Turma desativada pela coordenação." });
  });
  it("oferta arquivada: aviso e sem link", () => {
    const r = paraFilaDoInicio(fila({ periodo: { status: "ARQUIVADO" } }));
    expect(r).toMatchObject({ href: null, aviso: "Oferta arquivada." });
  });
  it("oferta não publicada: aviso e sem link", () => {
    const r = paraFilaDoInicio(fila({ periodo: { status: "RASCUNHO" } }));
    expect(r).toMatchObject({ href: null, aviso: "Oferta não publicada." });
  });
  it("sozinho na fila", () => {
    expect(paraFilaDoInicio(fila({ posicao: 1, total: 1 })).posicao).toBe("Só você está na fila.");
  });
});
