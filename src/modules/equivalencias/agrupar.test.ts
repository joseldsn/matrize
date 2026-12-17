import { describe, expect, it } from "vitest";

import { conjuntoDe } from "@/modules/importacao-sie/equivalencias";

import {
  agruparEquivalencias,
  blocoJaDecidido,
  casaComBusca,
  gruposSoInformativas,
  informativaCasaComBusca,
  montarLista,
  type EquivalenciaDaLista,
  type GrupoDaLista,
  type InformativaAgrupavel,
} from "./agrupar";
import { compararMatrizes } from "./seletor";
import {
  chipsDaLista,
  contagemDaLista,
  contextoDaOrigem,
  cursoECurriculo,
  descreverInformativa,
  descreverLado,
  lerFiltroDaLista,
  motivoDaInformativa,
  precisaCumprir,
  ROTULO_PRECISA_CUMPRIR,
  rotuloDasInformativas,
  semEquivalenciaNaBusca,
  textoDaListaVazia,
  textoJuntoCom,
  type DisciplinaDaLinha,
  type MatrizDaLinha,
} from "./visao";

const sp = (t: string | null | undefined) => t?.replace(/ /g, " ");

const bcc23: MatrizDaLinha = { id: "bcc-2023-1", nome: "BCC 2023-1", anoInicio: 2023, cursoNome: "Ciência da Computação" };
const bcc12: MatrizDaLinha = { id: "bcc-2012-1", nome: "BCC 2012-1", anoInicio: 2012, cursoNome: "Ciência da Computação" };
const bsi22: MatrizDaLinha = { id: "bsi-2022-2", nome: "BSI 2022-2", anoInicio: 2022, cursoNome: "Sistemas de Informação" };
const bsi16: MatrizDaLinha = { id: "bsi-2016-1", nome: "BSI 2016-1", anoInicio: 2016, cursoNome: "Sistemas de Informação" };

const disc = (m: MatrizDaLinha, codigo: string, nome: string, horas: number, periodo: number, optativa = false): DisciplinaDaLinha => ({
  id: `${m.id}/${codigo}`,
  codigo,
  nome,
  horas,
  periodo,
  optativa,
});

const facom32101 = disc(bsi22, "FACOM32101", "Informática e Sociedade", 30, 1);
const facom32102 = disc(bsi22, "FACOM32102", "Algoritmos e Programação I", 60, 1);
const facom32104 = disc(bsi22, "FACOM32104", "Introdução aos Sistemas de Informação", 30, 1);
const facom32201 = disc(bsi22, "FACOM32201", "Algoritmos e Programação II", 60, 2);
const facom32302 = disc(bsi22, "FACOM32302", "Estrutura de Dados I", 60, 3);
const facom32304 = disc(bsi22, "FACOM32304", "Banco de Dados II", 60, 5);
const facom32401 = disc(bsi22, "FACOM32401", "Banco de Dados I", 60, 4);
const facom39045 = disc(bsi22, "FACOM39045", "Análise de Algoritmos", 60, 9, true);
const famat39505 = disc(bsi22, "FAMAT39505", "Estatística", 60, 5);
const gsi002 = disc(bsi16, "GSI002", "Introdução à Programação de Computadores", 60, 1);
const gsi003 = disc(bsi16, "GSI003", "Introdução aos Sistemas de Informação", 60, 1);
const gsi004 = disc(bsi16, "GSI004", "Programação Funcional", 60, 1);
const gsi006 = disc(bsi16, "GSI006", "Estrutura de Dados 1", 90, 2);
const gsi009 = disc(bsi16, "GSI009", "Profissão em Sistemas de Informação", 30, 2);
const gsi010 = disc(bsi16, "GSI010", "Programação Lógica", 60, 2);
const gsi017 = disc(bsi16, "GSI017", "Estatística", 60, 4);
const gsi041 = disc(bsi16, "GSI041", "Análise de Algoritmos", 60, 9, true);
const gbc014 = disc(bcc12, "GBC014", "Programação Procedimental", 90, 1);
const gbc015 = disc(bcc12, "GBC015", "Introdução à Ciência da Computação", 30, 1);
const gbc021 = disc(bcc12, "GBC021", "Profissão em Computação e Informática", 30, 2);
const gbc043de12 = disc(bcc12, "GBC043", "Sistemas de Banco de Dados", 90, 4);
const gbc043de23 = disc(bcc23, "GBC043", "Sistemas de Banco de Dados", 90, 4);
const facom31102 = disc(bcc23, "FACOM31102", "Introdução à Ciência da Computação", 30, 1);
const facom31103 = disc(bcc23, "FACOM31103", "Programação Procedimental", 90, 1);

