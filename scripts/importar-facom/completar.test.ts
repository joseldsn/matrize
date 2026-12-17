import { describe, expect, it } from "vitest";

import { chavesAnteriores, planejarCompletacao, type DisciplinaNoBanco, type ItemDaGrade, type RefEquivalencia } from "./completar";

function noBanco(codigo: string, d: Partial<DisciplinaNoBanco> = {}): DisciplinaNoBanco {
  return {
    id: `id-${codigo}`,
    codigo,
    nome: codigo,
    periodoRecomendado: 1,
    periodoVisual: 1,
    ordemVisual: 0,
    cargaHoraria: 60,
    tipo: "OBRIGATORIA",
    ...d,
  };
}

function naGrade(codigo: string, d: Partial<ItemDaGrade> = {}): ItemDaGrade {
  return { codigo, codigosAnteriores: [], nome: codigo, periodo: 1, cargaHoraria: 60, tipo: "OBRIGATORIA", ...d };
}

const BANCO = [
  noBanco("GSI001"),
  noBanco("GSI038", { periodoRecomendado: 8, periodoVisual: 8 }),
  noBanco("GSI041", { periodoRecomendado: 9, periodoVisual: 9, tipo: "OPTATIVA" }),
  noBanco("GSI086", { periodoRecomendado: 9, periodoVisual: 9, ordemVisual: 1, tipo: "OPTATIVA" }),
];
const GRADE = [
  naGrade("GSI001"),
  naGrade("GSI038", { periodo: 8 }),
  naGrade("GSI085", { periodo: 8, cargaHoraria: 440 }),
  naGrade("GSI041", { periodo: 9, tipo: "OPTATIVA" }),
  naGrade("GBC100", { periodo: 9, tipo: "OPTATIVA" }),
  naGrade("LIBRAS01", { periodo: 9, tipo: "OPTATIVA", codigosAnteriores: ["GSI086"], nome: "GSI086" }),
];

describe("completar matriz publicada (--completar-publicada)", () => {
  it("troca o código anterior no lugar e cria só o que falta", () => {
    const plano = planejarCompletacao(BANCO, GRADE, [], []);
    expect(plano.renomear).toEqual([{ id: "id-GSI086", de: "GSI086", para: "LIBRAS01" }]);
    expect(plano.criar).toEqual(["GSI085", "GBC100"]);
    expect(plano.avisos).toEqual([]);
  });

  it("põe cada disciplina onde uma carga nova da grade poria", () => {
    const plano = planejarCompletacao(BANCO, GRADE, [], []);
    expect(plano.posicao.get("GSI085")).toEqual({ periodoVisual: 8, ordemVisual: 1 });
    expect(plano.posicao.get("GBC100")).toEqual({ periodoVisual: 9, ordemVisual: 1 });
    expect(plano.reposicionar).toEqual([{ id: "id-GSI086", codigo: "LIBRAS01", periodoVisual: 9, ordemVisual: 2 }]);
  });

  it("nunca apaga: o que só existe no banco e a estrutura diferente viram aviso", () => {
    const banco = [...BANCO, noBanco("GSI999"), noBanco("GSI002", { cargaHoraria: 90, nome: "Antigo" })];
    const plano = planejarCompletacao(banco, [...GRADE, naGrade("GSI002", { nome: "Novo" })], [], []);
    expect(plano.avisos).toEqual([
      'GSI002: estrutura diferente da grade, mantida: nome "Antigo" (grade: "Novo"); 90 h (grade: 60 h).',
      "GSI999: só existe no banco; mantida.",
    ]);
    expect(plano.renomear.map((x) => x.de)).toEqual(["GSI086"]);
    expect(plano.criar).not.toContain("GSI002");
  });

  it("com o código atual e o anterior no banco, não troca nada", () => {
    const plano = planejarCompletacao([...BANCO, noBanco("LIBRAS01", { periodoRecomendado: 9, tipo: "OPTATIVA" })], GRADE, [], []);
    expect(plano.renomear).toEqual([]);
    expect(plano.avisos).toContain("GSI086: só existe no banco; mantida.");
  });

  it("com dois códigos anteriores no banco, avisa e não cria", () => {
    const grade = [naGrade("LIBRAS01", { codigosAnteriores: ["GSI086", "GCC136"] })];
    const plano = planejarCompletacao([noBanco("GSI086"), noBanco("GCC136")], grade, [], []);
    expect(plano.renomear).toEqual([]);
    expect(plano.criar).toEqual([]);
    expect(plano.avisos).toEqual(["LIBRAS01: mais de um código anterior no banco (GSI086, GCC136); nada trocado nem criado."]);
  });

  it("pré-requisito: cria o que toca disciplina nova e só avisa entre as publicadas", () => {
    const arestasDaGrade = [
      { origem: "GSI001", destino: "GSI085" },
      { origem: "GSI001", destino: "GSI038" },
      { origem: "GSI001", destino: "LIBRAS01" },
    ];
    const plano = planejarCompletacao(BANCO, GRADE, arestasDaGrade, [
      { origem: "GSI001", destino: "GSI086" },
      { origem: "GSI041", destino: "GSI038" },
    ]);
    expect(plano.criarArestas).toEqual([{ origem: "GSI001", destino: "GSI085" }]);
    expect(plano.avisos).toEqual([
      "GSI001->GSI038: pré-requisito da grade ausente entre disciplinas já publicadas; não adicionado.",
      "1 pré-requisito(s) no banco fora da grade (mantidos): GSI041->GSI038",
    ]);
  });
});

