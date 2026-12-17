import { describe, expect, it } from "vitest";

import { RecursoDuplicado, RecursoNaoEncontrado, RegraDeNegocio } from "@/lib/erros";

import {
  conferirEquivalencia,
  conferirLugarNaSemana,
  conferirSemana,
  conferirTurmaNaSemana,
  equivalenciaDaTurma,
  escolherLugar,
  lugarNaSemana,
  procuraEquivalencia,
  type CandidataAoLugar,
  type DisciplinaDoLado,
  type EquivalenciaLida,
  type ParDoCurso,
  type TurmaNoLugar,
} from "./entrada";

const disciplina = (id: string, matriz = "si-2022", cursoId = "si"): DisciplinaDoLado => ({
  id,
  codigo: id.toUpperCase(),
  nome: `Disciplina ${id.toUpperCase()}`,
  matrizCurricularId: matriz,
  matriz: { cursoId },
});

const equivalencia = (extra: Partial<EquivalenciaLida> = {}): EquivalenciaLida => ({
  id: "eq-1",
  ativa: true,
  status: "APROVADA",
  escopo: "INTERNA",
  tipo: "TOTAL",
  itens: [
    { lado: "ORIGEM", disciplina: disciplina("fsi202") },
    { lado: "EQUIVALENTE", disciplina: disciplina("fcc102", "cc-2020", "cc") },
  ],
  ...extra,
});

describe("entrada na semana: a oferta", () => {
  it("recusa a oferta que não existe, a em rascunho e a arquivada", () => {
    expect(() => conferirSemana(null)).toThrow(RecursoNaoEncontrado);
    expect(() => conferirSemana(null)).toThrow("Oferta não encontrado(a).");
    expect(() => conferirSemana({ status: "RASCUNHO" })).toThrow("Essa oferta ainda não foi publicada pela coordenação.");
    expect(() => conferirSemana({ status: "ARQUIVADO" })).toThrow("Só é possível adicionar turmas de ofertas publicadas.");
  });

  it("devolve a oferta publicada", () => {
    const periodo = { status: "PUBLICADO" as const, ano: 2026 };
    expect(conferirSemana(periodo)).toBe(periodo);
  });
});

describe("entrada na semana: a turma de outra oferta", () => {
  const semana = { periodoLetivoId: "si-2026-1", ano: 2026, semestre: 1 };

  it("aceita a turma da própria oferta, com ou sem equivalência", () => {
    expect(() => conferirTurmaNaSemana(semana, semana, null)).not.toThrow();
    expect(() => conferirTurmaNaSemana(semana, semana, "eq-1")).not.toThrow();
  });

  it("recusa a turma de outra oferta sem a equivalência", () => {
    const daCc = { periodoLetivoId: "cc-2026-1", ano: 2026, semestre: 1 };
    expect(() => conferirTurmaNaSemana(semana, daCc, null)).toThrow("A turma não pertence à oferta do planejamento.");
  });

  it("recusa a equivalente de outro ano ou semestre", () => {
    const outroSemestre = { periodoLetivoId: "cc-2026-2", ano: 2026, semestre: 2 };
    const outroAno = { periodoLetivoId: "cc-2025-1", ano: 2025, semestre: 1 };
    const texto = "A turma equivalente precisa ser do mesmo ano e semestre da sua semana.";
    expect(() => conferirTurmaNaSemana(semana, outroSemestre, "eq-1")).toThrow(texto);
    expect(() => conferirTurmaNaSemana(semana, outroAno, "eq-1")).toThrow(texto);
  });

  it("aceita a equivalente de outro curso no mesmo ano e semestre", () => {
    const daCc = { periodoLetivoId: "cc-2026-1", ano: 2026, semestre: 1 };
    expect(() => conferirTurmaNaSemana(semana, daCc, "eq-1")).not.toThrow();
  });
});