type Registro = EquivalenciaDaLista;

const eq = (
  id: string,
  [curriculoPrecisa, ...precisa]: [MatrizDaLinha, ...DisciplinaDaLinha[]],
  [curriculoAproveitado, ...aproveitado]: [MatrizDaLinha, ...DisciplinaDaLinha[]],
  extra: Partial<Registro> = {},
): Registro => ({ id, status: "APROVADA", ativa: true, precisa, curriculoPrecisa, aproveitado, curriculoAproveitado, ...extra });

const r = {
  facom32101PorGsi009: eq("FACOM32101>GSI009", [bsi22, facom32101], [bsi16, gsi009]),
  facom32101PorGsi003: eq("FACOM32101>GSI003", [bsi22, facom32101], [bsi16, gsi003]),
  facom32101PorGbc021: eq("FACOM32101>GBC021", [bsi22, facom32101], [bcc12, gbc021]),
  duasOrigens: eq("FACOM32101+FACOM32104>GSI003", [bsi22, facom32101, facom32104], [bsi16, gsi003]),
  facom32104PorFacom31102: eq("FACOM32104>FACOM31102", [bsi22, facom32104], [bcc23, facom31102]),
  facom32104PorGbc015: eq("FACOM32104>GBC015", [bsi22, facom32104], [bcc12, gbc015]),
  facom32102PorGsi002: eq("FACOM32102>GSI002", [bsi22, facom32102], [bsi16, gsi002]),
  facom32102PorGbc014: eq("FACOM32102>GBC014", [bsi22, facom32102], [bcc12, gbc014]),
  facom32102PorFacom31103: eq("FACOM32102>FACOM31103", [bsi22, facom32102], [bcc23, facom31103]),
  gbc043de12: eq("GBC043(2012)>FACOM32304+FACOM32401", [bcc12, gbc043de12], [bsi22, facom32304, facom32401]),
  gbc043de23: eq("GBC043(2023)>FACOM32304+FACOM32401", [bcc23, gbc043de23], [bsi22, facom32304, facom32401]),
  gsi003PorDuas: eq("GSI003>FACOM32101+FACOM32104", [bsi16, gsi003], [bsi22, facom32101, facom32104]),
  gsi006PorDuas: eq("GSI006>FACOM32201+FACOM32302", [bsi16, gsi006], [bsi22, facom32201, facom32302]),
  gsi017PorFamat39505: eq("GSI017>FAMAT39505", [bsi16, gsi017], [bsi22, famat39505]),
  gsi041PorFacom39045: eq("GSI041>FACOM39045", [bsi16, gsi041], [bsi22, facom39045]),
};

const todas: Registro[] = [
  r.gsi041PorFacom39045,
  r.duasOrigens,
  r.facom32104PorGbc015,
  r.gbc043de12,
  r.facom32101PorGsi009,
  r.gsi003PorDuas,
  r.facom32102PorFacom31103,
  r.gsi006PorDuas,
  r.facom32101PorGbc021,
  r.gbc043de23,
  r.facom32104PorFacom31102,
  r.facom32102PorGsi002,
  r.facom32101PorGsi003,
  r.gsi017PorFamat39505,
  r.facom32102PorGbc014,
];

const inf = (
  id: string,
  origem: DisciplinaDaLinha,
  matriz: MatrizDaLinha,
  itens: Array<[string, string]>,
  motivo: InformativaAgrupavel["motivo"],
  campus: string | null = null,
  banco: readonly Registro[] = todas,
): InformativaAgrupavel => {
  const daOrigem = banco.filter((e) => e.precisa.some((d) => d.id === origem.id));
  return {
    id,
    conjunto: conjuntoDe(itens.map(([codigo]) => codigo)),
    motivo,
    campus,
    itens: itens.map(([codigo, nome]) => ({ codigo, nome })),
    origem,
    matriz,
    temEquivalencia: daOrigem.length > 0,
    decididos: daOrigem.map((e) => e.aproveitado.flatMap((d) => (d.codigo ? [d.codigo] : []))),
  };
};

