import { describe, expect, it } from "vitest";

import type { ConflitoRecurso } from "@/lib/conflito-recurso";
import {
  agruparConflitos,
  agruparOfertas,
  conflitosDaOferta,
  CONSEQUENCIAS_DESATIVAR_OFERTA,
  consequenciasDesativarOferta,
  filtrarOfertas,
  fraseDoConflito,
  janelasPorExtenso,
  lerFiltroModalidade,
  linhasDeHorario,
  marcaDeConflito,
  ocupacaoDaOferta,
  ocupacaoPorExtenso,
  ofertasDaSemana,
  ofertasEmConflito,
  opcoesDaSemana,
  saldoDeVagas,
  vagasParaOAluno,
  type OfertaVisao,
} from "@/modules/ofertas/visao";

import { avaliarExclusaoPeriodo } from "./exclusao";
import {
  contarPeriodosPorStatus,
  dataDoPeriodo,
  lerFiltroPeriodo,
  ofertasDoPeriodo,
  recusaPorMatrizEmRascunho,
  resumirPublicacaoPeriodo,
  statusDoFiltroPeriodo,
  sugestaoDuplicacao,
  textoDaDuplicacao,
  textoDaFaixaPeriodo,
  totaisDoPeriodo,
} from "./lista";

const dia = (iso: string) => new Date(`${iso}T15:00:00Z`);

describe("lista de períodos", () => {
  it("lê o filtro do endereço e conta por status", () => {
    expect(lerFiltroPeriodo("PUBLICADO")).toBe("publicado");
    expect(lerFiltroPeriodo("outro")).toBe("todos");
    expect(statusDoFiltroPeriodo("arquivado")).toBe("ARQUIVADO");
    expect(statusDoFiltroPeriodo("todos")).toBeUndefined();
    expect(contarPeriodosPorStatus([{ status: "RASCUNHO" }, { status: "RASCUNHO" }, { status: "PUBLICADO" }])).toEqual({
      todos: 3,
      rascunho: 2,
      publicado: 1,
      arquivado: 0,
    });
  });

  it("conta turmas por extenso", () => {
    expect(ofertasDoPeriodo(0)).toBe("Nenhuma turma");
    expect(ofertasDoPeriodo(1)).toBe("1 turma");
    expect(totaisDoPeriodo(12, 11).replace(/ /g, " ")).toBe("12 turmas · 11 ativas");
    expect(totaisDoPeriodo(6, 6)).toBe("6 turmas");
  });

  it("rascunho diz criada ou alterada; publicado e arquivado dizem desde quando", () => {
    const hoje = dia("2026-10-09");
    const base = { criadoEm: dia("2026-10-07"), publicadoEm: null, arquivadoEm: null };
    expect(dataDoPeriodo({ ...base, status: "RASCUNHO", alteradoEm: dia("2026-10-07") }, hoje)).toBe("criada em 07/10");
    expect(dataDoPeriodo({ ...base, status: "RASCUNHO", alteradoEm: dia("2026-10-08") }, hoje)).toBe("alterada em 08/10");
    expect(dataDoPeriodo({ ...base, status: "PUBLICADO", alteradoEm: dia("2026-10-08"), publicadoEm: dia("2026-07-03") }, hoje)).toBe(
      "desde 03/07/2026",
    );
    expect(
      dataDoPeriodo({ ...base, criadoEm: dia("2025-08-01"), status: "ARQUIVADO", alteradoEm: dia("2025-09-01"), arquivadoEm: null }, hoje),
    ).toBe("alterada em 01/09/2025");
  });

  it("faixa do rascunho conta as ativas; publicada não tem faixa", () => {
    expect(textoDaFaixaPeriodo({ status: "RASCUNHO", ofertasAtivas: 11, arquivadoEm: null })).toBe(
      "Rascunho: os alunos ainda não veem esta oferta. 11 turmas ativas.",
    );
    expect(textoDaFaixaPeriodo({ status: "RASCUNHO", ofertasAtivas: 0, arquivadoEm: null })).toBe(
      "Rascunho: os alunos ainda não veem esta oferta. Nenhuma turma ativa.",
    );
    expect(textoDaFaixaPeriodo({ status: "PUBLICADO", ofertasAtivas: 3, arquivadoEm: null })).toBeNull();
    expect(textoDaFaixaPeriodo({ status: "ARQUIVADO", ofertasAtivas: 3, arquivadoEm: dia("2026-02-14") })).toBe(
      "Arquivada em 14/02/2026. Somente leitura: os alunos consultam como histórico.",
    );
  });

  it("publicar mostra ativas e conflitos, que não impedem; sem turma ativa, recusa", () => {
    expect(resumirPublicacaoPeriodo({ status: "RASCUNHO", ofertasAtivas: 11, conflitos: 2 })).toEqual({
      recusa: null,
      consequencias: [
        "alunos passam a ver as turmas e podem planejar",
        "11 turmas ativas",
        "2 conflitos de sala ou professor (não impedem publicar)",
      ],
    });
    expect(resumirPublicacaoPeriodo({ status: "RASCUNHO", ofertasAtivas: 1, conflitos: 0 }).consequencias.slice(1)).toEqual([
      "1 turma ativa",
      "nenhum conflito de sala ou professor",
    ]);
    expect(resumirPublicacaoPeriodo({ status: "RASCUNHO", ofertasAtivas: 0, conflitos: 0 }).recusa).toBe(
      "Adicione ao menos uma turma ativa antes de publicar.",
    );
  });

  it("publicar a oferta espera as matrizes em rascunho das turmas (importação do SIE)", () => {
    expect(resumirPublicacaoPeriodo({ status: "RASCUNHO", ofertasAtivas: 3, conflitos: 0, matrizesEmRascunho: [] }).recusa).toBeNull();
    expect(resumirPublicacaoPeriodo({ status: "RASCUNHO", ofertasAtivas: 3, conflitos: 0, matrizesEmRascunho: ["BSI 2022-2"] })).toEqual({
      recusa: "Publique a matriz BSI 2022-2 antes: há turmas com disciplinas dela.",
      consequencias: [],
    });
    expect(recusaPorMatrizEmRascunho(["BCC 2023-1", "BSI 2022-2"])).toBe(
      "Publique as matrizes BCC 2023-1 e BSI 2022-2 antes: há turmas com disciplinas delas.",
    );
  });

  it("duplicar sugere o semestre seguinte livre e diz o que vai junto", () => {
    expect(sugestaoDuplicacao({ ano: 2026, semestre: 1 }, [])).toEqual({ nome: "2026/2", ano: 2026, semestre: 2 });
    expect(sugestaoDuplicacao({ ano: 2026, semestre: 1 }, [{ ano: 2026, semestre: 2 }])).toEqual({ nome: "2027/1", ano: 2027, semestre: 1 });
    expect(textoDaDuplicacao({ cursoNome: "Sistemas de Informação", ofertasAtivas: 11 })).toBe(
      "Cria um rascunho em Sistemas de Informação com as 11 turmas ativas e os horários delas. Vagas, matriculados e turmas inativas não são copiados.",
    );
  });
});

