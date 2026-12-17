import { describe, expect, it } from "vitest";

import { motivoDoBloqueio } from "@/lib/historico-derivacao";
import { focoComRelacao, vizinhancaTransitiva } from "@/modules/matrizes/relacoes";

import {
  agruparPorPeriodo,
  contarPorFiltro,
  derivarMatrizDoAluno,
  lerFiltroStatus,
  passaNoFiltro,
  passaramAPodeCursar,
  relacoesDaDisciplina,
  visivelNaMatriz,
  type DisciplinaMatriz,
  type EquivalenciasDoAluno,
  type ProgressoDisciplina,
  type RelacaoMatriz,
  type Registros,
} from "./matriz-derivacao";
import {
  acaoDaOferta,
  agruparPorDisciplina,
  agruparPorPeriodoRecomendado,
  alternativasDeTurma,
  anterioresNoTopo,
  cabeNaSemana,
  casaBusca,
  noLugarDaOrigem,
  notaDasPendentes,
  possoCursar,
  resumoDasTurmas,
} from "./ofertas";
import {
  coberturaDeCarga,
  combinadas,
  descreverLado,
  agruparDoCurriculo,
  equivalenciaDoAluno,
  type DisciplinaNaEquivalencia,
  type EquivalenciaDoAluno,
} from "./equivalencias";
import {
  AVISO_MATRICULA,
  LIMITE_EQUIVALENTES,
  avisoDaMatricula,
  disciplinasEmConflito,
  escopoSoDoCurso,
  ondeMaisCursar,
  resumoDasSaidas,
  saidasDoConflito,
  semOndeMaisCursar,
  temEquivalencia,
  turmaCheia,
  type DadosOndeMaisCursar,
  type TurmaEquivalente,
} from "./onde-mais-cursar";
import { anoIngressoSchema, lerAno, primeiroNome, sugerirMatriz } from "./perfil";
import { blocosDaPrevia, candidataDaOferta, candidataEquivalente, efeitoDaPrevia, foraDasHoras, textoDaPrevia } from "./previa";
import { cursandoComPeriodoEncerrado, lerPeriodoCursado, proximosPassos, type SituacaoDoAluno } from "./proximos-passos";
import { faixaDaAula, foraDoTurno, montarQuadro, noTurno, turnoDe, turnoPadrao } from "./quadro";
import { cadeiasCriticas, ordemPossivelDeCursar, posicionarGrafo } from "./relacoes";
import {
  agruparConflitos,
  aulasDoDia,
  avisoDoMaximoSemestral,
  codigoCoberto,
  conflitoComSemana,
  descreverJanelas,
  diaDeHoje,
  diaDeHojeNoFuso,
  disciplinaCoberta,
  faixasDoDia,
  formatarHorarios,
  hojeNoFuso,
  horariosNoConflito,
  horariosPorExtenso,
  montarSemana,
  nomesDoConflito,
  resumoDaSemana,
  tituloDoConflito,
  type Dia,
  type TurmaDaSemana,
} from "./semana";
import { turmasEquivalentes } from "./turmas-equivalentes";

function disc(codigo: string, periodo: number, extra: Partial<DisciplinaMatriz> = {}): DisciplinaMatriz {
  return { id: codigo, codigo, nome: `Disciplina ${codigo}`, periodo, cargaHoraria: 60, chTeorica: 60, chPratica: 0, optativa: false, cor: "blue", ...extra };
}

const DISCIPLINAS = [
  disc("GBC001", 1),
  disc("GBC002", 1, { cargaHoraria: 90 }),
  disc("GBC005", 2),
  disc("GBC006", 2, { cargaHoraria: 90 }),
  disc("GBC009", 3),
  disc("GBC013", 4),
  disc("GBC019", 5),
  disc("GBC027", 7, { optativa: true }),
];

const RELACOES: RelacaoMatriz[] = [
  { origemId: "GBC001", destinoId: "GBC005", tipo: "OBRIGATORIO" },
  { origemId: "GBC002", destinoId: "GBC006", tipo: "OBRIGATORIO" },
  { origemId: "GBC005", destinoId: "GBC009", tipo: "OBRIGATORIO" },
  { origemId: "GBC009", destinoId: "GBC013", tipo: "OBRIGATORIO" },
  { origemId: "GBC013", destinoId: "GBC019", tipo: "OBRIGATORIO" },
  { origemId: "GBC006", destinoId: "GBC013", tipo: "RECOMENDADO" },
];

const reg = (status: "APROVADA" | "REPROVADA" | "CURSANDO", periodoCursado: string | null = null) => ({
  status,
  nota: null,
  frequencia: null,
  periodoCursado,
});

const REGISTROS: Registros = {
  GBC001: reg("APROVADA"),
  GBC002: reg("APROVADA"),
  GBC005: reg("REPROVADA"),
  GBC006: reg("CURSANDO"),
};

describe("derivarMatrizDoAluno", () => {
  const { disciplinas, resumo } = derivarMatrizDoAluno(DISCIPLINAS, RELACOES, REGISTROS);
  const status = Object.fromEntries(disciplinas.map((d) => [d.codigo, d.progresso]));

  it("registro vence, e o resto sai dos pré-requisitos", () => {
    expect(status).toMatchObject({
      GBC001: "APROVADA",
      GBC005: "REPROVADA",
      GBC006: "CURSANDO",
      GBC009: "BLOQUEADA",
      GBC013: "BLOQUEADA",
      GBC027: "LIBERADA",
    });
  });

  it("o motivo do bloqueio diz o código que falta; recomendado não bloqueia", () => {
    const gbc013 = disciplinas.find((d) => d.codigo === "GBC013")!;
    expect(gbc013.faltando).toEqual(["GBC009"]);
    expect(gbc013.motivoBloqueio).toBe("Falta GBC009");
    expect(disciplinas.find((d) => d.codigo === "GBC001")!.motivoBloqueio).toBeNull();
  });

  it("contagens e horas do progresso; sem carga na matriz, o total é o das obrigatórias", () => {
    expect(resumo).toEqual({
      obrigatorias: {
        total: 7,
        aprovadas: 2,
        cursando: 1,
        reprovadas: 1,
        podeCursar: 0,
        bloqueadas: 3,
        restantes: 4,
        horas: 480,
        horasAprovadas: 150,
        horasCursando: 90,
      },
      optativas: { total: 1, aprovadas: 0, cursando: 0, horasAprovadas: 0, horasCursando: 0 },
      exigida: { total: 480, obrigatorias: 480, optativas: null, complementares: null, foraDaGrade: 0 },
      horasCumpridas: 150,
      horasCursando: 90,
    });
  });

  it("horas contra a carga exigida: optativa conta até o mínimo, complementares nunca", () => {
    const comOptativas = [
      ...DISCIPLINAS,
      disc("GBC028", 7, { optativa: true }),
      disc("GBC029", 7, { optativa: true }),
      disc("GBC030", 7, { optativa: true }),
    ];
    const campos = { chExigida: 800, chOptativas: 120, chComplementares: 100 };
    const tres = { ...REGISTROS, GBC027: reg("APROVADA"), GBC028: reg("APROVADA"), GBC029: reg("APROVADA"), GBC030: reg("CURSANDO") };
    const alem = derivarMatrizDoAluno(comOptativas, RELACOES, tres, campos).resumo;
    expect(alem.optativas).toMatchObject({ aprovadas: 3, horasAprovadas: 180, horasCursando: 60 });
    expect(alem.exigida).toEqual({ total: 800, obrigatorias: 480, optativas: 120, complementares: 100, foraDaGrade: 100 });
    expect([alem.horasCumpridas, alem.horasCursando]).toEqual([270, 90]);

    const uma = { ...REGISTROS, GBC027: reg("APROVADA"), GBC028: reg("CURSANDO") };
    const falta = derivarMatrizDoAluno(comOptativas, RELACOES, uma, campos).resumo;
    expect([falta.horasCumpridas, falta.horasCursando]).toEqual([210, 150]);

    const semMinimo = derivarMatrizDoAluno(comOptativas, RELACOES, tres, { ...campos, chOptativas: null }).resumo;
    expect(semMinimo.horasCumpridas).toBe(150);
  });

  it("optativa sem registro só aparece com a caixa marcada", () => {
    const comCursada = derivarMatrizDoAluno([...DISCIPLINAS, disc("GBC028", 7, { optativa: true })], RELACOES, {
      ...REGISTROS,
      GBC028: reg("APROVADA"),
    }).disciplinas;
    const visiveis = (mostrar: boolean) => comCursada.filter((d) => visivelNaMatriz(d, mostrar)).map((d) => d.codigo);
    expect(visiveis(false)).not.toContain("GBC027");
    expect(visiveis(false)).toContain("GBC028");
    expect(visiveis(true)).toContain("GBC027");
    expect(contarPorFiltro(comCursada.filter((d) => visivelNaMatriz(d, false)))).toMatchObject({ todas: 8, "pode-cursar": 0, aprovadas: 3 });
  });

  it("motivo com dois códigos e id desconhecido", () => {
    const codigos = new Map([
      ["a", "GBC005"],
      ["b", "GBC009"],
    ]);
    expect(motivoDoBloqueio(["a", "b"], codigos)).toBe("Falta GBC005 e GBC009");
    expect(motivoDoBloqueio(["x"], codigos)).toBeNull();
  });

  it("chips: contagem, filtro e valor do endereço", () => {
    const contagem = contarPorFiltro(disciplinas);
    expect(contagem).toMatchObject({ todas: 8, "pode-cursar": 1, cursando: 1, aprovadas: 2, reprovadas: 1, bloqueadas: 3 });
    expect(disciplinas.filter((d) => passaNoFiltro(d, "bloqueadas")).map((d) => d.codigo)).toEqual(["GBC009", "GBC013", "GBC019"]);
    expect(lerFiltroStatus("cursando")).toBe("cursando");
    expect(lerFiltroStatus("qualquer")).toBe("todas");
    expect(lerFiltroStatus(null)).toBe("todas");
  });

  it("aprovar mostra o que passou a Pode cursar", () => {
    const depois = derivarMatrizDoAluno(DISCIPLINAS, RELACOES, { ...REGISTROS, GBC005: reg("APROVADA") }).disciplinas;
    expect(passaramAPodeCursar(disciplinas, depois)).toEqual(["GBC009"]);
  });

  it("requisitos do SIE: horas pelas aprovadas da matriz e obrigatórias até o período", () => {
    const com = (extra: Record<string, Partial<DisciplinaMatriz>>) => DISCIPLINAS.map((d) => ({ ...d, ...extra[d.codigo] }));
    const requisitos = (ds: DisciplinaMatriz[], registros: Registros = REGISTROS) =>
      Object.fromEntries(derivarMatrizDoAluno(ds, RELACOES, registros).disciplinas.map((d) => [d.codigo, d.requisitosPendentes]));
    const ds = com({ GBC019: { chVencidaMinima: 1695 }, GBC027: { periodosVencidosMinimo: 2 } });
    expect(requisitos(ds)).toMatchObject({
      GBC001: [],
      GBC019: ["Exige 1.695 h integralizadas (requisito do currículo). Pelas aprovadas na sua matriz, você tem 150 h."],
      GBC027: ["Exige todas as obrigatórias até o 2º período (requisito do currículo). Faltam GBC005 e GBC006."],
    });
    expect(requisitos(com({ GBC027: { periodosVencidosMinimo: 5 } })).GBC027).toEqual([
      "Exige todas as obrigatórias até o 5º período (requisito do currículo). Faltam 5 delas.",
    ]);
    expect(requisitos(ds, { ...REGISTROS, GBC005: reg("APROVADA"), GBC006: reg("APROVADA") }).GBC027).toEqual([]);
    expect(requisitos(ds, { ...REGISTROS, GBC019: reg("CURSANDO") }).GBC019).toEqual([]);
  });
});