const informativas: InformativaAgrupavel[] = [
  inf("i1", gsi017, bsi16, [["GSI517", "Estatística"]], "OUTRO_CAMPUS", "Monte Carmelo"),
  inf("i2", gsi017, bsi16, [["GCC014", "Estatística"]], "SEM_MATRIZ"),
  inf("i3", facom32102, bsi22, [["GSI502", "Introdução à Programação de Computadores"]], "OUTRO_CAMPUS", "Monte Carmelo"),
  inf("i4", facom32102, bsi22, [["FACOM33101", "Algoritmos e Programação I"]], "OUTRO_CAMPUS", "Monte Carmelo"),
  inf("i5", gsi010, bsi16, [["FACOM39011", "Programação Lógica"]], "OUTRO_CAMPUS", "Monte Carmelo"),
  inf("i6", gsi004, bsi16, [["FACOM39506", "Programação Funcional"]], "OUTRO_CAMPUS", "Monte Carmelo"),
];

const codigos = (gs: ReadonlyArray<{ origem: DisciplinaDaLinha; matriz: MatrizDaLinha }>) =>
  gs.map((g) => `${g.origem.codigo} (${g.matriz.nome})`);
const linhasDe = (gs: GrupoDaLista<Registro, InformativaAgrupavel>[], codigo: string) => gs.find((g) => g.origem.codigo === codigo)!.linhas;
const grupoDe = <G extends { origem: DisciplinaDaLinha }>(gs: readonly G[], codigo: string) => gs.find((g) => g.origem.codigo === codigo);
const ids = (xs: readonly { id: string }[]) => xs.map((x) => x.id);

describe("lista agrupada: ordem dos grupos", () => {
  it("um grupo por disciplina de origem, na ordem das matrizes do seletor, do período e do código", () => {
    expect(codigos(agruparEquivalencias(todas, []))).toEqual([
      "GBC043 (BCC 2023-1)",
      "GBC043 (BCC 2012-1)",
      "FACOM32101 (BSI 2022-2)",
      "FACOM32102 (BSI 2022-2)",
      "FACOM32104 (BSI 2022-2)",
      "GSI003 (BSI 2016-1)",
      "GSI006 (BSI 2016-1)",
      "GSI017 (BSI 2016-1)",
      "GSI041 (BSI 2016-1)",
    ]);
  });

  it("o código se repete entre matrizes: o grupo é pelo id da disciplina", () => {
    const grupos = agruparEquivalencias([r.gbc043de12, r.gbc043de23], []);
    expect(grupos.map((g) => g.chave)).toEqual(["bcc-2023-1/GBC043", "bcc-2012-1/GBC043"]);
    expect(grupos.map((g) => g.linhas.map((l) => l.equivalencia.id))).toEqual([
      ["GBC043(2023)>FACOM32304+FACOM32401"],
      ["GBC043(2012)>FACOM32304+FACOM32401"],
    ]);
  });

  it("o seletor e a lista usam o mesmo comparador de matrizes: curso, a mais nova e o nome", () => {
    expect([bsi16, bcc12, bsi22, bcc23].sort(compararMatrizes).map((m) => m.nome)).toEqual([
      "BCC 2023-1",
      "BCC 2012-1",
      "BSI 2022-2",
      "BSI 2016-1",
    ]);
    const mesmoAno = { id: "x", nome: "SI 2022", anoInicio: 2022, cursoNome: "Sistemas de Informação" };
    expect([mesmoAno, bsi22].sort(compararMatrizes).map((m) => m.nome)).toEqual(["BSI 2022-2", "SI 2022"]);
  });

  it("o cabeçalho do grupo diz o curso, o currículo e o período", () => {
    expect(sp(contextoDaOrigem(facom32101, bsi22))).toBe("Sistemas de Informação, currículo 2022-2 · 1º período");
    expect(sp(contextoDaOrigem(gsi041, bsi16))).toBe("Sistemas de Informação, currículo 2016-1 · Optativa");
    expect(cursoECurriculo(bcc12)).toBe("Ciência da Computação, currículo 2012-1");
    expect(cursoECurriculo({ ...bcc12, nome: "CC 2020" })).toBe("Ciência da Computação, CC 2020");
    expect(cursoECurriculo(null)).toBeNull();
  });

  it("no celular, sem a coluna, cada linha começa com as palavras do cabeçalho do desktop", () => {
    expect(ROTULO_PRECISA_CUMPRIR).toBe("Precisa cumprir");
    expect(precisaCumprir(descreverLado(r.facom32102PorGsi002.aproveitado))).toBe(
      "Precisa cumprir GSI002 Introdução à Programação de Computadores",
    );
    expect(precisaCumprir(descreverLado(r.gbc043de12.aproveitado))).toBe("Precisa cumprir FACOM32304 + FACOM32401");
    expect(precisaCumprir(descreverInformativa(informativas[5]!.itens))).toBe("Precisa cumprir FACOM39506 Programação Funcional");
  });
});