describe("exclusão de oferta", () => {
  it("planejamento de aluno recusa, com a saída de arquivar", () => {
    expect(avaliarExclusaoPeriodo({ planejamentos: 3, ofertasPlanejadas: 5, naFila: 0, ofertas: 12, horarios: 24 }, "PUBLICADO")).toEqual({
      permitido: false,
      recusa: "Há 5 planejamentos de alunos com esta oferta. Arquive a oferta: ela fica somente leitura, e os planejamentos continuam como estão.",
    });
    const arquivado = avaliarExclusaoPeriodo({ planejamentos: 1, ofertasPlanejadas: 0, naFila: 0, ofertas: 1, horarios: 1 }, "ARQUIVADO");
    expect(arquivado.permitido ? "" : arquivado.recusa).toBe(
      "Há 1 planejamento de aluno com esta oferta. A oferta já está arquivada: fica somente leitura, e os planejamentos continuam como estão.",
    );
  });

  it("aluno na fila de espera recusa, sozinho ou com planejamento, com a saída de arquivar", () => {
    expect(avaliarExclusaoPeriodo({ planejamentos: 0, ofertasPlanejadas: 0, naFila: 3, ofertas: 12, horarios: 24 }, "PUBLICADO")).toEqual({
      permitido: false,
      recusa:
        "Há 3 alunos na fila de espera desta oferta. Arquive a oferta: ela fica somente leitura, e a fila de espera continua como está.",
    });
    const um = avaliarExclusaoPeriodo({ planejamentos: 0, ofertasPlanejadas: 0, naFila: 1, ofertas: 1, horarios: 1 }, "ARQUIVADO");
    expect(um.permitido ? "" : um.recusa).toBe(
      "Há 1 aluno na fila de espera desta oferta. A oferta já está arquivada: fica somente leitura, e a fila de espera continua como está.",
    );
    const ambos = avaliarExclusaoPeriodo({ planejamentos: 2, ofertasPlanejadas: 4, naFila: 1, ofertas: 12, horarios: 24 }, "PUBLICADO");
    expect(ambos.permitido ? "" : ambos.recusa).toBe(
      "Há 4 planejamentos de alunos com esta oferta e 1 aluno na fila de espera. " +
        "Arquive a oferta: ela fica somente leitura, e os planejamentos e a fila de espera continuam como estão.",
    );
  });

  it("sem planejamento nem fila, diz o que sai junto", () => {
    expect(avaliarExclusaoPeriodo({ planejamentos: 0, ofertasPlanejadas: 0, naFila: 0, ofertas: 12, horarios: 24 }, "RASCUNHO")).toEqual({
      permitido: true,
      consequencias: ["a oferta é apagada com 12 turmas e 24 horários de aula"],
    });
    expect(avaliarExclusaoPeriodo({ planejamentos: 0, ofertasPlanejadas: 0, naFila: 0, ofertas: 0, horarios: 0 }, "RASCUNHO")).toEqual({
      permitido: true,
      consequencias: ["a oferta é apagada; ela não tem turmas"],
    });
  });
});

