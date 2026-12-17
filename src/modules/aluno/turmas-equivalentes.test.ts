import { describe, expect, it } from "vitest";

import { rotuloCursoCurriculo } from "@/lib/curso-curriculo";
import { equivalenciaDaTurma, lugaresDaMatriz, type DisciplinaDoLado } from "@/modules/planejamentos/entrada";

import type { DisciplinaNaEquivalencia, EquivalenciaDoAluno } from "./equivalencias";
import type { ProgressoDisciplina } from "./matriz-derivacao";
import type { DadosOndeMaisCursar, TurmaEquivalente } from "./onde-mais-cursar";
import { juntarOndeMaisCursar, semOndeMaisCursar, turmaCheia, turmasQueServem } from "./onde-mais-cursar";
import { candidataEquivalente } from "./previa";
import { conflitoComSemana, disciplinaCoberta, type HorarioTurma, type TurmaDaSemana } from "./semana";
import { candidataNoLugar, casaBuscaEquivalente, equivalenteCabe, turmasEquivalentes } from "./turmas-equivalentes";

const SI = "Sistemas de Informação";
const CC = "Ciência da Computação";
const EC = "Engenharia de Computação";

type Aula = [HorarioTurma["diaSemana"], string, string];
const aulas = (lista: Aula[]): HorarioTurma[] => lista.map(([diaSemana, horaInicio, horaFim]) => ({ diaSemana, horaInicio, horaFim }));

const disciplina = (codigo: string, curso: string, matriz: string, horas = 60): DisciplinaNaEquivalencia => ({
  id: codigo,
  codigo,
  nome: `Disciplina ${codigo}`,
  horas,
  cor: "blue",
  periodo: 2,
  optativa: false,
  curso,
  matriz,
  cursoCurriculo: rotuloCursoCurriculo(curso, matriz),
});

const fsi202 = disciplina("FSI202", SI, "SI 2022");
const fcc102 = disciplina("FCC102", CC, "CC 2020");
const fec102 = disciplina("FEC102", EC, "EC 2021");

const equivalencia = (
  id: string,
  origem: DisciplinaNaEquivalencia[],
  equivalentes: DisciplinaNaEquivalencia[],
  extra: Partial<EquivalenciaDoAluno> = {},
): EquivalenciaDoAluno => ({ id, tipo: "TOTAL", horas: 60, observacoes: null, origem, equivalentes, ...extra });

const turmaEq = (
  d: DisciplinaNaEquivalencia,
  letra: string,
  horarios: Aula[],
  extra: {
    campus?: string | null;
    vagas?: number | null;
    ocupadas?: number | null;
    periodoId?: string;
    ano?: number;
    publicado?: boolean;
  } = {},
): TurmaEquivalente => ({
  id: `${d.codigo}-${letra}`,
  disciplinaId: d.id,
  turma: letra,
  professor: null,
  sala: null,
  campus: extra.campus === undefined ? "Campus Centro" : extra.campus,
  modalidade: null,
  vagas: extra.vagas ?? null,
  vagasOcupadas: extra.ocupadas ?? null,
  soAlunosDoCurso: false,
  horarios: aulas(horarios),
  periodo: {
    id: extra.periodoId ?? `p-${d.curso}`,
    nome: "2026/1",
    ano: extra.ano ?? 2026,
    semestre: 1,
    publicado: extra.publicado ?? true,
    curso: d.curso,
  },
});

const naSemana = (codigo: string, horarios: Aula[], extra: Partial<TurmaDaSemana> = {}): TurmaDaSemana => ({
  vinculoId: `v-${codigo}`,
  ofertaId: `o-${codigo}`,
  disciplinaId: codigo,
  codigo,
  nome: `Disciplina ${codigo}`,
  turma: "B",
  sala: null,
  professor: null,
  modalidade: null,
  cor: "blue",
  horarios: aulas(horarios),
  cargaHoraria: 60,
  vagas: null,
  vagasOcupadas: null,
  disponivel: true,
  motivoIndisponivel: null,
  bloqueada: false,
  requisitosPendentes: [],
  equivalente: null,
  valeComo: null,
  ...extra,
});

const periodo = { id: "p-si", ano: 2026, semestre: 1 };
const origens = [{ id: "FSI202", codigo: "FSI202", nome: "Disciplina FSI202" }];

