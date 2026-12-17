import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import { extrairItensPdf, type PaginaPdf } from "@/lib/pdf/extrair-itens";

import { matrizDoCurriculo } from "./curriculo";
import {
  ehRelatorioCurriculoSie,
  lerVersao,
  parsearCurriculoSie,
  secaoDoTitulo,
  type ComponenteCurriculo,
  type RelatorioCurriculo,
} from "./parser-curriculo";

describe("versão e título de seção", () => {
  it("versão com letra de revisão", () => {
    expect(lerVersao("2016-1C")).toEqual({ ano: 2016, semestre: 1, revisao: "C" });
    expect(lerVersao("2022-2")).toEqual({ ano: 2022, semestre: 2, revisao: null });
    expect(lerVersao("2022")).toBeNull();
  });

  it("nomes que mudam de um currículo para outro", () => {
    expect(secaoDoTitulo("Optativa")).toBe("OPTATIVAS");
    expect(secaoDoTitulo("Estágio Supervisionado")).toBe("ESTAGIO");
    expect(secaoDoTitulo("Trabalho de Conclusão de Curso")).toBe("PROJETO_GRADUACAO");
    expect(secaoDoTitulo("Núcleo de Formação Humanística e Complementar")).toBe("OBRIGATORIAS");
    expect(secaoDoTitulo("Atividades Complementares")).toBe("ATIVIDADES_COMPLEMENTARES");
    expect(secaoDoTitulo("Complementação de Estudos")).toBe("COMPLEMENTACAO_ESTUDOS");
    expect(secaoDoTitulo("Seção Nova")).toBeNull();
  });
});

type LinhaSintetica = [number, ...string[]];

function pagina(numero: number, linhas: LinhaSintetica[]): PaginaPdf {
  const itens = linhas.flatMap(([x, ...celulas]) =>
    celulas.map((celula) => {
      const [y, str, w] = celula.split("|");
      return { str, x, y: Number(y), w: w ? Number(w) : str.length * 5 };
    }),
  );
  return { pagina: numero, itens };
}

function bloco(
  x: number,
  codigo: string,
  nome: string,
  tipo: string,
  periodo = "",
): LinhaSintetica[] {
  const colunaPeriodo = periodo ? [`30|${periodo}`] : [];
  return [
    [x, "20|Período"],
    [x + 6, ...colunaPeriodo, `490|${tipo}`, "565|Ativa", "740|60"],
    [x + 12, `60|${codigo}`, `135|${nome}`],
  ];
}

describe("relatório sintético no layout do BSI 2016-1C", () => {
  const cabecalho = pagina(1, [
    [20, "20|Curso:", "100|115728BN - Graduação em Sistemas de Informação - Bacharelado|250"],
    [26, "20|Versão:", "100|2016-1C", "426|Situação da versão:", "560|ATIVA"],
    [32, "426|Data de início:", "654|Data final:"],
    [38, "20|Número de períodos:", "130|8"],
    [44, "20|Carga horária total:", "130|3000"],
    [50, "232|Carga Horária", "427|Máximo", "515|612.0"],
    [56, "232|Disciplinas", "427|Mínimo", "515|2.0"],
    [62, "232|Obrigatórias", "427|Sim", "654|2880", "694|2880"],
    [68, "232|Optativa", "427|Sim", "654|120"],
    [74, "232|Núcleo de Formação Humanística e", "427|Não", "654|120", "694|120"],
  ]);
  const miolo = pagina(2, [
    [100, "300|Núcleo de Formação Humanística e Complementar|242"],
    ...bloco(110, "GSI001", "Filosofia da Ciência", "Obrigatória", "1"),
    [130, "140|Pré-Requisitos:"],
    [136, "140|Carga Horária Vencida|100", "280|1695", "745|Bloco 01"],
    [150, "354|Atividades Complementares|134"],
    ...bloco(160, "ATCOM030", "Atividades Complementares 30h", "Optativa"),
    [190, "396|Seção Nova|50"],
    ...bloco(200, "XYZ001", "Disciplina Avulsa", "Optativa"),
  ]);
  const r = parsearCurriculoSie([cabecalho, miolo]);

  it("cabeçalho: versão com letra, rótulo vazio, limites e estrutura com núcleo", () => {
    expect(r.cabecalho).toMatchObject({
      versao: "2016-1C",
      anoInicio: 2016,
      semestreVersao: 1,
      revisaoVersao: "C",
      situacaoVersao: "ATIVA",
      dataInicio: null,
      qtdePeriodos: 8,
      cargaHorariaTotal: 3000,
      limites: { chMaxima: 612, chMinima: null, disciplinasMaximo: null, disciplinasMinimo: 2 },
    });
    expect(r.cabecalho.estrutura).toEqual([
      {
        natureza: "Obrigatórias",
        secao: "OBRIGATORIAS",
        primeiroNivel: true,
        chMinima: 2880,
        chMaxima: 2880,
      },
      {
        natureza: "Optativa",
        secao: "OPTATIVAS",
        primeiroNivel: true,
        chMinima: 120,
        chMaxima: null,
      },
      {
        natureza: "Núcleo de Formação Humanística e",
        secao: null,
        primeiroNivel: false,
        chMinima: 120,
        chMaxima: 120,
      },
    ]);
  });

  it("seção pelo título centralizado, núcleo nas obrigatórias e seção desconhecida de fora", () => {
    expect(r.componentes.map((c) => [c.codigo, c.secao, c.nucleo])).toEqual([
      ["GSI001", "OBRIGATORIAS", "Núcleo de Formação Humanística e Complementar"],
      ["ATCOM030", "ATIVIDADES_COMPLEMENTARES", null],
      ["XYZ001", "DESCONHECIDA", null],
    ]);
    expect(r.avisos).toEqual([
      'Página 2: seção "Seção Nova" desconhecida; as disciplinas dela ficam de fora.',
    ]);
  });

  it("a matriz fica só com a obrigatória, o limite e a exigência de horas", () => {
    const m = matrizDoCurriculo(r);
    expect(m.impedimentos).toEqual([]);
    expect(m.disciplinas.map((d) => [d.codigo, d.natureza, d.chVencidaMinima])).toEqual([
      ["GSI001", "OBRIGATORIA", 1695],
    ]);
    expect(m.chMaximaSemestre).toBe(612);
    expect(m.carga).toEqual({ total: 3000, optativas: 120, complementares: null });
  });
});

