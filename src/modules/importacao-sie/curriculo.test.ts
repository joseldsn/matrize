import { describe, expect, it } from "vitest";

import {
  campusDoRelatorio,
  colunaDasOptativas,
  contarPorNatureza,
  cursoDoCabecalho,
  matrizDoCurriculo,
  nomeSugeridoDaMatriz,
} from "./curriculo";
import type { ComponenteCurriculo, LinhaRequisito, RelatorioCurriculo } from "./parser-curriculo";

const req = (codigo: string | null, bloco: string | null = "1", tipo = "Disciplinas", valor: number | null = null): LinhaRequisito => ({
  tipo,
  bloco,
  codigo,
  nome: null,
  valor,
  textoBruto: codigo ?? String(valor ?? "?"),
});

function comp(p: Partial<ComponenteCurriculo> & Pick<ComponenteCurriculo, "codigo">): ComponenteCurriculo {
  return {
    secao: "OBRIGATORIAS",
    nucleo: null,
    periodo: 1,
    nome: `Disciplina ${p.codigo}`,
    tipo: "Obrigatória",
    situacao: null,
    creditos: 4,
    chTeorica: 60,
    chPratica: 0,
    chTotal: 60,
    tipoNota: null,
    unidadeCodigo: null,
    unidadeNome: "Faculdade de Computação",
    preRequisitos: [],
    equivalencias: [],
    paginas: [1],
    ...p,
  };
}

function relatorio(componentes: ComponenteCurriculo[], cabecalho: Partial<RelatorioCurriculo["cabecalho"]> = {}): RelatorioCurriculo {
  return {
    cabecalho: {
      cursoCodigo: "115728bn",
      cursoNome: "Graduação em Sistemas de Informação - Bacharelado",
      versao: "2022-2",
      anoInicio: 2022,
      semestreVersao: 2,
      revisaoVersao: null,
      situacaoVersao: "CORRENTE",
      dataInicio: "27/02/2023",
      qtdePeriodos: 4,
      periodosMinimo: 8,
      periodosMaximo: 14,
      cargaHorariaTotal: 3030,
      periodoBase: null,
      estrutura: [
        { natureza: "Obrigatórias", secao: "OBRIGATORIAS", primeiroNivel: true, chMinima: 2850, chMaxima: 2850 },
        { natureza: "Optativas", secao: "OPTATIVAS", primeiroNivel: true, chMinima: 120, chMaxima: null },
        {
          natureza: "Atividades Acadêmicas Complementares",
          secao: "ATIVIDADES_COMPLEMENTARES",
          primeiroNivel: true,
          chMinima: 60,
          chMaxima: null,
        },
      ],
      limites: { chMaxima: null, chMinima: null, disciplinasMaximo: null, disciplinasMinimo: 2 },
      ...cabecalho,
    },
    componentes,
    avisos: [],
  };
}

describe("curso do relatório", () => {
  it("lê o nome do currículo e o da oferta, com grau e turno", () => {
    expect(cursoDoCabecalho("115728bn", "Graduação em Sistemas de Informação - Bacharelado")).toEqual({
      codigo: "115728BN",
      nomeCompleto: "Graduação em Sistemas de Informação - Bacharelado",
      nome: "Sistemas de Informação",
      grau: "Bacharelado",
      turno: null,
    });
    expect(cursoDoCabecalho("1452BI", "Graduação em Ciência da Computação: Bacharelado - Integral")).toMatchObject({
      nome: "Ciência da Computação",
      grau: "Bacharelado",
      turno: "Integral",
    });
    expect(cursoDoCabecalho(null, "Graduação em Matemática - Licenciatura - Noturno")).toMatchObject({
      codigo: null,
      nome: "Matemática",
      grau: "Licenciatura",
      turno: "Noturno",
    });
    expect(cursoDoCabecalho(null, null)).toMatchObject({ nome: null, grau: null, turno: null });
  });

  it("tira o 'Campus' do campus da oferta", () => {
    expect(campusDoRelatorio("Campus Santa Mônica")).toBe("Santa Mônica");
    expect(campusDoRelatorio("Monte Carmelo")).toBe("Monte Carmelo");
    expect(campusDoRelatorio("  ")).toBeNull();
    expect(campusDoRelatorio(null)).toBeNull();
  });
});