const doSemestre = () => [
  turmaEq(fcc102, "A", [["SEGUNDA", "19:00", "20:40"]], { vagas: 40, ocupadas: 40 }),
  turmaEq(fcc102, "B", [["TERCA", "19:00", "20:40"]], { vagas: 40, ocupadas: 31 }),
  turmaEq(fec102, "A", [["QUARTA", "19:00", "20:40"]], { campus: "Campus Norte" }),
];
const doServidor = (turmas: TurmaEquivalente[]) => turmasQueServem(turmas, periodo.id, "Campus Centro");

const dadosFicticios = (extra: Partial<DadosOndeMaisCursar> = {}): DadosOndeMaisCursar => ({
  origens: ["FSI202"],
  equivalencias: [equivalencia("eq-cc", [fsi202], [fcc102]), equivalencia("eq-ec", [fsi202], [fec102])],
  ...doServidor(doSemestre()),
  doCurriculo: {},
  ...extra,
});

const calcular = (
  dados: DadosOndeMaisCursar,
  semana: readonly TurmaDaSemana[] = [],
  situacao: Record<string, ProgressoDisciplina> = { FSI202: "PENDENTE" },
) => turmasEquivalentes({ origens, dados, periodo, semana, situacao });

describe("turmas equivalentes na lista", () => {
  it("só a equivalente do campus do curso do aluno, com curso e currículo", () => {
    const r = calcular(dadosFicticios());
    expect(r.turmas.map((t) => t.turma.id)).toEqual(["FCC102-A", "FCC102-B"]);
    expect(r.turmas[0]).toMatchObject({
      equivalenciaId: "eq-cc",
      origem: { id: "FSI202", codigo: "FSI202" },
      progresso: "PENDENTE",
      acao: { tipo: "adicionar" },
      conflito: null,
    });
    expect(r.turmas[0]!.disciplina).toBe(fcc102);
    expect(turmaCheia(r.turmas[0]!.turma)).toBe(true);
    expect(turmaCheia(r.turmas[1]!.turma)).toBe(false);
  });

  it("sem as turmas de outro semestre ou de oferta não publicada", () => {
    const dados = dadosFicticios(
      doServidor([
        turmaEq(fcc102, "B", [["TERCA", "19:00", "20:40"]], { ano: 2025 }),
        turmaEq(fcc102, "C", [["QUINTA", "19:00", "20:40"]], { publicado: false }),
      ]),
    );
    expect(calcular(dados).turmas).toEqual([]);
  });

  it("fica de fora a equivalente já aprovada, a de mesmo código da origem e a que está na semana em outro lugar", () => {
    expect(calcular(dadosFicticios(), [], { FSI202: "PENDENTE", FCC102: "APROVADA" }).turmas).toEqual([]);

    const mesmoCodigo = disciplina("FSI202", CC, "CC 2020");
    const comMesmoCodigo = dadosFicticios({
      equivalencias: [equivalencia("eq-x", [fsi202], [{ ...mesmoCodigo, id: "fsi202-cc" }])],
      turmas: [turmaEq({ ...mesmoCodigo, id: "fsi202-cc" }, "A", [["SEGUNDA", "19:00", "20:40"]])],
    });
    expect(calcular(comMesmoCodigo).turmas).toEqual([]);

    const emOutroLugar = naSemana("FCC102", [["SEXTA", "19:00", "20:40"]], {
      equivalente: { equivalenciaId: "eq-301", origem: { id: "FSI301", codigo: "FSI301", nome: "Disciplina FSI301" }, curso: CC },
    });
    expect(calcular(dadosFicticios(), [emOutroLugar]).turmas).toEqual([]);
  });

  it("a composta e a parcial só contam", () => {
    const fcc103 = disciplina("FCC103", CC, "CC 2020");
    const dados = dadosFicticios({
      equivalencias: [
        equivalencia("eq-composta", [fsi202], [fcc102, fcc103]),
        equivalencia("eq-parcial", [fsi202], [fcc103], { tipo: "PARCIAL" }),
        equivalencia("eq-cc", [fsi202], [fcc102]),
      ],
    });
    const r = calcular(dados);
    expect(r.outras).toEqual({ FSI202: 2 });
    expect(r.turmas.every((t) => t.equivalenciaId === "eq-cc")).toBe(true);
  });

  it("com a origem na semana, a equivalente troca; o choque não conta a turma que sai", () => {
    const origem = naSemana("FSI202", [["SEGUNDA", "19:00", "20:40"]]);
    const outra = naSemana("FSI301", [["TERCA", "19:00", "20:40"]]);
    const r = calcular(dadosFicticios(), [origem, outra]);
    expect(r.turmas[0]).toMatchObject({ acao: { tipo: "trocar", vinculoId: "v-FSI202", turmaAtual: "Turma B" }, conflito: null });
    expect(r.turmas[1]!.acao).toMatchObject({ tipo: "trocar", vinculoId: "v-FSI202" });
    expect(r.turmas[1]!.conflito).toEqual([{ chave: "o-FSI301", codigo: "FSI301", nome: "Disciplina FSI301", quando: "Ter 19:00–20:40" }]);
    expect(equivalenteCabe(r.turmas[0]!)).toBe(true);
    expect(equivalenteCabe(r.turmas[1]!)).toBe(false);
  });

  it("a equivalente que já ocupa o lugar da origem remove; a outra turma dela troca", () => {
    const fcc102B = naSemana("FCC102", [["TERCA", "19:00", "20:40"]], {
      vinculoId: "v-fcc102",
      ofertaId: "FCC102-B",
      equivalente: { equivalenciaId: "eq-cc", origem: { id: "FSI202", codigo: "FSI202", nome: "Disciplina FSI202" }, curso: CC },
    });
    const r = calcular(dadosFicticios(), [fcc102B]);
    expect(r.turmas.map((t) => [t.turma.id, t.acao?.tipo])).toEqual([
      ["FCC102-A", "trocar"],
      ["FCC102-B", "remover"],
    ]);
    expect(r.turmas[0]!.acao).toMatchObject({ turmaAtual: "FCC102, turma B" });
    expect(equivalenteCabe(r.turmas[1]!)).toBe(false);
  });

  it("o Posso cursar usa o progresso da origem", () => {
    const r = calcular(dadosFicticios(), [], { FSI202: "APROVADA" });
    expect(r.turmas.map((t) => t.progresso)).toEqual(["APROVADA", "APROVADA"]);
  });

  it("na ordem das origens; depois curso, código e turma", () => {
    const fsi301 = disciplina("FSI301", SI, "SI 2022");
    const bcc = disciplina("BCC301", "Bacharelado em Ciência da Computação", "BCC 2023-1");
    const dados = dadosFicticios({
      equivalencias: [equivalencia("eq-301", [fsi301], [bcc]), equivalencia("eq-cc", [fsi202], [fcc102])],
      turmas: [
        turmaEq(bcc, "A", [["SEXTA", "19:00", "20:40"]]),
        turmaEq(fcc102, "B", [["TERCA", "19:00", "20:40"]]),
        turmaEq(fcc102, "A", [["SEGUNDA", "19:00", "20:40"]]),
      ],
    });
    const r = turmasEquivalentes({
      origens: [...origens, { id: "FSI301", codigo: "FSI301", nome: "Disciplina FSI301" }],
      dados,
      periodo,
      semana: [],
      situacao: {},
    });
    expect(r.turmas.map((t) => t.turma.id)).toEqual(["FCC102-A", "FCC102-B", "BCC301-A"]);
    expect(r.turmas[2]!.disciplina).toBe(bcc);
  });

  it("a diferença de carga e a observação da equivalência vão junto", () => {
    const dados = dadosFicticios({
      equivalencias: [equivalencia("eq-cc", [fsi202], [{ ...fcc102, horas: 90 }], { observacoes: "Só com a turma noturna." })],
    });
    expect(calcular(dados).turmas[0]).toMatchObject({ cargas: "Cumpre 90 h para aproveitar 60 h", observacoes: "Só com a turma noturna." });
  });
});