async function localizarPdf(): Promise<string | null> {
  const explicito = process.env.PDF_CURRICULO_SIE;
  if (explicito) return existsSync(explicito) ? explicito : null;
  const candidatos = [path.join("dados", "ufu", "facom", "fontes", "bsi-2022-2")];
  for (const dir of candidatos) {
    if (!existsSync(dir)) continue;
    const nomes = readdirSync(dir).filter(
      (f) => /(mostrarrelatorio|curriculo)/i.test(f) && f.toLowerCase().endsWith(".pdf"),
    );
    for (const nome of nomes) {
      const caminho = path.join(dir, nome);
      if (ehRelatorioCurriculoSie(await extrairItensPdf(readFileSync(caminho)))) return caminho;
    }
  }
  return null;
}

const arquivo = await localizarPdf();

describe.skipIf(!arquivo)("relatório SIE do BSI 2022-2", () => {
  let paginas: PaginaPdf[];
  let r: RelatorioCurriculo;
  let get: (codigo: string) => ComponenteCurriculo;

  beforeAll(async () => {
    paginas = await extrairItensPdf(readFileSync(arquivo!));
    r = parsearCurriculoSie(paginas);
    const porCodigo = new Map(r.componentes.map((x) => [x.codigo, x]));
    get = (codigo) => {
      const c = porCodigo.get(codigo);
      if (!c) throw new Error(`${codigo} não está no relatório`);
      return c;
    };
  }, 60_000);

  it("formato: reconhece o relatório e as 36 páginas", () => {
    expect(ehRelatorioCurriculoSie(paginas)).toBe(true);
    expect(paginas).toHaveLength(36);
  });

  it("cabeçalho", () => {
    const c = r.cabecalho;
    expect(c).toMatchObject({
      cursoCodigo: "115728BN",
      versao: "2022-2",
      anoInicio: 2022,
      semestreVersao: 2,
      situacaoVersao: "CORRENTE",
      qtdePeriodos: 8,
      periodosMinimo: 8,
      periodosMaximo: 12,
      cargaHorariaTotal: 3030,
      periodoBase: "Semestre",
    });
    expect(c.estrutura).toHaveLength(7);
    expect(c.estrutura).toContainEqual(
      expect.objectContaining({ natureza: "Obrigatórias", chMinima: 2145, chMaxima: 2145 }),
    );
  });

  it("contagens por seção, sem aviso de leitura", () => {
    const porSecao = (s: string) => r.componentes.filter((x) => x.secao === s).length;
    expect(r.componentes).toHaveLength(93);
    expect({
      OBRIGATORIAS: porSecao("OBRIGATORIAS"),
      OPTATIVAS: porSecao("OPTATIVAS"),
      ACE: porSecao("ACE"),
      PROJETO_GRADUACAO: porSecao("PROJETO_GRADUACAO"),
      ESTAGIO: porSecao("ESTAGIO"),
      SITUACAO_ACADEMICA: porSecao("SITUACAO_ACADEMICA"),
    }).toEqual({
      OBRIGATORIAS: 37,
      OPTATIVAS: 46,
      ACE: 3,
      PROJETO_GRADUACAO: 2,
      ESTAGIO: 1,
      SITUACAO_ACADEMICA: 4,
    });
    expect(r.avisos).toEqual([]);
  });

  it("integridade de todos os blocos", () => {
    for (const x of r.componentes) {
      expect(x.codigo.length, "código").toBeGreaterThan(0);
      expect(x.nome.length, `nome de ${x.codigo}`).toBeGreaterThan(0);
      expect(x.chTotal, `chTotal de ${x.codigo}`).not.toBeNull();
      expect(x.situacao, `situação de ${x.codigo}`).toBe("Ativa");
      expect(x.unidadeCodigo, `unidade de ${x.codigo}`).not.toBeNull();
      expect(x.unidadeNome, `unidade de ${x.codigo}`).not.toBeNull();
      if (x.tipo === "Optativa") expect(x.periodo, `período de ${x.codigo}`).toBeNull();
      else expect(x.periodo, `período de ${x.codigo}`).not.toBeNull();
    }
  });

  it("pré-requisitos e equivalências", () => {
    const pre = r.componentes.flatMap((x) => x.preRequisitos);
    const eq = r.componentes.flatMap((x) => x.equivalencias);
    expect(pre).toHaveLength(29);
    expect(pre.filter((p) => p.tipo === "Disciplinas")).toHaveLength(27);
    expect(eq).toHaveLength(272);
    expect(eq.every((e) => e.bloco !== null && e.codigo !== null)).toBe(true);
    expect(
      r.componentes.every((x) => new Set(x.preRequisitos.map((p) => p.bloco)).size <= 1),
    ).toBe(true);
  });

  it("fatos que o relatório resolve", () => {
    expect(get("FACOM32303").periodo).toBe(3);
    expect(get("FACOM32303").preRequisitos).toEqual([]);
    expect(get("FACOM39059")).toMatchObject({ chTeorica: 60, chPratica: 0, chTotal: 60 });
    expect(get("FACOM32703").preRequisitos).toContainEqual(
      expect.objectContaining({ tipo: "Carga Horária Vencida", valor: 1695 }),
    );
    expect(get("FACOM32801").preRequisitos).toContainEqual(
      expect.objectContaining({ tipo: "Períodos Vencidos", valor: 4 }),
    );
    expect(get("FACED39020").nome).toBe("Língua Brasileira de Sinais - Libras II");
  });

  it("campos de um bloco completo (FACOM32304)", () => {
    const bd2 = get("FACOM32304");
    expect(bd2).toMatchObject({
      nome: "Banco de Dados II",
      periodo: 5,
      chTeorica: 30,
      chPratica: 30,
      chTotal: 60,
      unidadeNome: "Faculdade de Computação",
      tipoNota: "Numérica/60/75",
    });
    expect(new Set(bd2.preRequisitos.map((p) => p.bloco)).size).toBe(1);
    expect(bd2.preRequisitos.map((p) => p.codigo).sort()).toEqual(["FACOM32401", "FACOM32402"]);
    expect(get("FACOM32801").tipoNota).toBe("Conceito/Aprovado sem nota/75");
  });

  it("bloco que atravessa a virada de página", () => {
    expect(r.componentes.some((x) => x.paginas.length > 1)).toBe(true);
    const calculo = get("FAMAT39214");
    expect(calculo.equivalencias).toHaveLength(15);
    expect(new Set(calculo.equivalencias.map((e) => e.bloco)).size).toBe(9);
    expect(
      calculo.equivalencias
        .filter((e) => e.bloco === "Bloco 01")
        .map((e) => e.codigo)
        .sort(),
    ).toEqual(["FAMAT39121", "FAMAT39215"]);
  });
});