describe("entrada na semana: a equivalência", () => {
  const naoLeva = "Esta equivalência não leva a turma para a sua semana.";

  it("devolve a equivalência e a disciplina de origem", () => {
    const r = conferirEquivalencia(equivalencia(), "fcc102", "si");
    expect(r.id).toBe("eq-1");
    expect(r.origem.id).toBe("fsi202");
  });

  it("recusa a que não existe", () => {
    expect(() => conferirEquivalencia(null, "fcc102", "si")).toThrow("Equivalência não encontrado(a).");
  });

  it("recusa a inativa, a em análise e a rejeitada", () => {
    const texto = "Esta equivalência não está aprovada.";
    expect(() => conferirEquivalencia(equivalencia({ ativa: false }), "fcc102", "si")).toThrow(texto);
    expect(() => conferirEquivalencia(equivalencia({ status: "EM_ANALISE" }), "fcc102", "si")).toThrow(texto);
    expect(() => conferirEquivalencia(equivalencia({ status: "REJEITADA" }), "fcc102", "si")).toThrow(texto);
  });

  it("recusa a externa, a parcial e a composta", () => {
    expect(() => conferirEquivalencia(equivalencia({ escopo: "EXTERNA" }), "fcc102", "si")).toThrow(naoLeva);
    expect(() => conferirEquivalencia(equivalencia({ tipo: "PARCIAL" }), "fcc102", "si")).toThrow(naoLeva);
    const composta = equivalencia({
      itens: [...equivalencia().itens, { lado: "EQUIVALENTE", disciplina: disciplina("fcc103", "cc-2020", "cc") }],
    });
    expect(() => conferirEquivalencia(composta, "fcc102", "si")).toThrow(naoLeva);
  });

  it("recusa a de outra disciplina e a de origem em outro curso", () => {
    expect(() => conferirEquivalencia(equivalencia(), "fec102", "si")).toThrow(naoLeva);
    expect(() => conferirEquivalencia(equivalencia(), "fcc102", "ec")).toThrow(naoLeva);
  });

  it("recusa o item sem disciplina interna", () => {
    const externa = equivalencia({
      itens: [
        { lado: "ORIGEM", disciplina: disciplina("fsi202") },
        { lado: "EQUIVALENTE", disciplina: null },
      ],
    });
    expect(() => conferirEquivalencia(externa, "fcc102", "si")).toThrow(naoLeva);
  });
});

describe("entrada na semana: uma turma por lugar", () => {
  const turma = (vinculoId: string, disciplinaId: string, extra: Partial<TurmaNoLugar> = {}): TurmaNoLugar => ({
    vinculoId,
    ofertaId: `oferta-${vinculoId}`,
    disciplinaId,
    nome: `Disciplina ${disciplinaId.toUpperCase()}`,
    turma: "A",
    origem: null,
    ...extra,
  });
  const fcc102NoLugar = turma("v2", "fcc102", { turma: "B", origem: { id: "fsi202", codigo: "FSI202" } });

  it("recusa a turma que já está na semana", () => {
    const semana = [turma("v1", "fsi202")];
    const repetida = { ofertaId: "oferta-v1", disciplinaId: "fsi202", lugar: "fsi202" };
    expect(() => conferirLugarNaSemana(semana, repetida, null)).toThrow(RecursoDuplicado);
    expect(() => conferirLugarNaSemana(semana, repetida, null)).toThrow("Esta turma já está na sua semana.");
  });

  it("recusa outra turma da mesma disciplina", () => {
    const entra = { ofertaId: "fsi202-b", disciplinaId: "fsi202", lugar: "fsi202" };
    expect(() => conferirLugarNaSemana([turma("v1", "fsi202")], entra, null)).toThrow(RegraDeNegocio);
    expect(() => conferirLugarNaSemana([turma("v1", "fsi202")], entra, null)).toThrow(
      'Você já adicionou "Disciplina FSI202" (Turma A). Troque para esta turma ou remova a outra antes.',
    );
  });

  it("recusa a origem quando a equivalente já ocupa o lugar dela", () => {
    const entra = { ofertaId: "fsi202-a", disciplinaId: "fsi202", lugar: "fsi202" };
    expect(() => conferirLugarNaSemana([fcc102NoLugar], entra, null)).toThrow(
      'Você já tem "Disciplina FCC102" (Turma B) no lugar de FSI202. Troque para esta turma ou remova a outra antes.',
    );
  });

  it("recusa a equivalente quando a origem já está na semana", () => {
    const entra = { ofertaId: "fcc102-a", disciplinaId: "fcc102", lugar: "fsi202" };
    expect(() => conferirLugarNaSemana([turma("v1", "fsi202")], entra, null)).toThrow(
      'Você já adicionou "Disciplina FSI202" (Turma A). Troque para esta turma ou remova a outra antes.',
    );
  });

  it("recusa a segunda equivalente no mesmo lugar", () => {
    const entra = { ofertaId: "fec102-a", disciplinaId: "fec102", lugar: "fsi202" };
    expect(() => conferirLugarNaSemana([fcc102NoLugar], entra, null)).toThrow("no lugar de FSI202");
  });

  it("aceita a turma do lugar livre e a troca da turma que sai", () => {
    const semana = [turma("v1", "fsi202"), fcc102NoLugar];
    expect(() => conferirLugarNaSemana(semana, { ofertaId: "fsi301-a", disciplinaId: "fsi301", lugar: "fsi301" }, null)).not.toThrow();
    expect(() =>
      conferirLugarNaSemana([turma("v1", "fsi202")], { ofertaId: "fcc102-a", disciplinaId: "fcc102", lugar: "fsi202" }, "v1"),
    ).not.toThrow();
  });
});