describe("turma equivalente na semana e na busca", () => {
  const [fcc102A] = calcular(dadosFicticios()).turmas;

  it("a prévia de Adicionar põe a turma no lugar da origem", () => {
    const c = candidataNoLugar(fcc102A!);
    expect(c).toMatchObject({ ofertaId: "FCC102-A", disciplinaId: "FCC102", codigo: "FCC102", turma: "A", cargaHoraria: 60, vagas: 40 });
    expect(c.equivalente).toEqual({ equivalenciaId: "eq-cc", origem: origens[0], curso: CC });
    expect(disciplinaCoberta(c)).toBe("FSI202");
    expect(conflitoComSemana(c, [naSemana("FSI202", [["SEGUNDA", "19:00", "20:40"]])])).toBeNull();
  });

  it("a candidata da prévia diz o curso da oferta da turma, como a semana, e não o da disciplina", () => {
    const t = { ...fcc102A!, turma: { ...fcc102A!.turma, periodo: { ...fcc102A!.turma.periodo, curso: EC } } };
    expect(candidataNoLugar(t).equivalente?.curso).toBe(EC);
    expect(candidataEquivalente(t, naSemana("FSI202", [["SEGUNDA", "19:00", "20:40"]])).equivalente?.curso).toBe(EC);
  });

  it("a busca acha pela origem ou pela equivalente, também pelo professor", () => {
    const t = { ...fcc102A!, turma: { ...fcc102A!.turma, professor: "Docente Fictício" } };
    expect(casaBuscaEquivalente(t, "fsi202")).toBe(true);
    expect(casaBuscaEquivalente(t, "disciplina fcc")).toBe(true);
    expect(casaBuscaEquivalente(t, "ficticio")).toBe(true);
    expect(casaBuscaEquivalente(t, "FEC102")).toBe(false);
    expect(casaBuscaEquivalente(t, "  ")).toBe(true);
  });
});