describe("lista agrupada: optativa no fim", () => {
  it("a optativa vai para o fim da matriz, depois do último período", () => {
    const grupos = agruparEquivalencias([r.gsi041PorFacom39045, r.gsi017PorFamat39505, r.gsi006PorDuas, r.gsi003PorDuas], []);
    expect(grupos.map((g) => g.origem.codigo)).toEqual(["GSI003", "GSI006", "GSI017", "GSI041"]);
  });

  it("mesmo com período recomendado menor, a optativa fica no fim", () => {
    const cedo = eq("GSI041(1º)>FACOM39045", [bsi16, { ...gsi041, periodo: 1 }], [bsi22, facom39045]);
    const sem = eq(
      "GSI041(0)>FACOM39045",
      [bsi16, { ...gsi041, id: "sem-periodo", codigo: "GSI000", periodo: 0, optativa: false }],
      [bsi22, facom39045],
    );
    expect(agruparEquivalencias([cedo, r.gsi017PorFamat39505, sem], []).map((g) => g.origem.codigo)).toEqual([
      "GSI017",
      "GSI000",
      "GSI041",
    ]);
  });
});

describe("lista agrupada: alternativas e compostas", () => {
  it("as alternativas ficam embaixo da disciplina, uma linha por registro", () => {
    const linhas = linhasDe(agruparEquivalencias(todas, []), "FACOM32102");
    expect(linhas.map((l) => descreverLado(l.equivalencia.aproveitado))).toEqual([
      "FACOM31103 Programação Procedimental",
      "GBC014 Programação Procedimental",
      "GSI002 Introdução à Programação de Computadores",
    ]);
    expect(linhas.map((l) => cursoECurriculo(l.equivalencia.curriculoAproveitado))).toEqual([
      "Ciência da Computação, currículo 2023-1",
      "Ciência da Computação, currículo 2012-1",
      "Sistemas de Informação, currículo 2016-1",
    ]);
    expect(linhas.every((l) => l.juntoCom.length === 0)).toBe(true);
  });

  it("a inativa (com o filtro Inativas) vem depois das ativas do grupo", () => {
    const inativa = { ...r.facom32102PorFacom31103, ativa: false };
    const linhas = linhasDe(agruparEquivalencias([inativa, r.facom32102PorGsi002, r.facom32102PorGbc014], []), "FACOM32102");
    expect(linhas.map((l) => l.equivalencia.id)).toEqual(["FACOM32102>GBC014", "FACOM32102>GSI002", "FACOM32102>FACOM31103"]);
  });

  it("a composta aparece inteira, numa linha só", () => {
    const grupos = agruparEquivalencias([r.gbc043de12, r.gsi006PorDuas, r.gsi003PorDuas], []);
    expect(grupos.map((g) => [g.origem.codigo, g.linhas.map((l) => descreverLado(l.equivalencia.aproveitado))])).toEqual([
      ["GBC043", ["FACOM32304 + FACOM32401"]],
      ["GSI003", ["FACOM32101 + FACOM32104"]],
      ["GSI006", ["FACOM32201 + FACOM32302"]],
    ]);
  });

  it("a composta de duas origens aparece nos dois grupos, com junto com, e conta uma vez nos chips", () => {
    const grupos = agruparEquivalencias(todas, []);
    const de32101 = linhasDe(grupos, "FACOM32101");
    const de32104 = linhasDe(grupos, "FACOM32104");
    expect(de32101.map((l) => l.equivalencia.id)).toEqual([
      "FACOM32101>GBC021",
      "FACOM32101>GSI003",
      "FACOM32101>GSI009",
      "FACOM32101+FACOM32104>GSI003",
    ]);
    expect(de32104.map((l) => l.equivalencia.id)).toEqual(["FACOM32104>FACOM31102", "FACOM32104>GBC015", "FACOM32101+FACOM32104>GSI003"]);
    expect(textoJuntoCom(de32101.at(-1)!.juntoCom)).toBe("Para aproveitar junto com FACOM32104");
    expect(textoJuntoCom(de32104.at(-1)!.juntoCom)).toBe("Para aproveitar junto com FACOM32101");
    expect(textoJuntoCom(de32101[0]!.juntoCom)).toBeNull();
    expect(grupos.flatMap((g) => g.linhas)).toHaveLength(16);
    const contagem = contagemDaLista(todas, 0);
    expect(contagem.todas).toBe(15);
    expect(contagem.aprovadas).toBe(15);
  });

  it("com o chip de status, o grupo mostra só as linhas dele e some sem nenhuma", () => {
    const emAnalise = { ...r.facom32101PorGsi009, status: "EM_ANALISE" as const };
    const lista = [emAnalise, r.facom32101PorGsi003, r.duasOrigens].filter((e) => e.status === "EM_ANALISE");
    const grupos = agruparEquivalencias(lista, []);
    expect(grupos.map((g) => [g.origem.codigo, g.linhas.map((l) => l.equivalencia.id)])).toEqual([["FACOM32101", ["FACOM32101>GSI009"]]]);
  });
});