const PASTA_RELATORIOS =
  process.env.PASTA_RELATORIOS_SIE ?? path.join("dados", "ufu", "facom", "fontes", "relatorios");

interface FatosDoRelatorio {
  arquivo: string;
  paginas: number;
  cursoCodigo: string;
  versao: string;
  revisaoVersao: string | null;
  cargaHorariaTotal: number;
  limites: { chMaxima: number | null; disciplinasMinimo: number | null };
  secoes: Partial<Record<ComponenteCurriculo["secao"], number>>;
  carga: { optativas: number; complementares: number };
  naturezas: Record<string, number>;
  chVencida: string[];
  avisosDaMatriz: string[];
}

const RELATORIOS_CURRICULO: FatosDoRelatorio[] = [
  {
    arquivo: "currículo BCC 2012.pdf",
    paginas: 34,
    cursoCodigo: "1452BI",
    versao: "2012-1B",
    revisaoVersao: "B",
    cargaHorariaTotal: 3300,
    limites: { chMaxima: 612, disciplinasMinimo: 2 },
    secoes: {
      OBRIGATORIAS: 45,
      OPTATIVAS: 39,
      ATIVIDADES_COMPLEMENTARES: 1,
      COMPLEMENTACAO_ESTUDOS: 5,
      SITUACAO_ACADEMICA: 4,
    },
    carga: { optativas: 180, complementares: 90 },
    naturezas: { OBRIGATORIA: 44, ESTAGIO: 1, OPTATIVA: 39 },
    chVencida: [],
    avisosDaMatriz: ["O relatório chama a versão de 2012-1B; a matriz usa 2012-1."],
  },
  {
    arquivo: "currículo BCC 2023-1.pdf",
    paginas: 28,
    cursoCodigo: "1452BI",
    versao: "2023-1",
    revisaoVersao: null,
    cargaHorariaTotal: 3410,
    limites: { chMaxima: 612, disciplinasMinimo: null },
    secoes: {
      OBRIGATORIAS: 43,
      OPTATIVAS: 24,
      ESTAGIO: 1,
      ACE: 3,
      PROJETO_GRADUACAO: 1,
      COMPLEMENTACAO_ESTUDOS: 1,
      SITUACAO_ACADEMICA: 4,
    },
    carga: { optativas: 120, complementares: 70 },
    naturezas: { OBRIGATORIA: 43, OPTATIVA: 24, ESTAGIO: 1, ACE: 3, PROJETO: 1 },
    chVencida: ["FACOM31704=1800"],
    avisosDaMatriz: [],
  },
  {
    arquivo: "currículo BSI 2016.pdf",
    paginas: 41,
    cursoCodigo: "115728BN",
    versao: "2016-1C",
    revisaoVersao: "C",
    cargaHorariaTotal: 3000,
    limites: { chMaxima: 612, disciplinasMinimo: 2 },
    secoes: {
      OBRIGATORIAS: 40,
      ESTAGIO: 1,
      OPTATIVAS: 51,
      ATIVIDADES_COMPLEMENTARES: 4,
      COMPLEMENTACAO_ESTUDOS: 2,
      SITUACAO_ACADEMICA: 4,
    },
    carga: { optativas: 120, complementares: 100 },
    naturezas: { OBRIGATORIA: 40, ESTAGIO: 1, OPTATIVA: 51 },
    chVencida: [],
    avisosDaMatriz: [
      "O relatório chama a versão de 2016-1C; a matriz usa 2016-1.",
      "A carga horária total do cabeçalho (3000 h) difere da soma da estrutura curricular (3150 h).",
    ],
  },
  {
    arquivo: "currículo BSI 2022-2.pdf",
    paginas: 37,
    cursoCodigo: "115728BN",
    versao: "2022-2",
    revisaoVersao: null,
    cargaHorariaTotal: 3030,
    limites: { chMaxima: null, disciplinasMinimo: 2 },
    secoes: {
      OBRIGATORIAS: 37,
      OPTATIVAS: 46,
      ACE: 3,
      PROJETO_GRADUACAO: 2,
      ESTAGIO: 1,
      SITUACAO_ACADEMICA: 4,
    },
    carga: { optativas: 120, complementares: 60 },
    naturezas: { OBRIGATORIA: 37, OPTATIVA: 46, ACE: 3, PROJETO: 2, ESTAGIO: 1 },
    chVencida: ["FACOM32703=1695"],
    avisosDaMatriz: [],
  },
  {
    arquivo: "currículo BSI MC 2016.pdf",
    paginas: 32,
    cursoCodigo: "1137717BI",
    versao: "2016-1B",
    revisaoVersao: "B",
    cargaHorariaTotal: 3230,
    limites: { chMaxima: 612, disciplinasMinimo: 2 },
    secoes: { OBRIGATORIAS: 41, OPTATIVAS: 39, COMPLEMENTACAO_ESTUDOS: 9, SITUACAO_ACADEMICA: 4 },
    carga: { optativas: 120, complementares: 160 },
    naturezas: { OBRIGATORIA: 40, ESTAGIO: 1, OPTATIVA: 39 },
    chVencida: [],
    avisosDaMatriz: ["O relatório chama a versão de 2016-1B; a matriz usa 2016-1."],
  },
  {
    arquivo: "currículo BSI MC 2022.pdf",
    paginas: 29,
    cursoCodigo: "1137717BI",
    versao: "2022-2",
    revisaoVersao: null,
    cargaHorariaTotal: 3250,
    limites: { chMaxima: 612, disciplinasMinimo: null },
    secoes: {
      OBRIGATORIAS: 40,
      OPTATIVAS: 36,
      ACE: 3,
      PROJETO_GRADUACAO: 2,
      ESTAGIO: 1,
      SITUACAO_ACADEMICA: 1,
    },
    carga: { optativas: 120, complementares: 65 },
    naturezas: { OBRIGATORIA: 40, OPTATIVA: 36, ACE: 3, PROJETO: 2, ESTAGIO: 1 },
    chVencida: ["FACOM33605=1200", "FACOM33701=1485"],
    avisosDaMatriz: [],
  },
];