function oferta(
  id: string,
  codigo: string,
  extra: Partial<Omit<OfertaVisao, "disciplina">> & { periodo?: number; optativa?: boolean; nome?: string } = {},
): OfertaVisao {
  const { periodo = 1, optativa = false, nome = `Disciplina ${codigo}`, ...resto } = extra;
  return {
    id,
    turma: "A",
    ativa: true,
    professor: null,
    sala: null,
    campus: null,
    modalidade: null,
    horarios: [],
    disciplina: { codigo, nome, periodoRecomendado: periodo, optativa },
    ...resto,
  };
}

describe("ofertas do período", () => {
  it("filtra por busca sem acento, modalidade e inativas", () => {
    const os = [
      oferta("1", "GBC001", { nome: "Álgebra Linear", modalidade: "PRESENCIAL" }),
      oferta("2", "GBC002", { professor: "Profa. Ana Souza", modalidade: "REMOTA" }),
      oferta("3", "GBC003", { ativa: false }),
    ];
    expect(filtrarOfertas(os, { busca: "algebra" }).map((o) => o.id)).toEqual(["1"]);
    expect(filtrarOfertas(os, { busca: "ana souza" }).map((o) => o.id)).toEqual(["2"]);
    expect(filtrarOfertas(os, { modalidade: "REMOTA" }).map((o) => o.id)).toEqual(["2"]);
    expect(filtrarOfertas(os, { inativas: false }).map((o) => o.id)).toEqual(["1", "2"]);
    expect(lerFiltroModalidade("hibrida")).toBe("HIBRIDA");
    expect(lerFiltroModalidade("x")).toBe("todas");
  });

  it("agrupa por período recomendado, optativas no fim, por código e turma", () => {
    const grupos = agruparOfertas([
      oferta("a", "GBC010", { periodo: 2 }),
      oferta("b", "GBC001", { periodo: 1, turma: "B" }),
      oferta("c", "GBC001", { periodo: 1, turma: "A" }),
      oferta("d", "GSI050", { periodo: 9, optativa: true }),
    ]);
    expect(grupos.map((g) => [g.chave, g.titulo, g.ofertas.map((o) => o.id)])).toEqual([
      ["periodo-1", "1º período", ["c", "b"]],
      ["periodo-2", "2º período", ["a"]],
      ["optativas", "Optativas", ["d"]],
    ]);
  });

  it("junta os dias de mesma faixa e separa as faixas diferentes", () => {
    expect(
      linhasDeHorario([
        { diaSemana: "QUARTA", horaInicio: "08:00", horaFim: "10:00" },
        { diaSemana: "SEGUNDA", horaInicio: "08:00", horaFim: "10:00" },
      ]),
    ).toEqual(["Seg, Qua 08:00–10:00"]);
    expect(
      linhasDeHorario([
        { diaSemana: "SEGUNDA", horaInicio: "09:00", horaFim: "11:00" },
        { diaSemana: "QUARTA", horaInicio: "10:00", horaFim: "12:00" },
      ]),
    ).toEqual(["Seg 09:00–11:00", "Qua 10:00–12:00"]);
    expect(linhasDeHorario([])).toEqual([]);
  });

  it("saldo de vagas: quantas sobram ou cheia; sem os números, ou com 0 vagas, nada", () => {
    expect(saldoDeVagas(40, 28)).toEqual({ texto: "12 vagas", cheia: false });
    expect(saldoDeVagas(40, 39)).toEqual({ texto: "1 vaga", cheia: false });
    expect(saldoDeVagas(40, 40)).toEqual({ texto: "Cheia", cheia: true });
    expect(saldoDeVagas(40, 43)).toEqual({ texto: "Cheia", cheia: true });
    expect(saldoDeVagas(0, 0)).toBeNull();
    expect(saldoDeVagas(40, null)).toBeNull();
    expect(saldoDeVagas(null, 12)).toBeNull();
  });

  it("o aluno só recebe as vagas de período publicado e com a data do relatório", () => {
    const oferta = { vagas: 40, vagasOcupadas: 28 };
    const dia = new Date("2026-10-23T03:00:00.000Z");
    expect(vagasParaOAluno(oferta, { status: "PUBLICADO", vagasAtualizadasEm: dia })).toEqual(oferta);
    const sem = { vagas: null, vagasOcupadas: null };
    expect(vagasParaOAluno(oferta, { status: "PUBLICADO", vagasAtualizadasEm: null })).toEqual(sem);
    expect(vagasParaOAluno(oferta, { status: "ARQUIVADO", vagasAtualizadasEm: dia })).toEqual(sem);
    expect(vagasParaOAluno(oferta, { status: "RASCUNHO", vagasAtualizadasEm: dia })).toEqual(sem);
  });

  it("ocupação com cheia escrito, e sem dado nenhum, nada", () => {
    expect(ocupacaoDaOferta(40, 40)).toEqual({ texto: "40/40 (cheia)", cheia: true });
    expect(ocupacaoDaOferta(40, 35)).toEqual({ texto: "35/40", cheia: false });
    expect(ocupacaoDaOferta(0, 0)).toEqual({ texto: "0/0", cheia: false });
    expect(ocupacaoDaOferta(null, 12)?.texto).toBe("12 matriculados");
    expect(ocupacaoPorExtenso(40, 40)).toBe("40/40 matriculados (cheia)");
    expect(ocupacaoPorExtenso(40, 35)).toBe("35/40 matriculados");
    expect(ocupacaoPorExtenso(40, null)).toBe("40 vagas");
    expect(ocupacaoPorExtenso(null, null)).toBeNull();
    expect(ocupacaoDaOferta(null, null)).toBeNull();
  });

  it("desativar a turma com fila de espera: a fila fica como está, e ninguém novo entra", () => {
    expect(consequenciasDesativarOferta(0)).toEqual(CONSEQUENCIAS_DESATIVAR_OFERTA);
    const tres = consequenciasDesativarOferta(3);
    expect(tres.slice(0, -1)).toEqual(CONSEQUENCIAS_DESATIVAR_OFERTA);
    expect(tres.slice(-1)).toEqual(["os 3 alunos da fila de espera continuam nela, e ninguém novo entra"]);
    expect(consequenciasDesativarOferta(1).slice(-1)).toEqual(["o aluno da fila de espera continua nela, e ninguém novo entra"]);
    expect(consequenciasDesativarOferta(1200).slice(-1)).toEqual([
      "os 1.200 alunos da fila de espera continuam nela, e ninguém novo entra",
    ]);
  });
});