describe("derivarMatrizDoAluno com equivalências", () => {
  const lado = (codigo: string) => ({ id: `x-${codigo}`, codigo, nome: `Nova ${codigo}`, cursoId: "c1", cargaHoraria: 60 });
  const origem = (codigo: string) => ({ id: codigo, codigo, nome: `Disciplina ${codigo}`, cursoId: "c1", cargaHoraria: 60 });
  const equivalencia = (de: string, por: string) => ({
    id: `e-${de}`,
    tipo: "TOTAL" as const,
    origem: [origem(de)],
    equivalentes: [lado(por)],
  });

  it("a equivalente aprovada vence a reprovada, destrava o que depende e conta nas horas", () => {
    const eqs: EquivalenciasDoAluno = {
      lista: [equivalencia("GBC005", "FACOM005"), equivalencia("GBC027", "FACOM027")],
      registros: { "x-FACOM005": reg("APROVADA", "2025/1"), "x-FACOM027": reg("APROVADA", "2025/2") },
    };
    const r = derivarMatrizDoAluno(DISCIPLINAS, RELACOES, REGISTROS, undefined, eqs);
    const porCodigo = Object.fromEntries(r.disciplinas.map((d) => [d.codigo, d]));
    expect(porCodigo.GBC005).toMatchObject({ progresso: "APROVADA", registro: reg("REPROVADA") });
    expect(porCodigo.GBC005!.porEquivalencia?.via.map((v) => [v.codigo, v.periodoCursado])).toEqual([["FACOM005", "2025/1"]]);
    expect(porCodigo.GBC009!.progresso).toBe("LIBERADA");
    expect(r.resumo.obrigatorias).toMatchObject({ aprovadas: 3, reprovadas: 0, horasAprovadas: 210 });
    expect(r.resumo.optativas).toMatchObject({ aprovadas: 1, horasAprovadas: 60 });
    expect(visivelNaMatriz(porCodigo.GBC027!, false)).toBe(true);
  });

  it("em curso pela equivalente; a aprovada direta não ganha a marca", () => {
    const eqs: EquivalenciasDoAluno = {
      lista: [equivalencia("GBC009", "FACOM009"), equivalencia("GBC001", "FACOM001")],
      registros: { "x-FACOM009": reg("CURSANDO", "2026/2"), "x-FACOM001": reg("APROVADA") },
    };
    const r = derivarMatrizDoAluno(DISCIPLINAS, RELACOES, { ...REGISTROS, GBC005: reg("APROVADA") }, undefined, eqs);
    const porCodigo = Object.fromEntries(r.disciplinas.map((d) => [d.codigo, d]));
    expect(porCodigo.GBC009).toMatchObject({ progresso: "CURSANDO", registro: null });
    expect(porCodigo.GBC009!.porEquivalencia?.status).toBe("CURSANDO");
    expect(porCodigo.GBC001).toMatchObject({ progresso: "APROVADA", porEquivalencia: null });
  });

  it("o registro da matriz vence o que veio junto da equivalente, e sem equivalências nada muda", () => {
    const eqs: EquivalenciasDoAluno = { lista: [equivalencia("GBC006", "FACOM006")], registros: { "x-FACOM006": reg("CURSANDO") } };
    const r = derivarMatrizDoAluno(DISCIPLINAS, RELACOES, REGISTROS, undefined, eqs);
    expect(r.disciplinas.find((d) => d.codigo === "GBC006")).toMatchObject({ progresso: "CURSANDO", porEquivalencia: null });
    const sem = derivarMatrizDoAluno(DISCIPLINAS, RELACOES, REGISTROS);
    expect(sem.disciplinas.every((d) => d.porEquivalencia === null && d.avisosEquivalencia.length === 0)).toBe(true);
  });

  it("a mesma cursada conta uma vez só: nas horas, nos pré-requisitos e no aviso da outra", () => {
    const eqs: EquivalenciasDoAluno = {
      lista: [equivalencia("GBC009", "FACOM005"), equivalencia("GBC005", "FACOM005")],
      registros: { "x-FACOM005": reg("APROVADA", "2025/1") },
    };
    const r = derivarMatrizDoAluno(DISCIPLINAS, RELACOES, REGISTROS, undefined, eqs);
    const porCodigo = Object.fromEntries(r.disciplinas.map((d) => [d.codigo, d]));
    expect(porCodigo.GBC005).toMatchObject({ progresso: "APROVADA" });
    expect(porCodigo.GBC009).toMatchObject({ progresso: "LIBERADA", porEquivalencia: null });
    expect(porCodigo.GBC009!.avisosEquivalencia).toEqual([expect.objectContaining({ motivo: "ja-usada", aproveita: ["GBC005"] })]);
    expect(r.resumo.obrigatorias).toMatchObject({ aprovadas: 3, horasAprovadas: 210 });
  });
});

describe("grupos e relações", () => {
  it("obrigatórias por período e optativas no fim", () => {
    const grupos = agruparPorPeriodo(DISCIPLINAS);
    expect(grupos.map((g) => g.rotulo)).toEqual(["1º período", "2º período", "3º período", "4º período", "5º período", "Optativas"]);
    expect(grupos[0]).toMatchObject({ chave: "periodo-1", curto: "1º", horas: 150 });
    expect(grupos.at(-1)).toMatchObject({ chave: "optativas", numero: null });
  });

  it("precisa antes e libera depois, com e sem o filtro de obrigatórias", () => {
    const todas = relacoesDaDisciplina("GBC013", DISCIPLINAS, RELACOES);
    expect(todas.antes.map((v) => [v.disciplina.codigo, v.tipo])).toEqual([
      ["GBC006", "RECOMENDADO"],
      ["GBC009", "OBRIGATORIO"],
    ]);
    expect(todas.depois.map((v) => v.disciplina.codigo)).toEqual(["GBC019"]);
    expect(relacoesDaDisciplina("GBC013", DISCIPLINAS, RELACOES, "obrigatorias").antes.map((v) => v.disciplina.codigo)).toEqual(["GBC009"]);
  });

  it("caminho crítico pela soma da carga horária", () => {
    const [primeira] = cadeiasCriticas(DISCIPLINAS, RELACOES, "todas");
    expect(primeira).toEqual({ ids: ["GBC002", "GBC006", "GBC013", "GBC019"], horas: 300 });
    const [soObrigatorias] = cadeiasCriticas(DISCIPLINAS, RELACOES, "obrigatorias");
    expect(soObrigatorias).toEqual({ ids: ["GBC001", "GBC005", "GBC009", "GBC013", "GBC019"], horas: 300 });
  });

  it("ordem possível de cursar: o que falta em semestres, cursando conta como aprovada", () => {
    const { disciplinas } = derivarMatrizDoAluno(DISCIPLINAS, RELACOES, REGISTROS);
    const ordem = ordemPossivelDeCursar(disciplinas, RELACOES);
    expect(ordem.semestres).toEqual([["GBC005"], ["GBC009"], ["GBC013"], ["GBC019"]]);
    expect(ordem.cursandoSupostas).toBe(1);
  });

  it("grafo: uma coluna por período, só obrigatórias; com o filtro, só as que têm relação", () => {
    const todos = posicionarGrafo(DISCIPLINAS, RELACOES, { filtro: "todas", soComRelacao: false });
    expect(todos.colunas.map((c) => c.rotulo)).toEqual(["1º período", "2º período", "3º período", "4º período", "5º período"]);
    expect(todos.nos).toHaveLength(7);
    const isoladas = [...DISCIPLINAS, disc("GBC030", 5)];
    const soRelacao = posicionarGrafo(isoladas, RELACOES, { filtro: "todas", soComRelacao: true });
    expect(soRelacao.nos.map((n) => n.id)).not.toContain("GBC030");
  });

  it("grafo: a disciplina vai para a linha do pré-requisito, e as soltas não dividem linha", () => {
    const comSoltas = [...DISCIPLINAS, disc("GBC031", 2), disc("GBC032", 2)];
    const { nos } = posicionarGrafo(comSoltas, RELACOES, { filtro: "obrigatorias", soComRelacao: false });
    const y = new Map(nos.map((n) => [n.id, n.y]));
    expect(new Set(["GBC001", "GBC005", "GBC009", "GBC013", "GBC019"].map((id) => y.get(id))).size).toBe(1);
    expect(y.get("GBC006")).toBe(y.get("GBC002"));
    expect(new Set(["GBC005", "GBC006", "GBC031", "GBC032"].map((id) => y.get(id))).size).toBe(4);
  });

  it("vizinhança transitiva: tudo o que vem antes e tudo o que vem depois", () => {
    const { antes, depois } = vizinhancaTransitiva("GBC009", RELACOES);
    expect([...antes].sort()).toEqual(["GBC001", "GBC005"]);
    expect([...depois].sort()).toEqual(["GBC013", "GBC019"]);
  });

  it("foco padrão: a regra da tela entre as que têm relação, antes de uma solta", () => {
    const comSolta = [disc("GBC000", 1), ...DISCIPLINAS];
    const primeira = (ds: DisciplinaMatriz[]) => ds[0];
    expect(focoComRelacao(comSolta, RELACOES, primeira)?.id).toBe("GBC001");
    expect(focoComRelacao(comSolta, RELACOES)?.id).toBe("GBC001");
    expect(focoComRelacao([disc("GBC000", 1)], [], primeira)?.id).toBe("GBC000");
  });
});

function turma(codigo: string, horarios: Array<[string, string, string]>, extra: Partial<TurmaDaSemana> = {}): TurmaDaSemana {
  return {
    vinculoId: `v-${codigo}`,
    ofertaId: `o-${codigo}`,
    disciplinaId: codigo,
    codigo,
    nome: `Disciplina ${codigo}`,
    turma: "A",
    sala: null,
    professor: null,
    modalidade: null,
    cor: "blue",
    horarios: horarios.map(([diaSemana, horaInicio, horaFim]) => ({
      diaSemana: diaSemana as TurmaDaSemana["horarios"][number]["diaSemana"],
      horaInicio,
      horaFim,
    })),
    cargaHoraria: 60,
    disponivel: true,
    motivoIndisponivel: null,
    bloqueada: false,
    requisitosPendentes: [],
    vagas: null,
    vagasOcupadas: null,
    equivalente: null,
    valeComo: null,
    ...extra,
  };
}

const noLugarDe = (origem: string, curso = "Ciência da Computação"): TurmaDaSemana["equivalente"] => ({
  equivalenciaId: `eq-${origem}`,
  origem: { id: origem, codigo: origem, nome: `Disciplina ${origem}` },
  curso,
});