describe("o lugar da turma de outra matriz do curso", () => {
  const lado = (id: string) => ({ id, codigo: id.toUpperCase(), nome: `Disciplina ${id}`, cursoId: "si", cargaHoraria: 60 });
  const eq = (id: string, origem: string[], equivalentes: string[], tipo: "TOTAL" | "PARCIAL" = "TOTAL") => ({
    id,
    tipo,
    origem: origem.map(lado),
    equivalentes: equivalentes.map(lado),
  });
  const matriz = [{ id: "fsi202" }, { id: "fsi301" }];

  it("a equivalente total de uma para uma ocupa o lugar da origem", () => {
    expect(lugaresDaMatriz(matriz, [eq("e1", ["fsi202"], ["gsi011"])])).toEqual({ gsi011: "fsi202" });
  });

  it("a parcial, a composta e a disciplina da própria matriz ficam no lugar delas", () => {
    const lista = [
      eq("e1", ["fsi202"], ["gsi011"], "PARCIAL"),
      eq("e2", ["fsi202"], ["gsi012", "gsi013"]),
      eq("e3", ["fsi202", "fsi301"], ["gsi014"]),
      eq("e4", ["fsi202"], ["fsi301"]),
    ];
    expect(lugaresDaMatriz(matriz, lista)).toEqual({});
  });

  it("com duas origens, a de menor código, como a semana", () => {
    expect(lugaresDaMatriz(matriz, [eq("e2", ["fsi301"], ["gsi011"]), eq("e9", ["fsi202"], ["gsi011"])])).toEqual({ gsi011: "fsi202" });
  });
});

