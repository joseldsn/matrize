import { describe, expect, it } from "vitest";

import type { ProgressoDisciplina } from "@/lib/historico-derivacao";
import { derivarMatrizDoAluno } from "./matriz-derivacao";

import { pendentesDoAluno, periodoDoAluno } from "./pendentes";

let seq = 0;
function disc(codigo: string, periodo: number, progresso: ProgressoDisciplina, optativa = false) {
  return { id: `id-${codigo}-${seq++}`, codigo, periodo, optativa, progresso };
}

const INGRESSO_2024_1 = { ano: 2024, semestre: 1 };
const OFERTA_2026_1 = { ano: 2026, semestre: 1 };

describe("periodoDoAluno", () => {
  it("conta pelo semestre de ingresso e pelo da oferta", () => {
    expect(periodoDoAluno(INGRESSO_2024_1, OFERTA_2026_1)).toBe(5);
    expect(periodoDoAluno({ ano: 2024, semestre: 2 }, OFERTA_2026_1)).toBe(4);
    expect(periodoDoAluno({ ano: 2026, semestre: 1 }, OFERTA_2026_1)).toBe(1);
    expect(periodoDoAluno({ ano: 2025, semestre: 1 }, { ano: 2026, semestre: 2 })).toBe(4);
  });

  it("não calcula sem ano ou sem semestre", () => {
    expect(periodoDoAluno({ ano: 2024, semestre: null }, OFERTA_2026_1)).toBeNull();
    expect(periodoDoAluno({ ano: null, semestre: 1 }, OFERTA_2026_1)).toBeNull();
    expect(periodoDoAluno({ ano: null, semestre: null }, OFERTA_2026_1)).toBeNull();
  });
});