describe("montarSemana", () => {
  const plano = [
    turma("GBC013", [
      ["SEGUNDA", "08:00", "10:00"],
      ["QUARTA", "08:00", "10:00"],
    ]),
    turma("GBC005", [
      ["SEGUNDA", "09:00", "11:00"],
      ["QUARTA", "10:00", "12:00"],
    ]),
    turma("GBC006", [["SEXTA", "14:00", "16:00"]]),
    turma("GBC099", [["TERCA", "08:00", "10:00"]], { disponivel: false, motivoIndisponivel: "Esta turma foi desativada pela coordenação." }),
  ];
  const semana = montarSemana(plano);

  it("conflito por horário, com o trecho que choca; na quarta as aulas só se encostam", () => {
    expect(semana.conflitos).toHaveLength(1);
    expect(semana.conflitos[0]!.turmas.map((t) => t.codigo)).toEqual(["GBC013", "GBC005"]);
    expect(descreverJanelas(semana.conflitos[0]!.janelas)).toBe("Segunda, 09:00–10:00");
    expect(horariosNoConflito(semana.conflitos[0]!, "o-GBC005")).toBe("Seg 09:00–11:00");
  });

  it("o bloco diz com quem conflita, pelo nome; os dias contam aulas e conflitos", () => {
    const seg = semana.blocos.filter((b) => b.dia === "Seg");
    expect(seg.map((b) => b.conflito)).toEqual([
      "Conflita com GBC005 Disciplina GBC005 (09:00–11:00)",
      "Conflita com GBC013 Disciplina GBC013 (08:00–10:00)",
    ]);
    expect(semana.blocos.find((b) => b.dia === "Qua" && b.codigo === "GBC005")!.conflito).toBeNull();
    expect(semana.porDia.Seg).toEqual({ aulas: 2, conflitos: 1 });
    expect(semana.porDia.Qua).toEqual({ aulas: 2, conflitos: 0 });
  });

  it("indisponíveis ficam fora da agenda e das horas", () => {
    expect(semana.indisponiveis.map((t) => t.codigo)).toEqual(["GBC099"]);
    expect(semana.blocos.some((b) => b.codigo === "GBC099")).toBe(false);
    expect(resumoDaSemana(semana)).toBe("3 disciplinas · 10 h");
  });

  it("choque antes de adicionar, pelo nome; a mesma disciplina não conta (troca de turma)", () => {
    const outra = { disciplinaId: "GBC019", horarios: [{ diaSemana: "SEGUNDA" as const, horaInicio: "08:00", horaFim: "09:00" }] };
    expect(conflitoComSemana(outra, plano)).toEqual([
      { chave: "o-GBC013", codigo: "GBC013", nome: "Disciplina GBC013", quando: "Seg 08:00–10:00" },
    ]);
    const trocaDe005 = { disciplinaId: "GBC005", horarios: outra.horarios };
    expect(conflitoComSemana(trocaDe005, plano)!.map((c) => c.codigo)).toEqual(["GBC013"]);
    const duas = { disciplinaId: "GBC019", horarios: [{ diaSemana: "SEGUNDA" as const, horaInicio: "08:30", horaFim: "09:30" }] };
    expect(conflitoComSemana(duas, plano)!.map((c) => [c.codigo, c.quando])).toEqual([
      ["GBC013", "Seg 08:00–10:00"],
      ["GBC005", "Seg 09:00–11:00"],
    ]);
    const semChoque = { disciplinaId: "GBC019", horarios: [{ diaSemana: "SABADO" as const, horaInicio: "08:00", horaFim: "09:00" }] };
    expect(conflitoComSemana(semChoque, plano)).toBeNull();
  });

  it("horários formatados e o dia de abertura", () => {
    expect(formatarHorarios(plano[0]!.horarios)).toBe("Seg, Qua 08:00–10:00");
    expect(formatarHorarios(plano[1]!.horarios)).toBe("Seg 09:00–11:00 · Qua 10:00–12:00");
    expect(diaDeHoje(new Date(2026, 9, 11))).toBe("Seg");
    expect(diaDeHoje(new Date(2026, 9, 14))).toBe("Qua");
    expect(diaDeHojeNoFuso(new Date(Date.UTC(2026, 9, 15, 2)))).toBe("Qua");
    expect(diaDeHojeNoFuso(new Date(Date.UTC(2026, 9, 18, 15)))).toBe("Seg");
    expect(hojeNoFuso(new Date(Date.UTC(2026, 9, 15, 2)))).toBe("Qua");
    expect(hojeNoFuso(new Date(Date.UTC(2026, 9, 18, 15)))).toBeNull();
  });

  it("hoje sem aula mostra o próximo dia com aula", () => {
    expect(aulasDoDia(semana, "Seg")).toMatchObject({ dia: "Seg", hoje: true });
    const quinta = aulasDoDia(semana, "Qui");
    expect(quinta).toMatchObject({ dia: "Sex", hoje: false });
    expect(quinta!.blocos.map((b) => b.codigo)).toEqual(["GBC006"]);
    expect(aulasDoDia(montarSemana([]), "Seg")).toBeNull();
  });

  it("a carga das disciplinas da semana e o máximo por semestre do SIE", () => {
    expect(semana.cargaHoraria).toBe(180);
    const repetida = turma("GBC013", [["SABADO", "08:00", "10:00"]], { ofertaId: "o-GBC013-B", vinculoId: "v-GBC013-B" });
    expect(montarSemana([...plano, repetida]).cargaHoraria).toBe(180);
    expect(avisoDoMaximoSemestral(180, null)).toBeNull();
    expect(avisoDoMaximoSemestral(612, 612)).toBeNull();
    expect(avisoDoMaximoSemestral(660, 612)).toBe(
      "A carga horária das disciplinas da semana soma 660 h, acima do máximo de 612 h por semestre do seu currículo.",
    );
  });

  it("a sala do bloco é a da aula; sem ela, a da oferta", () => {
    const t = turma("GBC062", [], {
      sala: "1B 206 e 1B 208",
      horarios: [
        { diaSemana: "TERCA", horaInicio: "13:10", horaFim: "14:50", sala: "1B 206" },
        { diaSemana: "QUINTA", horaInicio: "16:50", horaFim: "18:30", sala: null },
      ],
    });
    expect(montarSemana([t]).blocos.map((b) => [b.dia, b.sala])).toEqual([
      ["Ter", "1B 206"],
      ["Qui", "1B 206 e 1B 208"],
    ]);
  });
});

describe("conflitos por horário", () => {
  const noite = (codigo: string, ...dias: string[]) =>
    turma(
      codigo,
      dias.map((d): [string, string, string] => [d, "19:00", "20:40"]),
    );

  it("três turmas no mesmo horário são um conflito só", () => {
    const s = montarSemana([noite("GSI007", "QUINTA"), noite("GSI014", "QUINTA"), noite("GSI013", "QUINTA")]);
    expect(s.conflitos).toHaveLength(1);
    expect(s.conflitos[0]!.turmas.map((t) => t.codigo)).toEqual(["GSI007", "GSI014", "GSI013"]);
    expect(descreverJanelas(s.conflitos[0]!.janelas, "curta")).toBe("Qui 19:00–20:40");
    expect(s.porDia.Qui).toEqual({ aulas: 3, conflitos: 1 });
  });

  it("o mesmo grupo na terça e na quinta conta uma vez, com as duas janelas", () => {
    const s = montarSemana([noite("GSI006", "TERCA", "QUINTA"), noite("GSI011", "TERCA", "QUINTA")]);
    expect(s.conflitos).toHaveLength(1);
    expect(descreverJanelas(s.conflitos[0]!.janelas)).toBe("Terça e Quinta, 19:00–20:40");
    expect(descreverJanelas(s.conflitos[0]!.janelas, "curta")).toBe("Ter e Qui 19:00–20:40");
    expect(horariosNoConflito(s.conflitos[0]!, "o-GSI006")).toBe("Ter, Qui 19:00–20:40");
    expect([s.porDia.Ter.conflitos, s.porDia.Qui.conflitos]).toEqual([1, 1]);
  });

  it("grupos diferentes são conflitos diferentes, na ordem da semana", () => {
    const s = montarSemana([noite("GSI007", "QUARTA", "QUINTA"), noite("GSI012", "QUARTA"), noite("GSI014", "QUINTA")]);
    expect(s.conflitos.map((c) => [descreverJanelas(c.janelas, "curta"), c.turmas.map((t) => t.codigo).join("+")])).toEqual([
      ["Qua 19:00–20:40", "GSI007+GSI012"],
      ["Qui 19:00–20:40", "GSI007+GSI014"],
    ]);
  });

  it("mesmo grupo com horários diferentes em cada dia: os horários vêm separados", () => {
    const h = (codigo: string) =>
      turma(codigo, [
        ["TERCA", "19:00", "20:40"],
        ["QUINTA", "20:50", "22:30"],
      ]);
    const s = montarSemana([h("GSI005"), h("GSI031")]);
    expect(s.conflitos).toHaveLength(1);
    expect(descreverJanelas(s.conflitos[0]!.janelas)).toBe("Terça, 19:00–20:40; Quinta, 20:50–22:30");
    expect(descreverJanelas(s.conflitos[0]!.janelas, "curta")).toBe("Ter 19:00–20:40 · Qui 20:50–22:30");
  });

  it("cadeia A com B e B com C: um conflito com a faixa inteira, e A não diz que choca com C", () => {
    const s = montarSemana([
      turma("GBC001", [["SEGUNDA", "08:00", "10:00"]]),
      turma("GBC002", [["SEGUNDA", "09:00", "11:00"]]),
      turma("GBC003", [["SEGUNDA", "10:30", "12:00"]]),
    ]);
    expect(s.conflitos).toHaveLength(1);
    expect(s.conflitos[0]!.turmas.map((t) => t.codigo)).toEqual(["GBC001", "GBC002", "GBC003"]);
    expect(descreverJanelas(s.conflitos[0]!.janelas)).toBe("Segunda, 08:00–12:00");
    const a = s.blocos.find((b) => b.codigo === "GBC001")!;
    expect(a.conflito).toBe("Conflita com GBC002 Disciplina GBC002 (09:00–11:00)");
    expect(horariosNoConflito(s.conflitos[0]!, "o-GBC003")).toBe("Seg 10:30–12:00");
  });

  it("aulas que só se encostam não chocam e ficam em linhas separadas", () => {
    const s = montarSemana([
      turma("GBC001", [["SEGUNDA", "08:00", "10:00"]]),
      turma("GBC002", [["SEGUNDA", "10:00", "12:00"]]),
    ]);
    expect(s.conflitos).toHaveLength(0);
    expect(faixasDoDia(s.blocos, "Seg").map((f) => [f.inicio, f.fim, f.conflito])).toEqual([
      ["08:00", "10:00", false],
      ["10:00", "12:00", false],
    ]);
    expect(faixasDoDia(s.blocos, "Ter")).toEqual([]);
  });

  it("a turma com duas aulas na mesma faixa aparece uma vez no conflito", () => {
    const s = montarSemana([
      turma("GBC001", [
        ["SEGUNDA", "08:00", "09:00"],
        ["SEGUNDA", "09:00", "10:00"],
      ]),
      turma("GBC002", [["SEGUNDA", "08:30", "09:30"]]),
    ]);
    expect(s.conflitos).toHaveLength(1);
    expect(s.conflitos[0]!.turmas.map((t) => t.codigo)).toEqual(["GBC001", "GBC002"]);
    expect(s.conflitos[0]!.blocos).toHaveLength(3);
    expect(horariosNoConflito(s.conflitos[0]!, "o-GBC001")).toBe("Seg 08:00–09:00 · Seg 09:00–10:00");
    const b = s.blocos.find((x) => x.codigo === "GBC002")!;
    expect(b.conflito).toBe("Conflita com GBC001 Disciplina GBC001 (08:00–09:00, 09:00–10:00)");
  });
});