describe("lista agrupada: informativas", () => {
  it("entram recolhidas no grupo da disciplina, as de outro campus por último", () => {
    const grupos = agruparEquivalencias(todas, informativas);
    const gsi017Grupo = grupos.find((g) => g.origem.codigo === "GSI017")!;
    expect(gsi017Grupo.informativas.map((i) => [descreverInformativa(i.itens), motivoDaInformativa(i.motivo, i.campus)])).toEqual([
      ["GCC014 Estatística", "Sem matriz cadastrada"],
      ["GSI517 Estatística", "Outro campus (Monte Carmelo)"],
    ]);
    expect(rotuloDasInformativas(gsi017Grupo.informativas.length)).toBe("Outras do currículo, só informativas (2)");
    expect(gsi017Grupo.informativasAbertas).toBe(false);
    const facom32102Grupo = grupos.find((g) => g.origem.codigo === "FACOM32102")!;
    expect(facom32102Grupo.informativas.map((i) => descreverInformativa(i.itens))).toEqual([
      "FACOM33101 Algoritmos e Programação I",
      "GSI502 Introdução à Programação de Computadores",
    ]);
    expect(grupos.filter((g) => g.informativas.length === 0)).toHaveLength(7);
  });

  it("a disciplina que só tem informativas não vira grupo da lista: aparece pelo chip Só informativas", () => {
    const grupos = agruparEquivalencias(todas, informativas);
    expect(grupos.some((g) => ["GSI004", "GSI010"].includes(g.origem.codigo))).toBe(false);
    const so = gruposSoInformativas(informativas);
    expect(codigos(so)).toEqual(["GSI004 (BSI 2016-1)", "GSI010 (BSI 2016-1)"]);
    expect(so.every((g) => g.linhas.length === 0 && g.informativasAbertas)).toBe(true);
    expect(so.map((g) => g.informativas.map((i) => descreverInformativa(i.itens)))).toEqual([
      ["FACOM39506 Programação Funcional"],
      ["FACOM39011 Programação Lógica"],
    ]);
    const contagem = contagemDaLista(todas, so.length);
    expect(contagem["so-informativas"]).toBe(2);
    expect(chipsDaLista(contagem, "todas")).toEqual(["todas", "aprovadas", "so-informativas"]);
    expect(chipsDaLista(contagemDaLista(todas, 0), "todas")).toEqual(["todas", "aprovadas"]);
    expect(chipsDaLista(contagemDaLista(todas, 0), "so-informativas")).toEqual(["todas", "aprovadas", "so-informativas"]);
  });

  it("Só informativas é da disciplina: não depende do chip de status", () => {
    const emAnalise = montarLista(todas, informativas, { filtro: "em-analise" });
    expect(emAnalise.grupos).toEqual([]);
    expect(emAnalise.soInformativas).toBe(2);
    expect(codigos(montarLista(todas, informativas, { filtro: "so-informativas" }).grupos)).toEqual([
      "GSI004 (BSI 2016-1)",
      "GSI010 (BSI 2016-1)",
    ]);
  });

  it("Só informativas não depende de Inativas: a GSI017 com a única equivalência inativa", () => {
    const inativa = { ...r.gsi017PorFamat39505, ativa: false };
    const banco = todas.map((e) => (e === r.gsi017PorFamat39505 ? inativa : e));
    const daGsi017 = [
      inf("i1", gsi017, bsi16, [["GSI517", "Estatística"]], "OUTRO_CAMPUS", "Monte Carmelo", banco),
      inf("i2", gsi017, bsi16, [["GCC014", "Estatística"]], "SEM_MATRIZ", null, banco),
    ];
    const ativas = banco.filter((e) => e.ativa);
    const desligado = montarLista(ativas, daGsi017, { filtro: "todas" });
    expect(grupoDe(desligado.grupos, "GSI017")).toBeUndefined();
    expect(desligado.soInformativas).toBe(0);
    expect(montarLista(ativas, daGsi017, { filtro: "so-informativas" }).grupos).toEqual([]);
    const ligado = montarLista(banco, daGsi017, { filtro: "todas" });
    const grupo = grupoDe(ligado.grupos, "GSI017")!;
    expect(grupo.linhas.map((l) => [l.equivalencia.id, l.equivalencia.ativa])).toEqual([["GSI017>FAMAT39505", false]]);
    expect(grupo.informativasAbertas).toBe(false);
    expect(ids(grupo.informativas)).toEqual(["i2", "i1"]);
    expect(ligado.soInformativas).toBe(0);
  });

  it("bloco já decidido: some a informativa igual ao outro lado de uma equivalência da origem, em qualquer status", () => {
    const rejeitada = eq("GSI006>FACOM32201", [bsi16, gsi006], [bsi22, facom32201], { status: "REJEITADA" });
    const banco = [...todas, rejeitada];
    const daGsi006 = [
      inf(
        "i7",
        gsi006,
        bsi16,
        [
          ["FACOM32302", "Estrutura de Dados I"],
          ["FACOM32201", "Algoritmos e Programação II"],
        ],
        "MATRIZES_DIFERENTES",
        null,
        banco,
      ),
      inf("i8", gsi006, bsi16, [["FACOM32201", "Algoritmos e Programação II"]], "OUTRO_CAMPUS", "Monte Carmelo", banco),
      inf("i9", gsi006, bsi16, [["FACOM32302", "Estrutura de Dados I"]], "OUTRO_CAMPUS", "Monte Carmelo", banco),
    ];
    expect(daGsi006.map((i) => [i.conjunto, blocoJaDecidido(i)])).toEqual([
      ["FACOM32201+FACOM32302", true],
      ["FACOM32201", true],
      ["FACOM32302", false],
    ]);
    expect(blocoJaDecidido({ conjunto: "FACOM32201+FACOM32302", decididos: [[" facom32302 ", "FACOM32201"]] })).toBe(true);
    expect(blocoJaDecidido({ conjunto: "GSI517", decididos: [] })).toBe(false);
    const grupo = grupoDe(montarLista(banco, daGsi006, { filtro: "todas" }).grupos, "GSI006")!;
    expect(ids(grupo.informativas)).toEqual(["i9"]);
    expect(rotuloDasInformativas(grupo.informativas.length)).toBe("Outras do currículo, só informativas (1)");
  });

  it("o motivo de cada informativa", () => {
    expect(motivoDaInformativa("SEM_MATRIZ", null)).toBe("Sem matriz cadastrada");
    expect(motivoDaInformativa("OUTRO_CAMPUS", " Monte Carmelo ")).toBe("Outro campus (Monte Carmelo)");
    expect(motivoDaInformativa("OUTRO_CAMPUS", null)).toBe("Outro campus");
    expect(motivoDaInformativa("MATRIZES_DIFERENTES", null)).toBe("Em matrizes diferentes");
    expect(motivoDaInformativa("ORIGEM_EM_RASCUNHO", null)).toBe("Matriz em rascunho: vira equivalência ao publicar");
    expect(
      descreverInformativa([
        { codigo: "FACOM32101", nome: "Informática e Sociedade" },
        { codigo: "FACOM32104", nome: "Introdução aos Sistemas de Informação" },
      ]),
    ).toBe("FACOM32101 Informática e Sociedade + FACOM32104 Introdução aos Sistemas de Informação");
  });

  it("lê o chip do endereço, com o link do início e o filtro antigo", () => {
    expect(lerFiltroDaLista("so-informativas")).toBe("so-informativas");
    expect(lerFiltroDaLista("em-analise")).toBe("em-analise");
    expect(lerFiltroDaLista("EM_ANALISE")).toBe("em-analise");
    expect(lerFiltroDaLista("outro")).toBe("todas");
    expect(lerFiltroDaLista(undefined)).toBe("todas");
  });
});

