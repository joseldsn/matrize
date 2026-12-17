import { describe, expect, it } from "vitest";

import type { DisciplinaDaLista } from "./horarios";
import { cartoesSoDeEquivalentes, contagemDoGrupo, contagemDosChips, turmasDoGrupo } from "./lista-turmas";

const disciplina = (codigo: string, periodo = 1): DisciplinaDaLista => ({
  id: codigo,
  codigo,
  nome: `Disciplina ${codigo}`,
  periodo,
  cargaHoraria: 60,
  optativa: false,
  cor: "blue",
});
const equivalente = (id: string, origem: string) => ({ id, origem: { id: origem } });

describe("os cartões só de turmas equivalentes", () => {
  const gsi021 = disciplina("GSI021", 3);
  const gsi030 = disciplina("GSI030", 4);
  const daMatriz = new Map([gsi021, gsi030].map((d) => [d.id, d]));
  const porOrigem = new Map([
    ["GSI021", [equivalente("FCC102-A", "GSI021"), equivalente("FCC102-B", "GSI021")]],
    ["GSI030", [equivalente("FEC201-A", "GSI030")]],
    ["FORA01", [equivalente("FCC300-A", "FORA01")]],
  ]);

  it("um cartão por disciplina da matriz sem cartão pelas turmas dela; a que tem cartão recebe as equivalentes nele", () => {
    const cartoes = cartoesSoDeEquivalentes(porOrigem, { comCartao: new Set(["GSI030"]), daMatriz, comTurmaNaOferta: new Set() });
    expect(cartoes).toEqual([
      {
        chave: "equivalentes-GSI021",
        disciplinaId: "GSI021",
        codigo: "GSI021",
        periodo: 3,
        itens: [],
        semTurmaPropria: gsi021,
        turmasFiltradas: false,
        equivalentes: porOrigem.get("GSI021"),
        periodoNome: null,
      },
    ]);
  });

  it("na ordem das origens; a disciplina de fora da matriz não ganha cartão", () => {
    const cartoes = cartoesSoDeEquivalentes(porOrigem, { comCartao: new Set(), daMatriz, comTurmaNaOferta: new Set() });
    expect(cartoes.map((c) => c.disciplinaId)).toEqual(["GSI021", "GSI030"]);
  });

  it("com turma nesta oferta fora do filtro ou da busca, o cartão sabe, para não dizer que não há turma", () => {
    const cartoes = cartoesSoDeEquivalentes(porOrigem, { comCartao: new Set(), daMatriz, comTurmaNaOferta: new Set(["GSI030"]) });
    expect(cartoes.map((c) => [c.disciplinaId, c.turmasFiltradas])).toEqual([
      ["GSI021", false],
      ["GSI030", true],
    ]);
  });
});

describe("a contagem dos chips com as turmas equivalentes", () => {
  const turmas = { base: ["a", "b", "c"], possiveis: ["a", "b"], livres: ["a"] };

  it("as equivalentes contam com as turmas, nos três chips", () => {
    const e1 = equivalente("FCC102-A", "GSI021");
    const e2 = equivalente("FCC102-B", "GSI021");
    expect(contagemDosChips(turmas, { base: [e1, e2], possiveis: [e1], livres: [e2] }, [])).toEqual({ posso: 3, todas: 5, semConflito: 2 });
  });

  it("a disciplina sem oferta conta em Todas uma vez só: com turma equivalente, conta pelas turmas", () => {
    const e1 = equivalente("FCC102-A", "GSI021");
    const semOferta = [{ id: "GSI021" }, { id: "GSI040" }];
    expect(contagemDosChips(turmas, { base: [e1], possiveis: [], livres: [] }, semOferta).todas).toBe(3 + 1 + 1);
    expect(contagemDosChips(turmas, { base: [], possiveis: [], livres: [] }, semOferta).todas).toBe(3 + 2);
  });
});

describe("a contagem de cada grupo da lista", () => {
  it("as turmas da disciplina e as equivalentes contam juntas", () => {
    const grupo = { itens: [{ itens: ["A", "B"], equivalentes: ["e1"] }, { itens: [], equivalentes: ["e2", "e3"] }, { itens: [] }] };
    expect(turmasDoGrupo(grupo)).toBe(5);
    expect(contagemDoGrupo(grupo)).toBe("3 disciplinas, 5 turmas");
  });

  it("no singular; só com disciplina sem oferta, sem turma", () => {
    expect(contagemDoGrupo({ itens: [{ itens: ["A"] }] })).toBe("1 disciplina, 1 turma");
    expect(contagemDoGrupo({ itens: [{ itens: [] }, { itens: [] }] })).toBe("2 disciplinas, sem turma");
  });
});