describe("próximos passos", () => {
  it("período cursado lido como ano e semestre", () => {
    expect(lerPeriodoCursado("2024/1")).toEqual({ ano: 2024, semestre: 1 });
    expect(lerPeriodoCursado(" 2025-02 ")).toEqual({ ano: 2025, semestre: 2 });
    expect(lerPeriodoCursado("2025.2")).toEqual({ ano: 2025, semestre: 2 });
    expect(lerPeriodoCursado("segundo de 2025")).toBeNull();
    expect(lerPeriodoCursado(null)).toBeNull();
  });

  it("só conta Cursando com período cursado arquivado", () => {
    const registros = [
      { status: "CURSANDO", periodoCursado: "2025/2" },
      { status: "CURSANDO", periodoCursado: "2026/1" },
      { status: "CURSANDO", periodoCursado: null },
      { status: "APROVADA", periodoCursado: "2025/2" },
    ];
    expect(cursandoComPeriodoEncerrado(registros, [{ ano: 2025, semestre: 2 }])).toBe(1);
  });

  const base: SituacaoDoAluno = {
    temMatriz: true,
    registros: 10,
    periodo: { id: "p1", nome: "2026/1" },
    turmasNaSemana: 3,
    conflitos: 1,
    cursandoParaRegistrar: 2,
    podeCursarComOferta: 5,
  };

  it("ordem e textos dos passos", () => {
    expect(proximosPassos(base).map((p) => p.texto)).toEqual([
      "1 conflito na sua semana de 2026/1",
      "Veja as turmas que você pode cursar",
      "Registre o resultado de 2 disciplinas cursando",
    ]);
    expect(proximosPassos(base)[1]!.meta).toBe("5 obrigatórias com turma em 2026/1.");
    expect(proximosPassos(base)[2]!.href).toBe("/aluno/matriz?status=cursando");
  });

  it("sem histórico e sem semana; sem período publicado, os passos do período somem", () => {
    const novo = { ...base, registros: 0, turmasNaSemana: 0, conflitos: 0, cursandoParaRegistrar: 0, podeCursarComOferta: 1 };
    expect(proximosPassos(novo).map((p) => p.chave)).toEqual(["registrar-historico", "montar-semana", "ver-turmas"]);
    expect(proximosPassos(novo)[2]!.meta).toBe("1 obrigatória com turma em 2026/1.");
    expect(proximosPassos({ ...novo, periodo: null }).map((p) => p.chave)).toEqual(["registrar-historico"]);
  });

  it("sem matriz publicada, não pede para registrar o histórico", () => {
    const semMatriz = { ...base, temMatriz: false, registros: 0, periodo: null, conflitos: 0, cursandoParaRegistrar: 0 };
    expect(proximosPassos(semMatriz)).toEqual([]);
  });
});

describe("ofertas", () => {
  it("Posso cursar esconde só bloqueadas e aprovadas", () => {
    const todos = ["APROVADA", "BLOQUEADA", "REPROVADA", "CURSANDO", "LIBERADA", "PENDENTE", undefined] as const;
    expect(todos.map((p) => possoCursar(p))).toEqual([false, false, true, true, true, true, true]);
  });

  it("busca por código, nome ou professor, sem acento", () => {
    const o = { codigo: "GBC013", nome: "Análise de Algoritmos", professor: "Profa. Ana Souza" };
    expect(casaBusca(o, "gbc01")).toBe(true);
    expect(casaBusca(o, "analise")).toBe(true);
    expect(casaBusca(o, "SOUZA")).toBe(true);
    expect(casaBusca(o, "cálculo")).toBe(false);
    expect(casaBusca(o, "  ")).toBe(true);
  });

  it("grupos por período recomendado, com Outras no fim", () => {
    const grupos = agruparPorPeriodoRecomendado([{ p: 4 }, { p: 0 }, { p: 2 }, { p: 4 }], (x) => x.p);
    expect(grupos.map((g) => [g.chave, g.rotulo, g.itens.length])).toEqual([
      ["periodo-2", "2º período", 1],
      ["periodo-4", "4º período", 2],
      ["outras", "Outras", 1],
    ]);
  });

  it("o botão da turma: adicionar, remover ou trocar; período não publicado, nenhum", () => {
    const semana = [turma("GBC013", [["SEGUNDA", "08:00", "10:00"]])];
    expect(acaoDaOferta({ id: "o-GBC013", disciplinaId: "GBC013" }, semana, true)).toEqual({ tipo: "remover", vinculoId: "v-GBC013" });
    expect(acaoDaOferta({ id: "o-GBC013-B", disciplinaId: "GBC013" }, semana, true)).toEqual({
      tipo: "trocar",
      vinculoId: "v-GBC013",
      turmaAtual: "Turma A",
    });
    expect(acaoDaOferta({ id: "o-GBC005", disciplinaId: "GBC005" }, semana, true)).toEqual({ tipo: "adicionar" });
    expect(acaoDaOferta({ id: "o-GBC005", disciplinaId: "GBC005" }, semana, false)).toBeNull();
  });

  it("trocar turma: as outras turmas da disciplina, as sem choque primeiro", () => {
    const semana = [turma("GBC013", [["SEGUNDA", "08:00", "10:00"]]), turma("GBC005", [["TERCA", "08:00", "10:00"]])];
    const h = (diaSemana: "TERCA" | "QUINTA") => [{ diaSemana, horaInicio: "08:00", horaFim: "10:00" }];
    const ofertas = [
      { id: "o-GBC013", disciplinaId: "GBC013", horarios: h("QUINTA") },
      { id: "o-GBC013-B", disciplinaId: "GBC013", horarios: h("TERCA") },
      { id: "o-GBC013-C", disciplinaId: "GBC013", horarios: h("QUINTA") },
      { id: "o-GBC006", disciplinaId: "GBC006", horarios: h("QUINTA") },
    ];
    const alt = alternativasDeTurma(semana[0]!, ofertas, semana);
    expect(alt.map((a) => [a.oferta.id, a.conflito])).toEqual([
      ["o-GBC013-C", null],
      ["o-GBC013-B", [{ chave: "o-GBC005", codigo: "GBC005", nome: "Disciplina GBC005", quando: "Ter 08:00–10:00" }]],
    ]);
  });

  it("a turma equivalente ocupa o lugar da disciplina de origem", () => {
    const eq = turma("GBC066", [["SEGUNDA", "08:00", "10:00"]], { turma: "C", equivalente: noLugarDe("GSI011") });
    const semana = [eq];
    expect(acaoDaOferta({ id: "o-GSI011", disciplinaId: "GSI011" }, semana, true)).toEqual({
      tipo: "trocar",
      vinculoId: "v-GBC066",
      turmaAtual: "GBC066, turma C",
    });
    expect(conflitoComSemana({ disciplinaId: "GSI011", horarios: eq.horarios }, semana)).toBeNull();
    const h = [{ diaSemana: "QUINTA" as const, horaInicio: "08:00", horaFim: "10:00" }];
    const ofertas = [
      { id: "o-GSI011", disciplinaId: "GSI011", horarios: h },
      { id: "o-GBC066-D", disciplinaId: "GBC066", horarios: h },
    ];
    expect(alternativasDeTurma(eq, ofertas, semana).map((a) => a.oferta.id)).toEqual(["o-GSI011"]);
    expect(montarSemana(semana).blocos.map((b) => b.equivale)).toEqual(["GSI011"]);
  });
});

describe("perfil", () => {
  const matrizes = [
    { id: "si-2019", anoInicio: 2019 },
    { id: "si-2024", anoInicio: 2024 },
    { id: "si-2022", anoInicio: 2022 },
  ];

  it("sugere a matriz vigente no ano de ingresso; antes de todas, a mais antiga", () => {
    expect(sugerirMatriz(matrizes, 2023)).toBe("si-2022");
    expect(sugerirMatriz(matrizes, 2024)).toBe("si-2024");
    expect(sugerirMatriz(matrizes, 2010)).toBe("si-2019");
    expect(sugerirMatriz(matrizes, null)).toBeNull();
    expect(sugerirMatriz([], 2024)).toBeNull();
  });

  it("primeiro nome para a saudação", () => {
    expect(primeiroNome("  Ana Lima Souza ")).toBe("Ana");
  });

  it("ano de ingresso: vazio vale, texto e ano fora da faixa não", () => {
    expect(anoIngressoSchema.safeParse(lerAno("")).success).toBe(true);
    expect(anoIngressoSchema.safeParse(lerAno(" 2024 ")).success).toBe(true);
    expect(anoIngressoSchema.safeParse(lerAno("24a")).error?.errors[0]?.message).toBe("Use o ano com 4 dígitos, como 2024.");
    expect(anoIngressoSchema.safeParse(lerAno("1890")).error?.errors[0]?.message).toBe("Ano de ingresso inválido.");
  });
});

describe("equivalências", () => {
  const disc = (id: string, codigo: string, horas: number, curso: string) => ({
    id,
    codigo,
    nome: `Disciplina ${codigo}`,
    cargaHoraria: horas,
    periodoRecomendado: 1,
    tipo: "OBRIGATORIA" as const,
    cor: null,
    matriz: { id: "m", nome: "Matriz", anoInicio: 2024, curso: { id: curso, nome: curso, codigo: curso, universidade: { sigla: "UFU" } } },
  });

  it("carga aproveitada: a da análise ou a soma da origem; lados descritos em uma linha", () => {
    const total = equivalenciaDoAluno({
      id: "e1",
      tipo: "TOTAL",
      cargaHoraria: null,
      observacoes: "  ",
      origem: [disc("a", "GSI001", 60, "SI")],
      equivalentes: [disc("b", "FACOM31102", 30, "BCC"), disc("c", "FACOM31103", 30, "BCC")],
    });
    expect(total.horas).toBe(60);
    expect(total.observacoes).toBeNull();
    expect(descreverLado(total.equivalentes)).toBe("FACOM31102 Disciplina FACOM31102 + FACOM31103 Disciplina FACOM31103");
    expect(combinadas(total)).toBe(2);
    expect(coberturaDeCarga(total)).toEqual({ percentual: 100, texto: "Cumpre 60 h para aproveitar 60 h." });

    const parcial = equivalenciaDoAluno({
      id: "e2",
      tipo: "PARCIAL",
      cargaHoraria: 30,
      observacoes: null,
      origem: [disc("a", "GSI001", 60, "SI")],
      equivalentes: [disc("b", "FACOM39", 30, "BCC")],
    });
    expect(parcial.horas).toBe(30);
    expect(combinadas(parcial)).toBeNull();
    expect(coberturaDeCarga(parcial)?.percentual).toBe(50);
  });
});