describe("lista agrupada: busca", () => {
  it("a regra da busca do service: um trecho, sem diferença de maiúsculas, com o acento (o ILIKE)", () => {
    expect(casaComBusca(["GSI017", "Estatística"], " gsi01 ")).toBe(true);
    expect(casaComBusca(["Programação Lógica"], "LÓGICA")).toBe(true);
    expect(casaComBusca(["Programação Lógica"], "logica")).toBe(false);
    expect(casaComBusca([], "GSI")).toBe(false);
    expect(casaComBusca(["GSI017"], "  ")).toBe(true);
    expect(casaComBusca(["GSI017"], undefined)).toBe(true);
    const gcc014 = informativas[1]!;
    expect(informativaCasaComBusca(gcc014, "gcc014")).toBe(true);
    expect(informativaCasaComBusca(gcc014, "estatís")).toBe(true);
    expect(informativaCasaComBusca(gcc014, "GSI017")).toBe(false);
  });

  it("?q=GCC014 acha a GSI017 pela informativa: sem linha, com as informativas abertas e fora do chip Só informativas", () => {
    const lista = montarLista([], informativas, { filtro: "todas", busca: "GCC014" });
    expect(lista.grupos.map((g) => [g.origem.codigo, g.linhas.length, g.informativasAbertas])).toEqual([["GSI017", 0, true]]);
    expect(lista.grupos[0]!.informativas.map((i) => descreverInformativa(i.itens))).toEqual(["GCC014 Estatística", "GSI517 Estatística"]);
    expect(lista.soInformativas).toBe(0);
    expect(montarLista([], informativas, { filtro: "so-informativas", busca: "GCC014" }).grupos).toEqual([]);
    expect(montarLista([], informativas, { filtro: "aprovadas", busca: "GCC014" }).grupos).toEqual([]);
  });

  it("?q=FAMAT39505 mostra a GSI017 pela equivalência, com as informativas recolhidas e completas", () => {
    const lista = montarLista([r.gsi017PorFamat39505], informativas, { filtro: "todas", busca: "FAMAT39505" });
    expect(lista.grupos.map((g) => [g.origem.codigo, ids(g.linhas.map((l) => l.equivalencia)), g.informativasAbertas])).toEqual([
      ["GSI017", ["GSI017>FAMAT39505"], false],
    ]);
    expect(ids(lista.grupos[0]!.informativas)).toEqual(["i2", "i1"]);
    expect(lista.soInformativas).toBe(0);
  });

  it("os grupos achados pela informativa entram na ordem dos outros", () => {
    const lista = montarLista([], informativas, { filtro: "todas", busca: "GSI5" });
    expect(codigos(lista.grupos)).toEqual(["FACOM32102 (BSI 2022-2)", "GSI017 (BSI 2016-1)"]);
    expect(lista.grupos.map((g) => ids(g.informativas))).toEqual([
      ["i4", "i3"],
      ["i2", "i1"],
    ]);
  });

  it("a disciplina com equivalência na busca vem uma vez, pela equivalência; com chip de status, não volta pela informativa", () => {
    const emTodas = montarLista([r.gsi017PorFamat39505], informativas, { filtro: "todas", busca: "Estatística" });
    expect(emTodas.grupos.map((g) => [g.origem.codigo, g.linhas.length, g.informativasAbertas])).toEqual([["GSI017", 1, false]]);
    const lista = montarLista([r.gsi017PorFamat39505], informativas, { filtro: "em-analise", busca: "Estatística" });
    expect(lista.grupos).toEqual([]);
    expect(textoDaListaVazia({ busca: "Estatística", filtro: "em-analise" })).toBe('Nenhuma equivalência com "Estatística".');
  });

  it("o grupo achado pela informativa só aparece em Todas: com chip de status, a mesma busca não traz grupo", () => {
    expect(codigos(montarLista([], informativas, { filtro: "todas", busca: "GSI5" }).grupos)).toEqual([
      "FACOM32102 (BSI 2022-2)",
      "GSI017 (BSI 2016-1)",
    ]);
    for (const filtro of ["em-analise", "aprovadas", "rejeitadas"] as const) {
      expect(montarLista([], informativas, { filtro, busca: "GSI5" }).grupos).toEqual([]);
    }
    expect(textoDaListaVazia({ busca: "GSI5", filtro: "em-analise" })).toBe('Nenhuma equivalência com "GSI5".');
  });

  it("com Inativas desligado, a frase do grupo achado pela informativa fala da equivalência ativa", () => {
    const inativa = { ...r.gsi017PorFamat39505, ativa: false };
    const banco = todas.map((e) => (e === r.gsi017PorFamat39505 ? inativa : e));
    const daGsi017 = [
      inf("i1", gsi017, bsi16, [["GSI517", "Estatística"]], "OUTRO_CAMPUS", "Monte Carmelo", banco),
      inf("i2", gsi017, bsi16, [["GCC014", "Estatística"]], "SEM_MATRIZ", null, banco),
    ];
    const comoVem = (lista: ReturnType<typeof montarLista<Registro, InformativaAgrupavel>>) =>
      lista.grupos.map((g) => [g.origem.codigo, g.linhas.length, g.informativasAbertas]);
    expect(comoVem(montarLista([], daGsi017, { filtro: "todas", busca: "Estatística" }))).toEqual([["GSI017", 0, true]]);
    expect(semEquivalenciaNaBusca(false)).toBe("Nenhuma equivalência ativa desta disciplina casa com a busca.");
    expect(comoVem(montarLista([inativa], daGsi017, { filtro: "todas", busca: "Estatística" }))).toEqual([["GSI017", 1, false]]);
    expect(semEquivalenciaNaBusca(true)).toBe("Nenhuma equivalência desta disciplina casa com a busca.");
  });

  it("no chip Só informativas, a busca casa com a origem ou com os itens da informativa", () => {
    const so = (busca: string) => codigos(montarLista([], informativas, { filtro: "so-informativas", busca }).grupos);
    expect(so("gsi004")).toEqual(["GSI004 (BSI 2016-1)"]);
    expect(so("Programação")).toEqual(["GSI004 (BSI 2016-1)", "GSI010 (BSI 2016-1)"]);
    expect(so("FACOM39011")).toEqual(["GSI010 (BSI 2016-1)"]);
    expect(so("GCC014")).toEqual([]);
    expect(montarLista([], informativas, { filtro: "todas", busca: "FACOM39011" }).soInformativas).toBe(1);
  });

  it("no chip Só informativas, a busca casa também com o nome do curso, como a lista principal", () => {
    const so = (busca: string) => codigos(montarLista([], informativas, { filtro: "so-informativas", busca }).grupos);
    expect(so("Sistemas de Informação")).toEqual(["GSI004 (BSI 2016-1)", "GSI010 (BSI 2016-1)"]);
    expect(so("sistemas de inf")).toEqual(["GSI004 (BSI 2016-1)", "GSI010 (BSI 2016-1)"]);
    expect(so("Ciência da Computação")).toEqual([]);
    expect(montarLista(todas, informativas, { filtro: "todas", busca: "Sistemas de Informação" }).soInformativas).toBe(2);
  });
});