describe("chave das equivalências com código trocado (--completar-publicada)", () => {
  const lados = (refs: RefEquivalencia[]) => refs.map((r) => `${r.grade}/${r.codigo}`).sort().join("+");
  const chave = (i: { origem: RefEquivalencia[]; equivalentes: RefEquivalencia[] }) => `${lados(i.origem)}=${lados(i.equivalentes)}`;
  const anteriores: Record<string, string[]> = { "bsi-2016-1/LIBRAS01": ["GSI086"], "bsi-2016-1/LIBRAS02": ["GSI087"] };
  const anterioresDe = (r: RefEquivalencia) => anteriores[`${r.grade}/${r.codigo}`] ?? [];

  it("a chave com o código anterior, que a carga de antes gravou", () => {
    const item = { origem: [{ grade: "bsi-2016-1", codigo: "LIBRAS01" }], equivalentes: [{ grade: "bsi-2022-2", codigo: "LIBRAS01" }] };
    expect(chavesAnteriores(item, anterioresDe, chave)).toEqual(["bsi-2016-1/GSI086=bsi-2022-2/LIBRAS01"]);
  });

  it("sem código anterior, nenhuma", () => {
    const item = { origem: [{ grade: "bsi-2016-1", codigo: "GSI001" }], equivalentes: [{ grade: "bsi-2022-2", codigo: "FACOM31001" }] };
    expect(chavesAnteriores(item, anterioresDe, chave)).toEqual([]);
  });

  it("dois códigos trocados no mesmo lado: as três combinações antigas", () => {
    const item = {
      origem: [
        { grade: "bsi-2016-1", codigo: "LIBRAS01" },
        { grade: "bsi-2016-1", codigo: "LIBRAS02" },
      ],
      equivalentes: [{ grade: "bsi-2022-2", codigo: "LIBRAS01" }],
    };
    expect(chavesAnteriores(item, anterioresDe, chave).sort()).toEqual([
      "bsi-2016-1/GSI086+bsi-2016-1/GSI087=bsi-2022-2/LIBRAS01",
      "bsi-2016-1/GSI086+bsi-2016-1/LIBRAS02=bsi-2022-2/LIBRAS01",
      "bsi-2016-1/GSI087+bsi-2016-1/LIBRAS01=bsi-2022-2/LIBRAS01",
    ]);
  });
});