describe("onde mais cursar", () => {
  const SI = "Sistemas de Informação - Demonstração";
  const BCC = "Ciência da Computação";
  const disciplina = (codigo: string, horas = 60, curso = BCC): DisciplinaNaEquivalencia => ({
    id: codigo,
    codigo,
    nome: `Disciplina ${codigo}`,
    horas,
    cor: "blue",
    periodo: 1,
    optativa: false,
    curso,
    matriz: "Matriz",
    cursoCurriculo: `${curso}, currículo 2024-1`,
  });
  const equivalencia = (
    id: string,
    origem: DisciplinaNaEquivalencia[],
    equivalentes: DisciplinaNaEquivalencia[],
    tipo: "TOTAL" | "PARCIAL" = "TOTAL",
  ): EquivalenciaDoAluno => ({ id, tipo, horas: 60, observacoes: null, origem, equivalentes });
  const turmaEq = (
    disciplinaId: string,
    horarios: Array<[string, string, string]>,
    extra: { turma?: string; curso?: string; ano?: number; semestre?: number; publicado?: boolean; campus?: string } = {},
  ): TurmaEquivalente => ({
    id: `t-${disciplinaId}-${extra.turma ?? "C"}`,
    disciplinaId,
    turma: extra.turma ?? "C",
    professor: null,
    sala: null,
    campus: extra.campus ?? null,
    modalidade: null,
    vagas: null,
    vagasOcupadas: null,
    soAlunosDoCurso: false,
    horarios: turma("x", horarios).horarios,
    periodo: {
      id: `p-${extra.curso ?? BCC}`,
      nome: "2026/1",
      ano: extra.ano ?? 2026,
      semestre: extra.semestre ?? 1,
      publicado: extra.publicado ?? true,
      curso: extra.curso ?? BCC,
    },
  });

  const semana = [
    turma("GSI023", [
      ["TERCA", "20:50", "22:30"],
      ["SEXTA", "19:00", "20:40"],
    ]),
    turma("GSI035", [
      ["TERCA", "20:50", "22:30"],
      ["QUARTA", "19:00", "20:40"],
    ]),
    turma("GSI028", [
      ["TERCA", "19:00", "20:40"],
      ["SEXTA", "20:50", "22:30"],
    ]),
  ];
  const atual = semana[0]!;
  const gsi023 = disciplina("GSI023", 60, SI);
  const periodo = { ano: 2026, semestre: 1 };
  const calcular = (dados: Partial<DadosOndeMaisCursar>, situacao: Record<string, ProgressoDisciplina> = {}) =>
    ondeMaisCursar({
      atual,
      semana,
      ofertas: [] as Array<{ id: string; disciplinaId: string; horarios: TurmaDaSemana["horarios"] }>,
      dados: { origens: ["GSI023"], equivalencias: [], turmas: [], comTurma: [], doCurriculo: {}, ...dados },
      periodo,
      situacao,
    });

  it("as linhas do currículo por disciplina, com outro campus por último", () => {
    const origem = { codigo: "GSI006", nome: "Estatística", matriz: { nome: "BSI 2022-2" } };
    const linha = (id: string, motivo: "SEM_MATRIZ" | "OUTRO_CAMPUS", itens: string[], campus: string | null = null) => ({
      id,
      motivo,
      campus,
      origem,
      itens: itens.map((codigo) => ({ codigo, nome: `Nome ${codigo}` })),
    });
    expect(
      agruparDoCurriculo([
        linha("a", "OUTRO_CAMPUS", ["GSI601"], "Monte Carmelo"),
        linha("b", "SEM_MATRIZ", ["GCC014", "GCC015"]),
        linha("c", "OUTRO_CAMPUS", ["X1"]),
      ]),
    ).toEqual([
      {
        chave: "BSI 2022-2|GSI006",
        codigo: "GSI006",
        nome: "Estatística",
        matriz: "BSI 2022-2",
        alternativas: ["GCC014 Nome GCC014 + GCC015 Nome GCC015", "GSI601 Nome GSI601 (campus Monte Carmelo)", "X1 Nome X1 (outro campus)"],
      },
    ]);
  });

  it("as linhas do currículo contam como saída, sem turma", () => {
    const sem = calcular({});
    expect([sem.doCurriculo, temEquivalencia(sem)]).toEqual([0, false]);
    const com = calcular({ doCurriculo: { [atual.disciplinaId]: 3 } });
    expect([com.doCurriculo, temEquivalencia(com), com.equivalentes]).toEqual([3, true, []]);
  });

  it("os choques da turma atual e as disciplinas em conflito da semana", () => {
    expect(calcular({}).choques?.map((c) => [c.codigo, c.quando])).toEqual([["GSI035", "Ter 20:50–22:30"]]);
    const fora = turma("GSI099", [["TERCA", "20:50", "22:30"]], { disponivel: false, motivoIndisponivel: "Desativada." });
    expect(disciplinasEmConflito([...semana, fora])).toEqual(["GSI023", "GSI035"]);
  });

  it("só a equivalência com a disciplina na origem", () => {
    const r = calcular({
      equivalencias: [equivalencia("e1", [disciplina("GBC066")], [gsi023])],
      turmas: [turmaEq("GBC066", [["SEGUNDA", "16:50", "18:30"]])],
    });
    expect([r.equivalentes, r.semTurma, r.outrasEquivalencias]).toEqual([[], [], 0]);
  });

  it("só total e de uma disciplina para uma; as outras só na contagem", () => {
    const r = calcular({
      equivalencias: [
        equivalencia("parcial", [gsi023], [disciplina("GBC066")], "PARCIAL"),
        equivalencia("duas-na-origem", [gsi023, disciplina("GSI035", 60, SI)], [disciplina("GBC070")]),
        equivalencia("duas-equivalentes", [gsi023], [disciplina("GBC071"), disciplina("GBC072")]),
      ],
      turmas: [turmaEq("GBC066", [["SEGUNDA", "16:50", "18:30"]])],
    });
    expect(r.equivalentes).toEqual([]);
    expect(r.outrasEquivalencias).toBe(3);
  });

  it("turmas publicadas do mesmo ano e semestre; sem elas, equivalente sem turma", () => {
    const r = calcular({
      equivalencias: [
        equivalencia("e1", [gsi023], [disciplina("GBC066")]),
        { ...equivalencia("e2", [gsi023], [disciplina("GBC067")]), observacoes: "Só no currículo novo." },
        equivalencia("e3", [gsi023], [disciplina("GBC068")]),
      ],
      turmas: [
        turmaEq("GBC066", [["SEGUNDA", "16:50", "18:30"]]),
        turmaEq("GBC067", [["SEGUNDA", "16:50", "18:30"]], { semestre: 2 }),
        turmaEq("GBC068", [["SEGUNDA", "16:50", "18:30"]], { publicado: false }),
      ],
    });
    expect(r.equivalentes.map((o) => o.disciplina.codigo)).toEqual(["GBC066"]);
    expect(r.semTurma.map((s) => [s.disciplina.codigo, s.observacoes])).toEqual([
      ["GBC067", "Só no currículo novo."],
      ["GBC068", null],
    ]);
  });

  it("o conflito conta o resto da semana, sem a turma que sairia", () => {
    const r = calcular({
      equivalencias: [equivalencia("e1", [gsi023], [disciplina("GBC066")]), equivalencia("e2", [gsi023], [disciplina("GBC083")])],
      turmas: [
        turmaEq("GBC066", [["SEXTA", "19:00", "20:40"]]),
        turmaEq("GBC083", [["QUARTA", "19:00", "20:40"]]),
      ],
    });
    expect(r.equivalentes.map((o) => [o.disciplina.codigo, o.conflito?.map((c) => c.codigo) ?? null])).toEqual([
      ["GBC066", null],
      ["GBC083", ["GSI035"]],
    ]);
  });

  it("sem conflito primeiro, depois curso, código e turma; no máximo cinco", () => {
    const codigos = ["GBC070", "GBC071", "GBC072", "GBC073"];
    const r = calcular({
      equivalencias: [
        ...codigos.map((c) => equivalencia(c, [gsi023], [disciplina(c)])),
        equivalencia("si", [gsi023], [disciplina("FACOM32504", 60, SI)]),
      ],
      turmas: [
        turmaEq("GBC070", [["QUARTA", "19:00", "20:40"]]),
        turmaEq("GBC071", [["SEGUNDA", "08:50", "10:40"]], { turma: "D" }),
        turmaEq("GBC071", [["SEGUNDA", "08:50", "10:40"]], { turma: "C" }),
        turmaEq("GBC072", [["QUINTA", "08:50", "10:40"]]),
        turmaEq("GBC073", [["SEXTA", "08:50", "10:40"]]),
        turmaEq("FACOM32504", [["SEXTA", "08:50", "10:40"]], { curso: SI }),
      ],
    });
    expect(r.equivalentes.map((o) => `${o.disciplina.codigo} ${o.turma.turma}`)).toEqual([
      "GBC071 C",
      "GBC071 D",
      "GBC072 C",
      "GBC073 C",
      "FACOM32504 C",
    ]);
    expect(r.equivalentes).toHaveLength(LIMITE_EQUIVALENTES);
    expect(r.maisEquivalentes).toBe(1);
    expect(r.demaisEquivalentes.map((o) => `${o.disciplina.codigo} ${o.turma.turma}`)).toEqual(["GBC070 C"]);
  });

  it("fora: o equivalente que já está na semana, o já aprovado e o de mesmo código", () => {
    const r = calcular(
      {
        equivalencias: [
          equivalencia("na-semana", [gsi023], [disciplina("GSI028", 60, SI)]),
          equivalencia("aprovada", [gsi023], [disciplina("GBC066")]),
          equivalencia("mesmo-codigo", [gsi023], [{ ...disciplina("GSI023"), id: "GSI023-2016" }]),
        ],
        turmas: [turmaEq("GBC066", [["SEGUNDA", "16:50", "18:30"]])],
      },
      { GBC066: "APROVADA" },
    );
    expect([r.equivalentes, r.semTurma]).toEqual([[], []]);
  });

  it("a equivalente com turma que não serve some, em vez de ficar sem horário", () => {
    const equivalencias = [
      equivalencia("e-centro", [gsi023], [disciplina("FCC102")]),
      equivalencia("e-norte", [gsi023], [disciplina("FEC102", 60, "Engenharia de Computação")]),
    ];
    const turmas = [turmaEq("FCC102", [["SEGUNDA", "16:50", "18:30"]], { campus: "Campus Centro" })];
    const r = calcular({ equivalencias, turmas, comTurma: ["FCC102", "FEC102"] });
    expect(r.equivalentes.map((o) => o.disciplina.codigo)).toEqual(["FCC102"]);
    expect(r.semTurma).toEqual([]);
    expect(calcular({ equivalencias, turmas }).semTurma.map((s) => s.disciplina.codigo)).toEqual(["FEC102"]);
  });

  it("carga diferente e o mesmo equivalente por dois caminhos", () => {
    const r = calcular({
      equivalencias: [
        equivalencia("e1", [gsi023], [disciplina("FACOM31103", 90)]),
        equivalencia("e2", [gsi023], [disciplina("FACOM31103", 90)]),
      ],
      turmas: [turmaEq("FACOM31103", [["TERCA", "08:50", "10:40"]])],
    });
    expect(r.equivalentes.map((o) => [o.equivalenciaId, o.cargas])).toEqual([["e1", "Cumpre 90 h para aproveitar 60 h"]]);
  });

  it("a equivalente de duas origens fica só no lugar que a semana escolhe", () => {
    const r = calcular({
      origens: ["GSI023", "GSI020"],
      equivalencias: [
        equivalencia("e23", [gsi023], [disciplina("GBC066")]),
        equivalencia("e20", [disciplina("GSI020", 60, SI)], [disciplina("GBC066")]),
        equivalencia("e23b", [gsi023], [disciplina("GBC067")]),
      ],
      turmas: [turmaEq("GBC066", [["SEGUNDA", "16:50", "18:30"]]), turmaEq("GBC067", [["SEGUNDA", "16:50", "18:30"]])],
    });
    expect(r.equivalentes.map((o) => o.disciplina.codigo)).toEqual(["GBC067"]);
    expect(r.semTurma).toEqual([]);
  });

  it("na turma equivalente: a lista da disciplina de origem, sem a própria turma", () => {
    const naSemana = turma("GBC066", [["TERCA", "20:50", "22:30"]], {
      ofertaId: "t-GBC066-C",
      turma: "C",
      equivalente: noLugarDe("GSI023", BCC),
    });
    const comEquivalente = [naSemana, semana[1]!, semana[2]!];
    const ofertas = [{ id: "o-GSI023", disciplinaId: "GSI023", horarios: turma("x", [["SEGUNDA", "19:00", "20:40"]]).horarios }];
    const equivalencias = [equivalencia("e1", [gsi023], [disciplina("GBC066")]), equivalencia("e2", [gsi023], [disciplina("GBC067")])];
    const daSemana = (turmas: TurmaEquivalente[]) =>
      ondeMaisCursar({
        atual: naSemana,
        semana: comEquivalente,
        ofertas,
        dados: { origens: ["GSI023"], equivalencias, turmas, comTurma: [], doCurriculo: {} },
        periodo,
        situacao: {},
      });

    expect(disciplinasEmConflito(comEquivalente)).toEqual(["GSI023", "GSI035"]);
    const r = daSemana([
      turmaEq("GBC066", [["TERCA", "20:50", "22:30"]]),
      turmaEq("GBC066", [["SEGUNDA", "16:50", "18:30"]], { turma: "D" }),
      turmaEq("GBC067", [["SEGUNDA", "16:50", "18:30"]]),
    ]);
    expect(r.choques?.map((c) => c.codigo)).toEqual(["GSI035"]);
    expect(r.outrasTurmas.map((a) => a.oferta.id)).toEqual(["o-GSI023"]);
    expect(r.equivalentes.map((o) => `${o.disciplina.codigo} ${o.turma.turma}`)).toEqual(["GBC066 D", "GBC067 C"]);
    const so = daSemana([turmaEq("GBC066", [["TERCA", "20:50", "22:30"]])]);
    expect(so.equivalentes).toEqual([]);
    expect(so.semTurma.map((x) => x.disciplina.codigo)).toEqual(["GBC067"]);
  });

  it("as outras turmas da disciplina são as da troca de turma", () => {
    const ofertas = [
      { id: "o-GSI023", disciplinaId: "GSI023", horarios: atual.horarios },
      { id: "o-GSI023-T", disciplinaId: "GSI023", horarios: turma("x", [["SEGUNDA", "19:00", "20:40"]]).horarios },
    ];
    const r = ondeMaisCursar({ atual, semana, ofertas, dados: semOndeMaisCursar(), periodo, situacao: {} });
    expect(r.outrasTurmas).toEqual(alternativasDeTurma(atual, ofertas, semana));
    expect(r.outrasTurmas.map((a) => a.oferta.id)).toEqual(["o-GSI023-T"]);
  });

  it("aviso da matrícula: o escopo do SIE fecha a turma ao curso dela", () => {
    expect(escopoSoDoCurso("Somente alunos do curso podem matr.")).toBe(true);
    expect(escopoSoDoCurso(null)).toBe(false);
    const fechada = (t: string) => ({ ...turmaEq("GBC024", [], { turma: t }), soAlunosDoCurso: true });
    expect(avisoDaMatricula([turmaEq("GBC024", [])])).toBe(AVISO_MATRICULA);
    expect(avisoDaMatricula([fechada("A")])).toBe(`Na matrícula, esta turma aceita só alunos de ${BCC}.`);
    expect(avisoDaMatricula([fechada("A"), fechada("B")])).toBe(`Na matrícula, estas turmas aceitam só alunos de ${BCC}.`);
    expect(avisoDaMatricula([fechada("A"), turmaEq("GBC024", [], { turma: "B" })])).toBe(
      `${AVISO_MATRICULA} A turma A aceita só alunos de ${BCC}.`,
    );
  });

  describe("semana em cima: saídas, prévia e quadro", () => {
    const EC = "Engenharia de Computação";
    const NOMES: Record<string, string> = {
      FSI301: "Banco de Dados I",
      FSI501: "Engenharia de Software",
      FSI502: "Inteligência Artificial",
    };
    const daTurma = (codigo: string, letra: string) => ({
      vinculoId: `v-${codigo}-${letra}`,
      ofertaId: `o-${codigo}-${letra}`,
      nome: NOMES[codigo]!,
      turma: letra,
    });
    const fsi301b = turma(
      "FSI301",
      [
        ["SEGUNDA", "19:00", "20:40"],
        ["SEXTA", "20:50", "22:30"],
      ],
      daTurma("FSI301", "B"),
    );
    const fsi502b = turma(
      "FSI502",
      [
        ["SEGUNDA", "19:00", "20:40"],
        ["QUARTA", "19:00", "20:40"],
      ],
      daTurma("FSI502", "B"),
    );
    const fsi501a = turma(
      "FSI501",
      [
        ["TERCA", "19:00", "20:40"],
        ["QUINTA", "19:00", "20:40"],
      ],
      daTurma("FSI501", "A"),
    );
    const semanaHs = [fsi301b, fsi502b, fsi501a];
    const oferta = (codigo: string, letra: string, horarios: Array<[string, string, string]>) => ({
      id: `o-${codigo}-${letra}`,
      disciplinaId: codigo,
      turma: letra,
      sala: null,
      vagas: null,
      vagasOcupadas: null,
      professor: null,
      modalidade: null,
      horarios: turma("x", horarios).horarios,
      disciplina: { id: codigo, codigo, nome: NOMES[codigo] ?? `Disciplina ${codigo}`, cor: "blue" as const, cargaHoraria: 60 },
    });
    const ofertas = [
      oferta("FSI301", "A", [
        ["TERCA", "19:00", "20:40"],
        ["QUINTA", "19:00", "20:40"],
      ]),
      oferta("FSI301", "B", [
        ["SEGUNDA", "19:00", "20:40"],
        ["SEXTA", "20:50", "22:30"],
      ]),
      oferta("FSI301", "C", [["QUINTA", "19:00", "20:40"]]),
      oferta("FSI501", "A", [
        ["TERCA", "19:00", "20:40"],
        ["QUINTA", "19:00", "20:40"],
      ]),
      oferta("FSI502", "A", [
        ["SEGUNDA", "20:50", "22:30"],
        ["QUARTA", "20:50", "22:30"],
      ]),
      oferta("FSI502", "B", [
        ["SEGUNDA", "19:00", "20:40"],
        ["QUARTA", "19:00", "20:40"],
      ]),
      oferta("FSI503", "A", [["QUARTA", "19:00", "20:40"]]),
      oferta("FSI504", "A", [
        ["TERCA", "20:50", "22:30"],
        ["QUARTA", "20:00", "21:40"],
      ]),
      oferta("FSI505", "A", [
        ["SEGUNDA", "20:50", "22:30"],
        ["SEXTA", "19:00", "20:40"],
      ]),
      oferta("FSI603", "A", [
        ["SEGUNDA", "20:50", "22:30"],
        ["QUARTA", "20:50", "22:30"],
      ]),
      oferta("FSI110", "A", [["TERCA", "08:00", "09:40"]]),
      oferta("FSI201", "A", [["QUINTA", "14:00", "15:40"]]),
    ];
    const porId = (id: string) => ofertas.find((o) => o.id === id)!;
    const fsi301 = disciplina("FSI301", 60, SI);
    const dados: DadosOndeMaisCursar = {
      doCurriculo: {},
      comTurma: [],
      origens: ["FSI301", "FSI502"],
      equivalencias: [
        equivalencia("e-fcc301", [fsi301], [disciplina("FCC301", 90)]),
        equivalencia("e-fcc305", [fsi301], [disciplina("FCC305")]),
        equivalencia("e-fec310", [fsi301], [disciplina("FEC310", 60, EC)]),
      ],
      turmas: [
        turmaEq(
          "FCC301",
          [
            ["SEGUNDA", "14:00", "15:40"],
            ["QUARTA", "14:00", "15:40"],
          ],
          { turma: "A" },
        ),
        { ...turmaEq("FCC301", [["TERCA", "08:00", "09:40"]], { turma: "C" }), vagas: 40, vagasOcupadas: 40 },
        turmaEq("FCC305", [["SEXTA", "14:00", "15:40"]], { turma: "A" }),
        turmaEq("FEC310", [["QUINTA", "16:00", "17:40"]], { turma: "A", curso: EC }),
        turmaEq("FEC310", [["TERCA", "19:00", "20:40"]], { turma: "B", curso: EC }),
        turmaEq("FEC310", [["SABADO", "08:00", "11:40"]], { turma: "C", curso: EC }),
      ],
    };
    const ondeDe = (t: TurmaDaSemana) => ondeMaisCursar({ atual: t, semana: semanaHs, ofertas, dados, periodo, situacao: {} });
    const vista = { inicio: "19:00", fim: "22:30" };

    it("o conflito tem título e nomes, e as saídas são 9, com 6 sem conflito", () => {
      const [conflito] = montarSemana(semanaHs).conflitos;
      expect(tituloDoConflito(conflito!.janelas)).toBe("Conflito de segunda, 19:00–20:40");
      expect(nomesDoConflito(conflito!)).toBe("FSI301 Banco de Dados I e FSI502 Inteligência Artificial, as duas na Turma B");
      const s = saidasDoConflito(conflito!, ondeDe);
      expect([s.total, s.semConflito]).toEqual([9, 6]);
      expect(resumoDasSaidas(s)).toBe("Das 9 saídas, 6 não têm conflito.");
      const ids = (x: typeof s) => x.primeiras.map((p) => (p.tipo === "turma" ? p.alternativa.oferta.id : p.opcao.turma.id));
      expect(ids(s)).toEqual(["o-FSI502-A", "t-FCC301-A"]);
      expect(ids(saidasDoConflito(conflito!, ondeDe, 3))).toEqual(["o-FSI502-A", "t-FCC301-A", "t-FCC305-A"]);
      expect(turmaCheia(dados.turmas[1]!)).toBe(true);
      expect(turmaCheia(dados.turmas[0]!)).toBe(false);
      expect(turmaCheia({ vagas: 0, vagasOcupadas: 0 })).toBe(false);
    });

    it("o resumo das saídas com uma, nenhuma ou todas sem conflito", () => {
      expect(
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [3, 3],
          [2, 0],
          [5, 1],
        ].map(([total, semConflito]) => resumoDasSaidas({ total: total!, semConflito: semConflito! })),
      ).toEqual([
        "Não há outra turma nem turma equivalente para trocar.",
        "A única saída também tem conflito.",
        "A única saída não tem conflito.",
        "As 3 saídas não têm conflito.",
        "Das 2 saídas, nenhuma fica sem conflito.",
        "Das 5 saídas, 1 não tem conflito.",
      ]);
    });

    it("Sem conflito: as turmas fora da semana que não chocam com ela", () => {
      expect(ofertas.filter((o) => cabeNaSemana(o, semanaHs)).map((o) => o.id)).toEqual([
        "o-FSI502-A",
        "o-FSI505-A",
        "o-FSI603-A",
        "o-FSI110-A",
        "o-FSI201-A",
      ]);
    });

    it("a prévia de adicionar diz o horário e o que deixa de caber", () => {
      const previa = { tipo: "adicionar" as const, entra: candidataDaOferta(porId("o-FSI505-A")) };
      const efeito = efeitoDaPrevia({ semana: semanaHs, previa, universo: ofertas });
      expect([efeito.choques, efeito.resolvidos, efeito.passamACaber]).toEqual([null, [], []]);
      expect(efeito.deixamDeCaber.map((t) => [t.chave, t.resolveria])).toEqual([
        ["o-FSI502-A", true],
        ["o-FSI603-A", false],
      ]);
      expect(textoDaPrevia(previa, efeito)).toEqual({
        principal: "Prévia: FSI505 Turma A, Seg 20:50–22:30 e Sex 19:00–20:40. Sem conflito.",
        efeitos:
          "Deixam de caber FSI502 Inteligência Artificial (Turma A), que resolveria o conflito, e FSI603 Disciplina FSI603 (Turma A).",
      });
      expect(
        blocosDaPrevia(semanaHs, previa)
          .filter((b) => b.previa === "entra")
          .map((b) => b.dia),
      ).toEqual(["Seg", "Sex"]);
    });

    it("a prévia de uma turma que choca entra no bloco do conflito", () => {
      const previa = { tipo: "adicionar" as const, entra: candidataDaOferta(porId("o-FSI503-A")) };
      const efeito = efeitoDaPrevia({ semana: semanaHs, previa, universo: ofertas });
      expect(textoDaPrevia(previa, efeito)).toEqual({
        principal: "Prévia: FSI503 Turma A, Qua 19:00–20:40. Conflita com FSI502 Inteligência Artificial (Qua 19:00–20:40).",
        efeitos: null,
      });
      const qua = blocosDaPrevia(semanaHs, previa).filter((b) => b.dia === "Qua");
      expect(qua.map((b) => b.grupo?.blocos.map((x) => x.codigo))).toEqual([["FSI502", "FSI503"]]);
    });

    it("a prévia da troca resolve o conflito e marca a turma que sai", () => {
      const previa = { tipo: "trocar" as const, sai: fsi502b, entra: candidataDaOferta(porId("o-FSI502-A")) };
      const efeito = efeitoDaPrevia({ semana: semanaHs, previa, universo: ofertas });
      expect(efeito.resolvidos.map((c) => c.chave)).toEqual(["o-FSI301-B+o-FSI502-B"]);
      expect(efeito.deixamDeCaber.map((t) => t.chave)).toEqual(["o-FSI505-A", "o-FSI603-A"]);
      expect(efeito.passamACaber.map((t) => t.chave)).toEqual(["o-FSI503-A"]);
      expect(textoDaPrevia(previa, efeito).principal).toBe(
        "Prévia: FSI502 Turma A no lugar da Turma B, Seg e Qua 20:50–22:30. Resolve o conflito de segunda.",
      );
      const blocos = blocosDaPrevia(semanaHs, previa);
      expect(blocos.filter((b) => b.previa === "entra").map((b) => b.dia)).toEqual(["Seg", "Qua"]);
      expect(blocos.find((b) => b.codigo === "FSI301" && b.dia === "Seg")?.nota).toBe("FSI502 sai");
      expect(blocos.filter((b) => b.previa === "sai").map((b) => [b.dia, b.inicio])).toEqual([["Qua", "19:00"]]);
      expect(blocos.some((b) => b.grupo)).toBe(false);
    });

    it("outra turma de uma disciplina que fica na semana só entra no efeito se resolveria um conflito", () => {
      const universo = [...ofertas, oferta("FSI301", "D", [["QUARTA", "19:00", "20:40"]])];
      const troca = { tipo: "trocar" as const, sai: fsi502b, entra: candidataDaOferta(porId("o-FSI502-A")) };
      expect(efeitoDaPrevia({ semana: semanaHs, previa: troca, universo }).passamACaber.map((t) => t.chave)).toEqual(["o-FSI503-A"]);
      const remover = { tipo: "remover" as const, sai: fsi502b };
      const aoRemover = efeitoDaPrevia({ semana: semanaHs, previa: remover, universo }).passamACaber.map((t) => t.chave);
      expect(aoRemover).toContain("o-FSI503-A");
      expect(aoRemover).not.toContain("o-FSI301-D");
      const adicionar = { tipo: "adicionar" as const, entra: candidataDaOferta(porId("o-FSI505-A")) };
      const efeito = efeitoDaPrevia({ semana: semanaHs, previa: adicionar, universo });
      expect(efeito.deixamDeCaber.find((t) => t.chave === "o-FSI502-A")?.resolveria).toBe(true);
    });

    it("a prévia de remover e a da troca por equivalente fora das horas à vista", () => {
      const remover = { tipo: "remover" as const, sai: fsi502b };
      const efeitoRemover = efeitoDaPrevia({ semana: semanaHs, previa: remover, universo: ofertas });
      expect(textoDaPrevia(remover, efeitoRemover).principal).toBe("Prévia: FSI502 Turma B sai da semana. Resolve o conflito de segunda.");
      expect(efeitoRemover.passamACaber.map((t) => t.chave)).toEqual(["o-FSI503-A", "o-FSI504-A"]);

      const fcc301a = ondeDe(fsi301b).equivalentes.find((o) => o.turma.id === "t-FCC301-A")!;
      const previa = { tipo: "trocar" as const, sai: fsi301b, entra: candidataEquivalente(fcc301a, fsi301b) };
      expect(previa.entra.equivalente).toMatchObject({ equivalenciaId: "e-fcc301", origem: { codigo: "FSI301" }, curso: BCC });
      const fora = foraDasHoras(previa.entra.horarios, vista);
      expect([fora, foraDasHoras(fsi502b.horarios, vista)]).toEqual([true, false]);
      const efeito = efeitoDaPrevia({ semana: semanaHs, previa, universo: ofertas });
      expect(textoDaPrevia(previa, efeito, { foraDaVista: fora }).principal).toBe(
        "Prévia: FCC301 Turma A no lugar de FSI301 Turma B, Seg e Qua 14:00–15:40, fora das horas à vista. Resolve o conflito de segunda.",
      );
    });

    it("o quadro da noite: duas faixas, hora própria, os três estados e o que fica fora do turno", () => {
      expect(turnoPadrao(semanaHs, ofertas)).toBe("noite");
      const q = montarQuadro({ ofertas, semana: semanaHs, turno: "noite" });
      expect(q.faixas).toEqual([
        { inicio: "19:00", fim: "20:40" },
        { inicio: "20:50", fim: "22:30" },
      ]);
      expect(q.dias).toEqual(["Seg", "Ter", "Qua", "Qui", "Sex"]);
      const celula = (faixa: number, dia: Dia) => q.celulas[faixa]![q.dias.indexOf(dia)]!;
      expect(celula(0, "Seg")).toMatchObject({
        conflito: true,
        semana: [
          { codigo: "FSI301", turma: "B" },
          { codigo: "FSI502", turma: "B" },
        ],
      });
      const etiqueta = (faixa: number, dia: Dia, id: string) => celula(faixa, dia).etiquetas.find((e) => e.oferta.id === id);
      expect(etiqueta(0, "Qua", "o-FSI504-A")).toMatchObject({ proprio: "20:00–21:40", estado: "choca-aqui" });
      expect(etiqueta(1, "Ter", "o-FSI504-A")).toMatchObject({ proprio: null, estado: "choca-outro" });
      expect(etiqueta(1, "Seg", "o-FSI505-A")?.estado).toBe("cabe");
      expect([q.fora, q.semHorario]).toEqual([{ manha: 1, tarde: 1, noite: 0 }, 0]);
      expect(foraDoTurno(q)).toBe("Fora da noite: 1 turma de manhã e 1 turma à tarde.");
      expect(foraDoTurno(montarQuadro({ ofertas: ofertas.slice(0, 3), semana: semanaHs, turno: "noite" }))).toBeNull();
    });
  });
});