describe("conflitos do período", () => {
  const sala: ConflitoRecurso = {
    chave: "sala__o1__o5",
    tipo: "sala",
    recurso: "1B-101 · Santa Mônica",
    ofertaA: { id: "o1", rotulo: "GBC001 Turma A" },
    ofertaB: { id: "o5", rotulo: "GBC005 Turma A" },
    intersecoes: [{ diaSemana: "SEGUNDA", inicio: "09:00", fim: "10:00" }],
  };
  const professor: ConflitoRecurso = {
    chave: "professor__o3__o9",
    tipo: "professor",
    recurso: "Profa. Carla Mendes",
    ofertaA: { id: "o3", rotulo: "GBC003 Turma A" },
    ofertaB: { id: "o9", rotulo: "GBC009 Turma A" },
    intersecoes: [{ diaSemana: "QUARTA", inicio: "14:00", fim: "16:00" }],
  };
  const codigo = (id: string) => ({ o1: "GBC001", o3: "GBC003", o5: "GBC005", o9: "GBC009" })[id] ?? id;

  it("marca a linha com o tipo, o dia e a outra oferta", () => {
    expect(marcaDeConflito(conflitosDaOferta("o1", [sala, professor]), codigo)).toBe("Conflito de sala na Seg com GBC005");
    expect(marcaDeConflito(conflitosDaOferta("o9", [sala, professor]), codigo)).toBe("Conflito de professor na Qua com GBC003");
    expect(marcaDeConflito(conflitosDaOferta("o2", [sala]), codigo)).toBeNull();
    expect([...ofertasEmConflito([sala, professor])].sort()).toEqual(["o1", "o3", "o5", "o9"]);
  });

  it("frase do painel diz a sala com o campus, ou o professor", () => {
    const [c] = conflitosDaOferta("o1", [sala]);
    expect(fraseDoConflito(c!, { sala: "1B-101", campus: "Santa Mônica", professor: null }, { codigo: "GBC005", turma: "A" })).toBe(
      "Conflita com GBC005 Turma A na sala 1B-101 (Santa Mônica), Seg 09:00–10:00.",
    );
    const [p] = conflitosDaOferta("o3", [professor]);
    expect(fraseDoConflito(p!, { sala: null, campus: null, professor: "Profa. Carla Mendes" }, { codigo: "GBC009", turma: "A" })).toBe(
      "Conflita com GBC009 Turma A, mesmo professor (Profa. Carla Mendes), Qua 14:00–16:00.",
    );
  });

  it("agrupa salas e professores e escreve a janela por extenso", () => {
    expect(agruparConflitos([professor, sala])).toEqual({ salas: [sala], professores: [professor] });
    expect(janelasPorExtenso(sala.intersecoes)).toBe("Segunda, 09:00–10:00");
  });
});