describe("pendentesDoAluno", () => {
  const base = { ingresso: INGRESSO_2024_1, oferta: OFERTA_2026_1, temHistorico: true };

  it("com ano e sem semestre, o estado é sem-ingresso", () => {
    const r = pendentesDoAluno({ ...base, ingresso: { ano: 2024, semestre: null }, disciplinas: [disc("A1", 1, "PENDENTE")] });
    expect(r).toEqual({ estado: "sem-ingresso", periodoAtual: null, pendentes: [] });
  });

  it("sem-ingresso vem antes de sem-historico", () => {
    const r = pendentesDoAluno({ ...base, ingresso: { ano: null, semestre: null }, temHistorico: false, disciplinas: [] });
    expect(r.estado).toBe("sem-ingresso");
  });

  it("sem nenhum registro, o estado é sem-historico e o período já é conhecido", () => {
    const r = pendentesDoAluno({ ...base, temHistorico: false, disciplinas: [disc("A1", 1, "PENDENTE")] });
    expect(r).toEqual({ estado: "sem-historico", periodoAtual: 5, pendentes: [] });
  });

  it("oferta anterior ao ingresso não tem pendente", () => {
    const r = pendentesDoAluno({ ...base, ingresso: { ano: 2027, semestre: 1 }, disciplinas: [disc("A1", 1, "PENDENTE")] });
    expect(r).toEqual({ estado: "ok", periodoAtual: -1, pendentes: [] });
  });

  it("calouro no 1º período não tem pendente", () => {
    const r = pendentesDoAluno({
      ...base,
      ingresso: { ano: 2026, semestre: 1 },
      disciplinas: [disc("A1", 1, "LIBERADA"), disc("B2", 2, "BLOQUEADA")],
    });
    expect(r).toEqual({ estado: "ok", periodoAtual: 1, pendentes: [] });
  });

  it("ingresso no 2º semestre: 2024/2 na oferta 2026/1 é o 4º período", () => {
    const d3 = disc("C3", 3, "PENDENTE");
    const d4 = disc("D4", 4, "PENDENTE");
    const r = pendentesDoAluno({ ...base, ingresso: { ano: 2024, semestre: 2 }, disciplinas: [d3, d4] });
    expect(r.periodoAtual).toBe(4);
    expect(r.pendentes).toEqual([d3.id]);
  });

  it("período atual acima do último da matriz: toda obrigatória não cumprida é pendente", () => {
    const a = disc("A1", 1, "APROVADA");
    const b = disc("B2", 2, "REPROVADA");
    const c = disc("C3", 3, "BLOQUEADA");
    const r = pendentesDoAluno({ ...base, ingresso: { ano: 2018, semestre: 1 }, disciplinas: [a, b, c] });
    expect(r.periodoAtual).toBe(17);
    expect(r.pendentes).toEqual([b.id, c.id]);
  });

  it("optativa nunca conta", () => {
    const r = pendentesDoAluno({ ...base, disciplinas: [disc("OP1", 1, "PENDENTE", true), disc("OP2", 2, "REPROVADA", true)] });
    expect(r.pendentes).toEqual([]);
  });

  it("cumprida por equivalência chega como APROVADA e não é pendente", () => {
    const r = pendentesDoAluno({ ...base, disciplinas: [disc("A1", 1, "APROVADA")] });
    expect(r).toEqual({ estado: "ok", periodoAtual: 5, pendentes: [] });
  });

  it("obrigatória cumprida por equivalência TOTAL do mesmo curso, derivada da matriz, não é pendente", () => {
    const base = { nome: "", cargaHoraria: 60, chTeorica: null, chPratica: null, optativa: false, cor: "TEAL" as never };
    const matriz = [
      { ...base, id: "a1", codigo: "A1", periodo: 1 },
      { ...base, id: "b2", codigo: "B2", periodo: 2 },
    ];
    const curta = (id: string, codigo: string) => ({ id, codigo, nome: codigo, cursoId: "c", cargaHoraria: 60 });
    const equivalencia = { id: "e1", tipo: "TOTAL" as const, origem: [curta("a1", "A1")], equivalentes: [curta("x1", "X1")] };
    const { disciplinas } = derivarMatrizDoAluno(matriz, [], {}, undefined, {
      lista: [equivalencia],
      registros: { x1: { status: "APROVADA", nota: 80, frequencia: 90, periodoCursado: "2024/1" } },
    });
    expect(disciplinas.find((d) => d.id === "a1")?.progresso).toBe("APROVADA");
    const r = pendentesDoAluno({ ingresso: INGRESSO_2024_1, oferta: OFERTA_2026_1, temHistorico: true, disciplinas });
    expect(r.pendentes).toEqual(["b2"]);
  });

  it("cursando não é pendente", () => {
    const r = pendentesDoAluno({ ...base, disciplinas: [disc("A1", 1, "CURSANDO")] });
    expect(r.pendentes).toEqual([]);
  });

  it("reprovada, bloqueada, liberada e pendente de período anterior são pendentes", () => {
    const rep = disc("A1", 1, "REPROVADA");
    const blo = disc("B2", 2, "BLOQUEADA");
    const lib = disc("C3", 3, "LIBERADA");
    const pen = disc("D4", 4, "PENDENTE");
    const r = pendentesDoAluno({ ...base, disciplinas: [pen, lib, blo, rep] });
    expect(r.pendentes).toEqual([rep.id, blo.id, lib.id, pen.id]);
  });

  it("disciplina do período atual ou de períodos seguintes não é pendente", () => {
    const r = pendentesDoAluno({ ...base, disciplinas: [disc("E5", 5, "LIBERADA"), disc("F6", 6, "BLOQUEADA")] });
    expect(r.pendentes).toEqual([]);
  });

  it("ordena por período e depois por código", () => {
    const a = disc("Z1", 2, "PENDENTE");
    const b = disc("B1", 2, "PENDENTE");
    const c = disc("Y9", 1, "PENDENTE");
    const r = pendentesDoAluno({ ...base, disciplinas: [a, b, c] });
    expect(r.pendentes).toEqual([c.id, b.id, a.id]);
  });
});