describe("turnos, cartões e conflito num bloco só", () => {
  it("o turno pelo início da aula; a turma entra no turno de qualquer aula dela", () => {
    expect(["07:10", "11:59", "12:00", "17:59", "18:00", "21:00"].map(turnoDe)).toEqual([
      "manha",
      "manha",
      "tarde",
      "tarde",
      "noite",
      "noite",
    ]);
    const h = turma("x", [
      ["SEGUNDA", "17:00", "18:40"],
      ["QUARTA", "19:00", "20:40"],
    ]).horarios;
    expect([noTurno(h, "manha"), noTurno(h, "tarde"), noTurno(h, "noite")]).toEqual([false, true, true]);
    const manha = {
      horarios: turma("x", [
        ["SEGUNDA", "08:00", "09:40"],
        ["TERCA", "08:00", "09:40"],
      ]).horarios,
    };
    const tarde = { horarios: turma("y", [["SEGUNDA", "14:00", "15:40"]]).horarios };
    expect(turnoPadrao([], [manha, tarde])).toBe("manha");
  });

  it("a faixa da aula: a que contém o início, senão a última que começa antes, senão a primeira", () => {
    const faixas = [
      { inicio: "19:00", fim: "20:40" },
      { inicio: "20:50", fim: "22:30" },
    ];
    expect(["19:30", "20:45", "22:40", "18:30"].map((i) => faixaDaAula(faixas, i))).toEqual([0, 0, 1, 0]);
  });

  it("o resumo do cartão da disciplina e as turmas juntas por disciplina", () => {
    const t = (letra: string, naSemana = false, conflito = false) => ({ turma: letra, naSemana, conflito });
    expect(resumoDasTurmas(false, [t("A")])).toBe("Obrigatória");
    expect(resumoDasTurmas(false, [t("A", false, true), t("B", true, true)])).toBe("Obrigatória · 2 turmas, a B na sua semana");
    expect(resumoDasTurmas(true, [t("A", false, true), t("B", false, true)])).toBe("Optativa · 2 turmas, as 2 em conflito");
    expect(resumoDasTurmas(false, [t("A"), t("B")])).toBe("Obrigatória · 2 turmas, as 2 sem conflito");
    expect(resumoDasTurmas(false, [t("A"), t("B", false, true), t("C", false, true)])).toBe("Obrigatória · 3 turmas, 1 sem conflito");
    const consulta = (letra: string) => ({ turma: letra, naSemana: false, conflito: null });
    expect(resumoDasTurmas(false, [consulta("A"), consulta("B")])).toBe("Obrigatória · 2 turmas");
    const itens = [
      { d: "X", t: "A" },
      { d: "Y", t: "A" },
      { d: "X", t: "B" },
    ];
    expect(agruparPorDisciplina(itens, (i) => i.d).map((g) => [g.chave, g.itens.map((i) => i.t)])).toEqual([
      ["X", ["A", "B"]],
      ["Y", ["A"]],
    ]);
  });

  it("as aulas do conflito viram um bloco só, também em cadeia", () => {
    const plano = [
      turma("A1", [["SEGUNDA", "19:00", "20:40"]]),
      turma("B1", [["SEGUNDA", "20:00", "21:40"]]),
      turma("C1", [["SEGUNDA", "21:00", "22:30"]]),
      turma("D1", [["TERCA", "19:00", "20:40"]]),
    ];
    const semana = montarSemana(plano);
    const blocos = agruparConflitos(semana.blocos);
    expect(blocos.map((b) => [b.dia, b.inicio, b.fim, b.grupo?.blocos.length ?? 0])).toEqual([
      ["Seg", "19:00", "22:30", 3],
      ["Ter", "19:00", "20:40", 0],
    ]);
    expect(blocos[0]!.grupo).toMatchObject({ conflito: semana.conflitos[0]!.chave, janela: { dia: "Seg", inicio: "19:00", fim: "22:30" } });
  });

  it("título e nomes do conflito com dias e turmas diferentes", () => {
    const janelas = [
      { dia: "Qui" as const, inicio: "19:00", fim: "20:40" },
      { dia: "Ter" as const, inicio: "19:00", fim: "20:40" },
    ];
    expect(tituloDoConflito(janelas)).toBe("Conflito de terça e quinta, 19:00–20:40");
    const c = { turmas: [turma("GSI023", [], { nome: "Banco de Dados", turma: "A" }), turma("GSI035", [], { nome: "Redes", turma: "C" })] };
    expect(nomesDoConflito(c)).toBe("GSI023 Banco de Dados (Turma A) e GSI035 Redes (Turma C)");
    expect(horariosPorExtenso([])).toBe("sem horário");
  });
});