describe("semana do período", () => {
  const h = (diaSemana: "SEGUNDA" | "TERCA") => [{ diaSemana, horaInicio: "08:00", horaFim: "10:00" }];
  const os = [
    oferta("1", "GBC001", { periodo: 1, sala: "1B-101", professor: "Profa. Ana", horarios: h("SEGUNDA") }),
    oferta("2", "GBC010", { periodo: 2, sala: "1A-204", horarios: h("TERCA") }),
    oferta("3", "GSI050", { optativa: true, periodo: 9, horarios: h("TERCA") }),
    oferta("4", "GBC020", { periodo: 2, ativa: false, horarios: h("TERCA") }),
    oferta("5", "GBC030", { periodo: 3 }),
  ];

  it("opções só com as ofertas ativas com horário", () => {
    expect(opcoesDaSemana(os)).toEqual({
      periodos: [
        { valor: "1", rotulo: "1º período" },
        { valor: "2", rotulo: "2º período" },
        { valor: "optativas", rotulo: "Optativas" },
      ],
      salas: ["1A-204", "1B-101"],
      professores: ["Profa. Ana"],
    });
  });

  it("filtra por período, optativas, sala e professor", () => {
    const vazio = { periodo: "", sala: "", professor: "" };
    expect(ofertasDaSemana(os, vazio).map((o) => o.id)).toEqual(["1", "2", "3"]);
    expect(ofertasDaSemana(os, { ...vazio, periodo: "2" }).map((o) => o.id)).toEqual(["2"]);
    expect(ofertasDaSemana(os, { ...vazio, periodo: "optativas" }).map((o) => o.id)).toEqual(["3"]);
    expect(ofertasDaSemana(os, { ...vazio, sala: "1B-101" }).map((o) => o.id)).toEqual(["1"]);
    expect(ofertasDaSemana(os, { ...vazio, professor: "Profa. Ana" }).map((o) => o.id)).toEqual(["1"]);
  });
});