describe("uma turma, um cartão: o lugar que a semana escolhe", () => {
  const fsi201 = disciplina("FSI201", SI, "SI 2022");
  const dados = dadosFicticios({
    equivalencias: [equivalencia("eq-202", [fsi202], [fcc102]), equivalencia("eq-201", [fsi201], [fcc102])],
    turmas: [turmaEq(fcc102, "A", [["SEGUNDA", "19:00", "20:40"]]), turmaEq(fcc102, "B", [["TERCA", "19:00", "20:40"]])],
  });
  const duasOrigens = [...origens, { id: "FSI201", codigo: "FSI201", nome: "Disciplina FSI201" }];
  const lado = (d: DisciplinaNaEquivalencia, matrizCurricularId: string, cursoId: string): DisciplinaDoLado => ({
    id: d.id,
    codigo: d.codigo,
    nome: d.nome,
    matrizCurricularId,
    matriz: { cursoId },
  });

  const daSemana = (matrizDa201: string) =>
    equivalenciaDaTurma(
      { disciplinaId: "FCC102", matrizCurricularId: "cc-2020", deFora: true },
      dados.equivalencias.map((e) => ({
        id: e.id,
        vale: true,
        origem: lado(e.origem[0]!, e.origem[0]!.id === "FSI201" ? matrizDa201 : "si-2022", "si"),
        equivalente: lado(e.equivalentes[0]!, "cc-2020", "cc"),
      })),
      "si-2022",
    )?.origem.id;

  it("a semana, o lugar da matriz e a lista escolhem a mesma origem", () => {
    expect(daSemana("si-2022")).toBe("FSI201");
    expect(lugaresDaMatriz([{ id: "FSI202" }, { id: "FSI201" }], dados.equivalencias)).toEqual({ FCC102: "FSI201" });
    const r = turmasEquivalentes({ origens: duasOrigens, dados, periodo, semana: [], situacao: {} });
    expect(r.turmas.map((t) => [t.turma.id, t.origem.id, t.equivalenciaId])).toEqual([
      ["FCC102-A", "FSI201", "eq-201"],
      ["FCC102-B", "FSI201", "eq-201"],
    ]);
  });

  it("a origem fora da matriz do aluno perde para a da matriz, na semana e na lista", () => {
    expect(daSemana("si-2016")).toBe("FSI202");
    expect(calcular(dados).turmas.map((t) => t.origem.id)).toEqual(["FSI202", "FSI202"]);
  });
});

describe("o que o servidor manda das turmas equivalentes", () => {
  const ids = (r: { turmas: TurmaEquivalente[] }) => r.turmas.map((t) => t.id);

  it("só as do campus do curso do aluno; comTurma guarda as disciplinas com turma, mesmo de outro campus", () => {
    expect(doServidor(doSemestre())).toEqual({ turmas: doSemestre().slice(0, 2), comTurma: ["FCC102", "FEC102"] });
  });

  it("campus vazio, na turma ou no curso, não separa", () => {
    const semCampus = turmaEq(fec102, "A", [["QUARTA", "19:00", "20:40"]], { campus: null });
    expect(ids(turmasQueServem([semCampus], periodo.id, "Campus Centro"))).toEqual(["FEC102-A"]);
    expect(ids(turmasQueServem(doSemestre(), periodo.id, null))).toEqual(["FCC102-A", "FCC102-B", "FEC102-A"]);
  });

  it("o campus se compara sem a palavra Campus, sem acento e sem caixa", () => {
    const turma = turmaEq(fcc102, "A", [["SEGUNDA", "19:00", "20:40"]], { campus: "CAMPUS CENTRO" });
    expect(ids(turmasQueServem([turma], periodo.id, "Centro"))).toEqual(["FCC102-A"]);
  });

  it("sem as turmas da própria oferta, que já estão na lista com o Vale como", () => {
    const propria = turmaEq(fcc102, "A", [["SEGUNDA", "19:00", "20:40"]], { periodoId: periodo.id });
    expect(turmasQueServem([propria], periodo.id, "Campus Centro")).toEqual({ turmas: [], comTurma: ["FCC102"] });
  });
});

describe("a consulta única das equivalentes", () => {
  it("junta duas consultas sem repetir equivalência nem turma", () => {
    const a = dadosFicticios();
    const b: DadosOndeMaisCursar = {
      origens: ["FSI301", "FSI202"],
      equivalencias: [a.equivalencias[0]!, equivalencia("eq-301", [disciplina("FSI301", SI, "SI 2022")], [fcc102])],
      turmas: [a.turmas[0]!],
      comTurma: ["FCC102", "FSI999"],
      doCurriculo: { FSI301: 2 },
    };
    const j = juntarOndeMaisCursar(a, b);
    expect(j.origens).toEqual(["FSI202", "FSI301"]);
    expect(j.equivalencias.map((e) => e.id)).toEqual(["eq-cc", "eq-ec", "eq-301"]);
    expect(j.turmas.map((t) => t.id)).toEqual(["FCC102-A", "FCC102-B"]);
    expect(j.comTurma).toEqual(["FCC102", "FEC102", "FSI999"]);
    expect(j.doCurriculo).toEqual({ FSI301: 2 });
    expect(juntarOndeMaisCursar(semOndeMaisCursar(), a)).toEqual({ ...a, origens: ["FSI202"] });
  });
});