describe("disciplinas de períodos anteriores na lista", () => {
  const grupos = agruparPorPeriodoRecomendado(
    [
      { id: "FSI101", periodo: 1 },
      { id: "FSI102", periodo: 1 },
      { id: "FSI202", periodo: 2 },
      { id: "FSI501", periodo: 5 },
      { id: "FSI900", periodo: 0 },
    ],
    (d) => d.periodo,
  );

  it("as anteriores sobem para o primeiro grupo; o grupo que esvazia sai", () => {
    const r = anterioresNoTopo(grupos, (d) => ["FSI202", "FSI102"].includes(d.id));
    expect(r.map((g) => [g.chave, g.rotulo, g.itens.map((d) => d.id)])).toEqual([
      ["anteriores", "De períodos anteriores", ["FSI102", "FSI202"]],
      ["periodo-1", "1º período", ["FSI101"]],
      ["periodo-5", "5º período", ["FSI501"]],
      ["outras", "Outras", ["FSI900"]],
    ]);
  });

  it("sem anterior, os grupos ficam como estão", () => {
    expect(anterioresNoTopo(grupos, () => false)).toBe(grupos);
  });

  it("a nota: sem ingresso, sem histórico e oferta anterior ao ingresso; no 1º período e com a lista valendo, nenhuma", () => {
    expect(notaDasPendentes({ estado: "sem-ingresso", periodoAtual: null, pendentes: [] })).toEqual({
      texto: "Informe o semestre de ingresso para ver as disciplinas de períodos anteriores.",
      acao: { rotulo: "Ir ao Perfil", href: "/aluno/perfil" },
    });
    expect(notaDasPendentes({ estado: "sem-historico", periodoAtual: 3, pendentes: [] })).toEqual({
      texto: "Registre o que você já cursou para ver as disciplinas de períodos anteriores.",
      acao: { rotulo: "Registrar", href: "/aluno/matriz/importar" },
    });
    expect(notaDasPendentes({ estado: "sem-historico", periodoAtual: 1, pendentes: [] })).toBeNull();
    const anterior = {
      texto: "Esta oferta é anterior ao seu ingresso. Confira o semestre de ingresso.",
      acao: { rotulo: "Ir ao Perfil", href: "/aluno/perfil" },
    };
    expect(notaDasPendentes({ estado: "ok", periodoAtual: 0, pendentes: [] })).toEqual(anterior);
    expect(notaDasPendentes({ estado: "sem-historico", periodoAtual: 0, pendentes: [] })).toEqual(anterior);
    expect(notaDasPendentes({ estado: "ok", periodoAtual: 4, pendentes: [] })).toBeNull();
    expect(notaDasPendentes({ estado: "ok", periodoAtual: 4, pendentes: ["FSI202"] })).toBeNull();
    expect(notaDasPendentes(null)).toBeNull();
  });
});