describe.each(RELATORIOS_CURRICULO)("relatório de currículo: $arquivo", (f) => {
  const caminho = path.join(PASTA_RELATORIOS, f.arquivo);
  let paginas: PaginaPdf[];
  let r: RelatorioCurriculo;

  beforeAll(async () => {
    if (!existsSync(caminho)) return;
    paginas = await extrairItensPdf(readFileSync(caminho));
    r = parsearCurriculoSie(paginas);
  }, 60_000);

  it.skipIf(!existsSync(caminho))("cabeçalho, seções e matriz", () => {
    expect(ehRelatorioCurriculoSie(paginas)).toBe(true);
    expect(paginas).toHaveLength(f.paginas);
    expect(r.cabecalho).toMatchObject({
      cursoCodigo: f.cursoCodigo,
      versao: f.versao,
      anoInicio: Number(f.versao.slice(0, 4)),
      revisaoVersao: f.revisaoVersao,
      qtdePeriodos: 8,
      cargaHorariaTotal: f.cargaHorariaTotal,
      limites: f.limites,
    });
    expect(r.avisos).toEqual([]);

    const porSecao: Record<string, number> = {};
    for (const c of r.componentes) porSecao[c.secao] = (porSecao[c.secao] ?? 0) + 1;
    expect(porSecao).toEqual(f.secoes);

    const m = matrizDoCurriculo(r);
    expect(m.impedimentos).toEqual([]);
    expect(m.avisos).toEqual(f.avisosDaMatriz);
    expect(m.carga).toEqual({ total: f.cargaHorariaTotal, ...f.carga });
    expect(m.chMaximaSemestre).toBe(f.limites.chMaxima);
    const naturezas: Record<string, number> = {};
    for (const d of m.disciplinas) naturezas[d.natureza] = (naturezas[d.natureza] ?? 0) + 1;
    expect(naturezas).toEqual(f.naturezas);
    expect(
      m.disciplinas
        .filter((d) => d.chVencidaMinima !== null)
        .map((d) => `${d.codigo}=${d.chVencidaMinima}`)
        .sort(),
    ).toEqual(f.chVencida);
  });
});

const BSI_2016 = path.join(PASTA_RELATORIOS, "currículo BSI 2016.pdf");

describe.skipIf(!existsSync(BSI_2016))("núcleos do BSI 2016-1C", () => {
  it("as obrigatórias levam o núcleo e as atividades complementares ficam de fora", async () => {
    const r = parsearCurriculoSie(await extrairItensPdf(readFileSync(BSI_2016)));
    const nucleos: Record<string, number> = {};
    for (const c of r.componentes) if (c.nucleo) nucleos[c.nucleo] = (nucleos[c.nucleo] ?? 0) + 1;
    expect(nucleos).toEqual({
      "Núcleo de Formação Básica": 22,
      "Núcleo de Formação Tecnológica": 10,
      "Núcleo de Formação Humanística e Complementar": 3,
      "Núcleo de Formação Gerencial": 5,
    });
    expect(
      r.componentes.filter((c) => c.secao === "ATIVIDADES_COMPLEMENTARES").map((c) => c.codigo),
    ).toEqual(["ATCOM030", "ATCOM060", "ATCOM090", "ATCOM120"]);
    expect(r.cabecalho.dataInicio).toBeNull();
  }, 60_000);
});