describe("lista agrupada: lista vazia", () => {
  it("sem registro, não há grupo, mesmo com informativas", () => {
    expect(agruparEquivalencias([], informativas)).toEqual([]);
    expect(gruposSoInformativas([])).toEqual([]);
    expect(montarLista([], [], { filtro: "todas", busca: "GSI999" })).toEqual({ grupos: [], soInformativas: 0 });
  });

  it("a mensagem olha a busca, o chip e o curso", () => {
    expect(textoDaListaVazia({ busca: " GSI999 ", filtro: "em-analise" })).toBe('Nenhuma equivalência com "GSI999".');
    expect(textoDaListaVazia({ filtro: "em-analise" })).toBe("Nenhuma equivalência em análise.");
    expect(textoDaListaVazia({ filtro: "rejeitadas", curso: "Sistemas de Informação" })).toBe(
      "Nenhuma equivalência rejeitada em Sistemas de Informação.",
    );
    expect(textoDaListaVazia({ filtro: "so-informativas" })).toBe("Nenhuma disciplina só com informativas.");
    expect(textoDaListaVazia({ busca: " GCC014 ", filtro: "so-informativas", curso: "Sistemas de Informação" })).toBe(
      'Nenhuma disciplina só com informativas casa com "GCC014".',
    );
    expect(textoDaListaVazia({ filtro: "so-informativas", curso: "Ciência da Computação" })).toBe(
      "Nenhuma disciplina só com informativas em Ciência da Computação.",
    );
    expect(textoDaListaVazia({ filtro: "todas", curso: "Ciência da Computação" })).toBe("Nenhuma equivalência em Ciência da Computação.");
    expect(textoDaListaVazia({ busca: "  ", filtro: "todas" })).toBe("Nenhuma equivalência cadastrada.");
  });
});