describe("a turma de outra matriz do curso no lugar da origem", () => {
  const semana = [turma("FSI202", [["SEGUNDA", "19:00", "20:40"]])];
  const outra = { id: "o-FSI202X", disciplinaId: "FSI202X", horarios: semana[0]!.horarios };

  it("no lugar da origem, o botão troca a turma dela e o choque com ela não conta", () => {
    const t = noLugarDaOrigem(outra, { FSI202X: "FSI202" });
    expect(t).toEqual({ ...outra, disciplinaId: "FSI202" });
    expect(acaoDaOferta(t, semana, true)).toEqual({ tipo: "trocar", vinculoId: "v-FSI202", turmaAtual: "Turma A" });
    expect(conflitoComSemana(t, semana)).toBeNull();
    expect(cabeNaSemana(t, semana)).toBe(true);
  });

  it("sem o lugar, a turma soma à semana e choca com a da origem", () => {
    const t = noLugarDaOrigem(outra, {});
    expect(t).toEqual(outra);
    expect(acaoDaOferta(t, semana, true)).toEqual({ tipo: "adicionar" });
    expect(conflitoComSemana(t, semana)!.map((c) => c.codigo)).toEqual(["FSI202"]);
  });
});

describe("a turma Vale como da própria oferta, já na semana", () => {
  const gsi021 = { id: "GSI021", codigo: "GSI021", nome: "Disciplina GSI021" };
  const lugarDe = { FACOM32304: "GSI021" };
  const a = turma("FACOM32304", [["SEGUNDA", "19:00", "20:40"]], { valeComo: gsi021 });
  const semana = [a, turma("GSI030", [["TERCA", "19:00", "20:40"]])];
  const b = { id: "o-FACOM32304-B", disciplinaId: "FACOM32304", codigo: "FACOM32304", horarios: a.horarios };
  const bNoLugar = noLugarDaOrigem(b, lugarDe);
  const lado = (codigo: string, curso: string): DisciplinaNaEquivalencia => ({
    id: codigo,
    codigo,
    nome: `Disciplina ${codigo}`,
    horas: 60,
    cor: "blue",
    periodo: 1,
    optativa: false,
    curso,
    matriz: "Matriz",
    cursoCurriculo: `${curso}, currículo 2024-1`,
  });
  const par = (id: string, origem: DisciplinaNaEquivalencia, equivalente: DisciplinaNaEquivalencia): EquivalenciaDoAluno => ({
    id,
    tipo: "TOTAL",
    horas: 60,
    observacoes: null,
    origem: [origem],
    equivalentes: [equivalente],
  });

  it("ocupa o lugar da origem e continua turma da oferta", () => {
    expect([disciplinaCoberta(a), codigoCoberto(a), a.equivalente]).toEqual(["GSI021", "GSI021", null]);
    expect(acaoDaOferta(bNoLugar, semana, true)).toEqual({ tipo: "trocar", vinculoId: "v-FACOM32304", turmaAtual: "Turma A" });
    expect(acaoDaOferta({ id: "o-GSI021", disciplinaId: "GSI021", codigo: "GSI021" }, semana, true)).toEqual({
      tipo: "trocar",
      vinculoId: "v-FACOM32304",
      turmaAtual: "FACOM32304, turma A",
    });
  });

  it("trocar turma: a B, no mesmo lugar; sem o lugar, nenhuma", () => {
    expect(alternativasDeTurma(a, [bNoLugar], semana)).toEqual([{ oferta: bNoLugar, conflito: null }]);
    expect(alternativasDeTurma(a, [b], semana)).toEqual([]);
  });

  it("onde mais cursar: a B nas turmas, as equivalentes da GSI021 e nenhuma sem turma", () => {
    const origem = lado("GSI021", "Sistemas de Informação");
    const gbc099: TurmaEquivalente = {
      id: "t-GBC099-C",
      disciplinaId: "GBC099",
      turma: "C",
      professor: null,
      sala: null,
      campus: null,
      modalidade: null,
      vagas: null,
      vagasOcupadas: null,
      soAlunosDoCurso: false,
      horarios: turma("x", [["QUARTA", "19:00", "20:40"]]).horarios,
      periodo: { id: "p-bcc", nome: "2026/2", ano: 2026, semestre: 2, publicado: true, curso: "Ciência da Computação" },
    };
    const r = ondeMaisCursar({
      atual: a,
      semana,
      ofertas: [bNoLugar],
      dados: {
        ...semOndeMaisCursar(),
        origens: ["GSI021", "GSI030"],
        equivalencias: [
          par("e-vale", origem, lado("FACOM32304", "Sistemas de Informação")),
          par("e-gbc", origem, lado("GBC099", "Ciência da Computação")),
        ],
        turmas: [gbc099],
      },
      periodo: { ano: 2026, semestre: 2 },
      situacao: {},
    });
    expect(r.outrasTurmas.map((x) => x.oferta.id)).toEqual(["o-FACOM32304-B"]);
    expect(r.equivalentes.map((o) => o.turma.id)).toEqual(["t-GBC099-C"]);
    expect(r.semTurma).toEqual([]);
    const entra = candidataEquivalente(r.equivalentes[0]!, a);
    expect([entra.equivalente?.origem, entra.valeComo]).toEqual([gsi021, null]);
  });

  it("no quadro, a B cabe no lugar da A; sem o lugar, chocaria com ela", () => {
    const estados = (o: typeof b) =>
      montarQuadro({ ofertas: [o], semana, turno: "noite" })
        .celulas.flat()
        .flatMap((c) => c.etiquetas.map((e) => e.estado));
    expect(estados(bNoLugar)).toEqual(["cabe"]);
    expect(estados(b)).toEqual(["choca-aqui"]);
  });

  it("na prévia, a B conta no lugar da A: sem a A, ela não passa a caber, porque já cabia", () => {
    const ofertaB = (valeComo: typeof gsi021 | null) => ({
      id: b.id,
      turma: "B",
      sala: null,
      professor: null,
      modalidade: null,
      vagas: null,
      vagasOcupadas: null,
      horarios: a.horarios,
      disciplina: { id: "FACOM32304", codigo: "FACOM32304", nome: "Disciplina FACOM32304", cor: "blue" as const, cargaHoraria: 60 },
      valeComo,
    });
    expect(disciplinaCoberta(candidataDaOferta(ofertaB(gsi021)))).toBe("GSI021");
    const remover = { tipo: "remover" as const, sai: a };
    const passam = (valeComo: typeof gsi021 | null) =>
      efeitoDaPrevia({ semana, previa: remover, universo: [ofertaB(valeComo)] }).passamACaber.map((t) => t.chave);
    expect(passam(gsi021)).toEqual([]);
    expect(passam(null)).toEqual(["o-FACOM32304-B"]);
  });

  it("na lista, a turma equivalente do cartão da GSI021 diz o código da A que trocaria", () => {
    const gbc099: TurmaEquivalente = {
      id: "t-GBC099-C",
      disciplinaId: "GBC099",
      turma: "C",
      professor: null,
      sala: null,
      campus: null,
      modalidade: null,
      vagas: null,
      vagasOcupadas: null,
      soAlunosDoCurso: false,
      horarios: turma("x", [["QUARTA", "19:00", "20:40"]]).horarios,
      periodo: { id: "p-bcc", nome: "2026/2", ano: 2026, semestre: 2, publicado: true, curso: "Ciência da Computação" },
    };
    const acoes = (naSemana: readonly TurmaDaSemana[]) =>
      turmasEquivalentes({
        origens: [gsi021],
        dados: {
          ...semOndeMaisCursar(),
          origens: ["GSI021"],
          equivalencias: [par("e-gbc", lado("GSI021", "Sistemas de Informação"), lado("GBC099", "Ciência da Computação"))],
          turmas: [gbc099],
        },
        periodo: { ano: 2026, semestre: 2 },
        semana: naSemana,
        situacao: {},
      }).turmas.map((t) => t.acao);
    expect(acoes(semana)).toEqual([{ tipo: "trocar", vinculoId: "v-FACOM32304", turmaAtual: "FACOM32304, turma A" }]);
    expect(acoes([turma("GSI021", [["SEGUNDA", "19:00", "20:40"]])])).toEqual([
      { tipo: "trocar", vinculoId: "v-GSI021", turmaAtual: "Turma A" },
    ]);
  });
});