describe("matriz do currículo", () => {
  it("monta disciplinas, arestas, natureza, carga e equivalências", () => {
    const m = matrizDoCurriculo(
      relatorio([
        comp({ codigo: "FACOM1", periodo: 1 }),
        comp({ codigo: "FACOM2", periodo: 2, preRequisitos: [req("FACOM1")], equivalencias: [req("GSI001", "1"), req("GSI002", "1")] }),
        comp({ codigo: "FACOM3", periodo: 3, secao: "ACE", unidadeNome: "Faculdade Desconhecida" }),
        comp({ codigo: "FACOM4", periodo: null, secao: "OPTATIVAS", tipo: "Optativa" }),
        comp({ codigo: "SIT1", periodo: 4, secao: "SITUACAO_ACADEMICA" }),
      ]),
    );
    expect(m.impedimentos).toEqual([]);
    expect(m.curso.codigo).toBe("115728BN");
    expect(m.qtdePeriodos).toBe(4);
    expect(m.carga).toEqual({ total: 3030, optativas: 120, complementares: 60 });
    expect(m.disciplinas.map((d) => [d.codigo, d.periodo, d.natureza, d.tipo, d.unidade])).toEqual([
      ["FACOM1", 1, "OBRIGATORIA", "OBRIGATORIA", "FACOM"],
      ["FACOM2", 2, "OBRIGATORIA", "OBRIGATORIA", "FACOM"],
      ["FACOM3", 3, "ACE", "OBRIGATORIA", null],
      ["FACOM4", null, "OPTATIVA", "OPTATIVA", "FACOM"],
    ]);
    expect(m.disciplinas[1]!.preRequisitos).toEqual(["FACOM1"]);
    expect(m.equivalencias.map(({ origem, bloco, equivalentes }) => ({ origem, bloco, equivalentes }))).toEqual([
      { origem: "FACOM2", bloco: "1", equivalentes: ["GSI001", "GSI002"] },
    ]);
    expect(Object.keys(m.equivalencias[0]!.nomes)).toEqual(["GSI001", "GSI002"]);
    expect(contarPorNatureza(m.disciplinas)).toEqual({ OBRIGATORIA: 2, OPTATIVA: 1, ACE: 1, PROJETO: 0, ESTAGIO: 0 });
  });

  it("alternativas, pré-requisito de fora e horas vencidas ficam no texto, com aviso", () => {
    const m = matrizDoCurriculo(
      relatorio([
        comp({ codigo: "A", periodo: 1 }),
        comp({ codigo: "B", periodo: 1 }),
        comp({ codigo: "C", periodo: 2, preRequisitos: [req("A", "1"), req("B", "2")] }),
        comp({ codigo: "D", periodo: 2, preRequisitos: [req("A"), req("FORA")] }),
        comp({ codigo: "E", periodo: 3, preRequisitos: [req(null, null, "Carga Horária Vencida", 1695)] }),
      ]),
    );
    const d = Object.fromEntries(m.disciplinas.map((x) => [x.codigo, x]));
    expect(d.C).toMatchObject({ preRequisitos: [], requisitoTexto: "Pré-requisito: A, ou B" });
    expect(d.D).toMatchObject({ preRequisitos: ["A"], requisitoTexto: "Pré-requisito: FORA" });
    expect(d.E).toMatchObject({ preRequisitos: [], requisitoTexto: "Carga horária vencida: 1695 h", chVencidaMinima: 1695 });
    expect(d.C).toMatchObject({ chVencidaMinima: null, periodosVencidosMinimo: null });
    expect(m.avisos).toEqual([
      "C: pré-requisito com alternativas (A, ou B) fica só no texto da disciplina.",
      "D: pré-requisito FORA não é disciplina deste currículo, fica de fora.",
    ]);
  });

  it("corta a aresta que fecharia ciclo e a disciplina repetida", () => {
    const m = matrizDoCurriculo(
      relatorio([
        comp({ codigo: "A", periodo: 1, preRequisitos: [req("B")] }),
        comp({ codigo: "B", periodo: 2, preRequisitos: [req("A")] }),
        comp({ codigo: "A", periodo: 3 }),
      ]),
    );
    expect(m.disciplinas.map((d) => [d.codigo, d.preRequisitos])).toEqual([
      ["A", ["B"]],
      ["B", []],
    ]);
    expect(m.avisos).toContain("A: aparece mais de uma vez no relatório; vale a primeira.");
    expect(m.avisos).toContain("B: o pré-requisito A fecharia um ciclo e fica de fora.");
  });

  it("horas e períodos vencidos viram número; em alternativa, só texto", () => {
    const m = matrizDoCurriculo(
      relatorio([
        comp({ codigo: "A", periodo: 1 }),
        comp({ codigo: "F", periodo: 4, preRequisitos: [req(null, "1", "Períodos Vencidos", 3)] }),
        comp({
          codigo: "G",
          periodo: 4,
          preRequisitos: [req(null, "1", "Carga Horária Vencida", 1800), req(null, "2", "Períodos Vencidos", 4)],
        }),
      ]),
    );
    const d = Object.fromEntries(m.disciplinas.map((x) => [x.codigo, x]));
    expect(d.F).toMatchObject({ periodosVencidosMinimo: 3, chVencidaMinima: null, requisitoTexto: "Períodos vencidos: 3" });
    expect(d.G).toMatchObject({ chVencidaMinima: null, periodosVencidosMinimo: null });
  });

  it("seções fora da matriz e estágio reconhecido pelo tipo", () => {
    const m = matrizDoCurriculo(
      relatorio([
        comp({ codigo: "FACOM1", periodo: 1 }),
        comp({ codigo: "GBC095", periodo: 8, tipo: "Estágio Curricular" }),
        comp({ codigo: "ATCOM030", periodo: null, secao: "ATIVIDADES_COMPLEMENTARES", tipo: "Optativa" }),
        comp({ codigo: "GSI300", periodo: null, secao: "COMPLEMENTACAO_ESTUDOS", tipo: "Optativa" }),
        comp({ codigo: "XYZ001", periodo: null, secao: "DESCONHECIDA", tipo: "Optativa" }),
      ]),
    );
    expect(m.disciplinas.map((d) => [d.codigo, d.natureza])).toEqual([
      ["FACOM1", "OBRIGATORIA"],
      ["GBC095", "ESTAGIO"],
    ]);
  });

  it("versão com letra: a matriz usa ano e semestre, com aviso", () => {
    const m = matrizDoCurriculo(
      relatorio([comp({ codigo: "A" })], { versao: "2016-1C", anoInicio: 2016, semestreVersao: 1, revisaoVersao: "C" }),
    );
    expect(m.impedimentos).toEqual([]);
    expect(m.avisos).toEqual(["O relatório chama a versão de 2016-1C; a matriz usa 2016-1."]);
    expect(nomeSugeridoDaMatriz("2016-1C", 2016, ["BSI 2022-2"])).toBe("BSI 2016-1");
  });

  it("carga das seções com outro nome, limite por semestre e total que não fecha", () => {
    const m = matrizDoCurriculo(
      relatorio([comp({ codigo: "A" })], {
        cargaHorariaTotal: 3000,
        estrutura: [
          { natureza: "Obrigatórias", secao: "OBRIGATORIAS", primeiroNivel: true, chMinima: 2930, chMaxima: 2930 },
          { natureza: "Optativa", secao: "OPTATIVAS", primeiroNivel: true, chMinima: 120, chMaxima: null },
          { natureza: "Atividades Complementares", secao: "ATIVIDADES_COMPLEMENTARES", primeiroNivel: true, chMinima: 100, chMaxima: 100 },
          { natureza: "Núcleo de Formação Básica", secao: null, primeiroNivel: false, chMinima: 1470, chMaxima: 1470 },
        ],
        limites: { chMaxima: 612, chMinima: null, disciplinasMaximo: null, disciplinasMinimo: 2 },
      }),
    );
    expect(m.carga).toEqual({ total: 3000, optativas: 120, complementares: 100 });
    expect(m.chMaximaSemestre).toBe(612);
    expect(m.avisos).toEqual(["A carga horária total do cabeçalho (3000 h) difere da soma da estrutura curricular (3150 h)."]);
  });

  it("sem versão ou sem disciplinas não cria matriz", () => {
    expect(matrizDoCurriculo(relatorio([comp({ codigo: "A" })], { anoInicio: null, versao: null })).impedimentos).toEqual([
      "O relatório não traz a versão do currículo (ano e semestre).",
    ]);
    expect(matrizDoCurriculo(relatorio([comp({ codigo: "S", secao: "SITUACAO_ACADEMICA" })])).impedimentos).toEqual([
      "Nenhuma disciplina reconhecida no relatório.",
    ]);
  });
});

describe("nome e coluna das optativas", () => {
  it("reaproveita o prefixo que o curso já usa", () => {
    expect(nomeSugeridoDaMatriz("2022-2", 2022, ["BSI 2016-1"])).toBe("BSI 2022-2");
    expect(nomeSugeridoDaMatriz("2022-2", 2022, ["BSI — Currículo 2016-1"])).toBe("Currículo 2022-2");
    expect(nomeSugeridoDaMatriz("2022-2", 2022, [])).toBe("Currículo 2022-2");
    expect(nomeSugeridoDaMatriz(null, 2022, [])).toBe("Currículo 2022");
  });

  it("optativas na coluna seguinte ao último período, até o limite", () => {
    expect(colunaDasOptativas(8)).toBe(9);
    expect(colunaDasOptativas(20)).toBe(20);
  });
});