describe("entrada na semana: o lugar de cada turma do plano", () => {
  const par = (id: string, origem: DisciplinaDoLado, equivalente: DisciplinaDoLado, vale = true): ParDoCurso => ({
    id,
    vale,
    origem,
    equivalente,
  });
  const fsi202 = disciplina("fsi202");
  const gsi011 = disciplina("gsi011", "si-2016");
  const fcc102 = disciplina("fcc102", "cc-2020", "cc");
  const deFora = { disciplinaId: "fcc102", matrizCurricularId: "cc-2020", deFora: true };
  const antiga = { disciplinaId: "gsi011", matrizCurricularId: "si-2016", deFora: false };

  it("procura a equivalência da turma de outra oferta e da de outra matriz da oferta", () => {
    expect(procuraEquivalencia(deFora, "si-2022")).toBe(true);
    expect(procuraEquivalencia(antiga, "si-2022")).toBe(true);
    expect(procuraEquivalencia({ ...antiga, matrizCurricularId: "si-2022" }, "si-2022")).toBe(false);
    expect(procuraEquivalencia(antiga, null)).toBe(false);
  });

  it("de outra oferta: a que vale, depois a de origem na matriz do aluno, depois o código", () => {
    const naoVale = par("eq-a", disciplina("fsi201"), fcc102, false);
    const daAntiga = par("eq-b", disciplina("fsi100", "si-2016"), fcc102);
    const daMatriz = par("eq-c", fsi202, fcc102);
    expect(equivalenciaDaTurma(deFora, [naoVale, daAntiga, daMatriz], "si-2022")?.id).toBe("eq-c");
    expect(equivalenciaDaTurma(deFora, [naoVale, daAntiga], "si-2022")?.id).toBe("eq-b");
    expect(equivalenciaDaTurma(deFora, [naoVale], "si-2022")).toMatchObject({ id: "eq-a", vale: false });
    expect(equivalenciaDaTurma(deFora, [], "si-2022")).toBeNull();
  });

  it("da oferta, de outra matriz: ocupa o lugar da origem na matriz do aluno", () => {
    expect(equivalenciaDaTurma(antiga, [par("eq-1", fsi202, gsi011)], "si-2022")?.origem.id).toBe("fsi202");
  });

  it("da oferta: sem equivalência que vale, ou com a origem fora da matriz do aluno, ocupa o próprio lugar", () => {
    expect(equivalenciaDaTurma(antiga, [par("eq-1", fsi202, gsi011, false)], "si-2022")).toBeNull();
    expect(equivalenciaDaTurma(antiga, [par("eq-1", disciplina("gsi010", "si-2016"), gsi011)], "si-2022")).toBeNull();
    expect(equivalenciaDaTurma({ ...antiga, matrizCurricularId: "si-2022" }, [par("eq-1", fsi202, gsi011)], "si-2022")).toBeNull();
  });

  it("só olha os pares da disciplina da turma", () => {
    expect(equivalenciaDaTurma(antiga, [par("eq-1", fsi202, disciplina("gsi012", "si-2016"))], "si-2022")).toBeNull();
  });
});

describe("entrada na semana: a escolha do lugar, a mesma da tela", () => {
  const c = (id: string, codigo: string, vale = true, daMatriz = true): CandidataAoLugar => ({ id, vale, daMatriz, origem: { codigo } });
  const escolher = (lista: CandidataAoLugar[]) => escolherLugar(lista, (x) => x)?.id ?? null;

  it("a que vale, depois a de origem na matriz do aluno, depois o código da origem e o id", () => {
    expect(escolher([c("e1", "FSI101", false), c("e2", "FSI301")])).toBe("e2");
    expect(escolher([c("e1", "FSI101", true, false), c("e2", "FSI301")])).toBe("e2");
    expect(escolher([c("e2", "FSI301"), c("e1", "FSI202")])).toBe("e1");
    expect(escolher([c("e9", "FSI202"), c("e1", "FSI202")])).toBe("e1");
    expect(escolher([])).toBeNull();
  });

  it("devolve a candidata como veio, pelo critério", () => {
    const lista = [
      { chave: "b", codigo: "FSI301" },
      { chave: "a", codigo: "FSI202" },
    ] as const;
    const criterio = (x: (typeof lista)[number]) => ({ id: x.chave, vale: true, daMatriz: true, origem: { codigo: x.codigo } });
    expect(escolherLugar(lista, criterio)).toBe(lista[1]);
  });
});

describe("entrada na semana: o lugar como a semana mostra", () => {
  const eq = { equivalenciaId: "eq-1", origem: { id: "fsi202", codigo: "FSI202", nome: "Disciplina FSI202" }, vale: true };

  it("a turma de outra oferta é equivalente, com o curso dela; a da oferta continua dela, com o Vale como", () => {
    expect(lugarNaSemana(eq, true, "Ciência da Computação")).toEqual({
      equivalente: { equivalenciaId: "eq-1", origem: eq.origem, curso: "Ciência da Computação" },
      valeComo: null,
    });
    expect(lugarNaSemana(eq, false, "Sistemas de Informação")).toEqual({ equivalente: null, valeComo: eq.origem });
  });

  it("sem equivalência, nenhum dos dois", () => {
    expect(lugarNaSemana(undefined, true, "Ciência da Computação")).toEqual({ equivalente: null, valeComo: null });
    expect(lugarNaSemana(undefined, false, "Sistemas de Informação")).toEqual({ equivalente: null, valeComo: null });
  });
});
