import { describe, expect, it } from "vitest";

import { AcessoNegado, RecursoDuplicado, RegraDeNegocio } from "@/lib/erros";

import {
  agruparPorTurma,
  cheiaParaOAluno,
  compararChegada,
  compararFilasDoAluno,
  compararTurmas,
  erroDaRecusa,
  MOTIVOS_RECUSA_FILA,
  numerarFila,
  podeEntrarNaFila,
  posicaoNaFila,
  posicoesNasFilas,
  type AlunoDaFila,
  type MotivoRecusaFila,
  type TurmaDaFila,
} from "./regras";

const RELATORIO = new Date("2026-12-01T13:00:00Z");
const CURSO = "curso-si";
const OUTRO_CURSO = "curso-cc";
const SO_DO_CURSO = "Somente alunos do curso podem matr.";

const aluno = (o: Partial<AlunoDaFila> = {}): AlunoDaFila => ({ role: "ALUNO", ativo: true, cursoAtualId: CURSO, universidadeId: "univ-a", ...o });

function turma(
  o: Partial<Omit<TurmaDaFila, "periodoLetivo">> & { periodoLetivo?: Partial<TurmaDaFila["periodoLetivo"]> } = {},
): TurmaDaFila {
  const { periodoLetivo, ...resto } = o;
  return {
    ativa: true,
    vagas: 40,
    vagasOcupadas: 40,
    escopoMatricula: null,
    ...resto,
    periodoLetivo: { status: "PUBLICADO", vagasAtualizadasEm: RELATORIO, cursoId: CURSO, curso: { universidadeId: "univ-a" }, ...periodoLetivo },
  };
}

describe("quem entra na fila de espera", () => {
  it("aluno ativo entra na fila da turma cheia de oferta publicada", () => {
    expect(podeEntrarNaFila(aluno(), turma(), false)).toEqual({ pode: true });
  });

  it("turma com mais matriculados que vagas também está cheia", () => {
    expect(podeEntrarNaFila(aluno(), turma({ vagasOcupadas: 41 }), false)).toEqual({ pode: true });
  });

  it("turma com vagas recusa", () => {
    expect(podeEntrarNaFila(aluno(), turma({ vagasOcupadas: 35 }), false)).toEqual({ pode: false, motivo: "TURMA_COM_VAGAS" });
  });

  it("sem a data do relatório de vagas a turma não está cheia para o aluno, mesmo com 40 de 40", () => {
    expect(podeEntrarNaFila(aluno(), turma({ periodoLetivo: { vagasAtualizadasEm: null } }), false)).toEqual({
      pode: false,
      motivo: "VAGAS_SEM_DATA",
    });
  });

  it("vagas nulas ou zeradas não dão saldo e recusam", () => {
    const semNumero = { pode: false, motivo: "VAGAS_NAO_INFORMADAS" };
    expect(podeEntrarNaFila(aluno(), turma({ vagas: null }), false)).toEqual(semNumero);
    expect(podeEntrarNaFila(aluno(), turma({ vagasOcupadas: null }), false)).toEqual(semNumero);
    expect(podeEntrarNaFila(aluno(), turma({ vagas: 0, vagasOcupadas: 0 }), false)).toEqual(semNumero);
  });

  it("oferta em rascunho ou arquivada recusa, mesmo com a turma cheia", () => {
    expect(podeEntrarNaFila(aluno(), turma({ periodoLetivo: { status: "RASCUNHO" } }), false)).toEqual({
      pode: false,
      motivo: "OFERTA_NAO_PUBLICADA",
    });
    expect(podeEntrarNaFila(aluno(), turma({ periodoLetivo: { status: "ARQUIVADO" } }), false)).toEqual({
      pode: false,
      motivo: "OFERTA_ARQUIVADA",
    });
  });

  it("turma desativada recusa", () => {
    expect(podeEntrarNaFila(aluno(), turma({ ativa: false }), false)).toEqual({ pode: false, motivo: "TURMA_INATIVA" });
  });

  it("quem já está na fila não entra de novo, mesmo que a turma tenha aberto vaga", () => {
    expect(podeEntrarNaFila(aluno(), turma(), true)).toEqual({ pode: false, motivo: "JA_NA_FILA" });
    expect(podeEntrarNaFila(aluno(), turma({ vagasOcupadas: 30 }), true)).toEqual({ pode: false, motivo: "JA_NA_FILA" });
  });

  it("só conta de aluno ativa entra", () => {
    expect(podeEntrarNaFila(aluno({ role: "COORDENACAO" }), turma(), false)).toEqual({ pode: false, motivo: "NAO_E_ALUNO" });
    expect(podeEntrarNaFila(aluno({ role: "ADMIN_GERAL" }), turma(), false)).toEqual({ pode: false, motivo: "NAO_E_ALUNO" });
    expect(podeEntrarNaFila(aluno({ ativo: false }), turma(), false)).toEqual({ pode: false, motivo: "CONTA_INATIVA" });
  });

  it("sem a data do relatório e sem os números, o motivo é a data", () => {
    const t = turma({ vagas: null, vagasOcupadas: null, periodoLetivo: { vagasAtualizadasEm: null } });
    expect(podeEntrarNaFila(aluno(), t, false)).toEqual({ pode: false, motivo: "VAGAS_SEM_DATA" });
  });

  it("a precedência inteira: consertando uma condição por vez, os motivos saem na ordem de MOTIVOS_RECUSA_FILA", () => {
    let a = aluno({ role: "COORDENACAO", ativo: false, cursoAtualId: null, universidadeId: null });
    let t = turma({
      ativa: false,
      escopoMatricula: SO_DO_CURSO,
      vagas: null,
      vagasOcupadas: null,
      periodoLetivo: { status: "ARQUIVADO", vagasAtualizadasEm: null },
    });
    let jaNaFila = true;
    const oferta = (o: Partial<TurmaDaFila["periodoLetivo"]>) => ({ ...t, periodoLetivo: { ...t.periodoLetivo, ...o } });
    const consertos: Array<() => void> = [
      () => (a = { ...a, role: "ALUNO" }),
      () => (a = { ...a, ativo: true }),
      () => (jaNaFila = false),
      () => (t = oferta({ status: "RASCUNHO" })),
      () => (t = oferta({ status: "PUBLICADO" })),
      () => (t = { ...t, ativa: true }),
      () => (a = { ...a, cursoAtualId: OUTRO_CURSO, universidadeId: "univ-b" }),
      () => (a = { ...a, universidadeId: "univ-a" }),
      () => (a = { ...a, cursoAtualId: CURSO }),
      () => (t = oferta({ vagasAtualizadasEm: RELATORIO })),
      () => (t = { ...t, vagas: 40, vagasOcupadas: 30 }),
      () => (t = { ...t, vagasOcupadas: 40 }),
    ];
    const motivos: MotivoRecusaFila[] = [];
    for (const consertar of consertos) {
      const r = podeEntrarNaFila(a, t, jaNaFila);
      if (r.pode) break;
      motivos.push(r.motivo);
      consertar();
    }
    expect(motivos).toEqual([...MOTIVOS_RECUSA_FILA]);
    expect(podeEntrarNaFila(a, t, jaNaFila)).toEqual({ pode: true });
  });
});

describe("escopo de matrícula do SIE", () => {
  it("turma só do curso aceita o aluno do curso dono da turma", () => {
    expect(podeEntrarNaFila(aluno(), turma({ escopoMatricula: SO_DO_CURSO }), false)).toEqual({ pode: true });
  });

  it("turma só do curso recusa aluno de outro curso", () => {
    const recusa = { pode: false, motivo: "SO_ALUNOS_DO_CURSO" };
    expect(podeEntrarNaFila(aluno({ cursoAtualId: OUTRO_CURSO }), turma({ escopoMatricula: SO_DO_CURSO }), false)).toEqual(recusa);
    expect(podeEntrarNaFila(aluno({ cursoAtualId: OUTRO_CURSO }), turma({ escopoMatricula: "  SOMENTE ALUNOS DO CURSO" }), false)).toEqual(
      recusa,
    );
  });

  it("turma só do curso pede o curso no perfil ao aluno sem curso", () => {
    expect(podeEntrarNaFila(aluno({ cursoAtualId: null, universidadeId: null }), turma({ escopoMatricula: SO_DO_CURSO }), false)).toEqual({
      pode: false,
      motivo: "SEM_CURSO_NO_PERFIL",
    });
  });

  it("aluno do curso dono, em turma só do curso com vaga, ouve que a turma tem vaga", () => {
    const t = turma({ escopoMatricula: SO_DO_CURSO, vagasOcupadas: 39 });
    expect(podeEntrarNaFila(aluno(), t, false)).toEqual({ pode: false, motivo: "TURMA_COM_VAGAS" });
  });

  it("escopo não informado ou de outro teor não restringe", () => {
    expect(podeEntrarNaFila(aluno({ cursoAtualId: OUTRO_CURSO }), turma({ escopoMatricula: null }), false)).toEqual({ pode: true });
    expect(podeEntrarNaFila(aluno({ cursoAtualId: OUTRO_CURSO }), turma({ escopoMatricula: "Qualquer aluno" }), false)).toEqual({
      pode: true,
    });
  });

  it("o escopo vem antes das vagas: o aluno de outro curso não ouve que a turma tem vaga", () => {
    const t = turma({ escopoMatricula: SO_DO_CURSO, vagasOcupadas: 10 });
    expect(podeEntrarNaFila(aluno({ cursoAtualId: OUTRO_CURSO }), t, false)).toEqual({ pode: false, motivo: "SO_ALUNOS_DO_CURSO" });
  });
});

describe("universidade da turma", () => {
  it("recusa a turma de curso de outra universidade", () => {
    const t = turma({ periodoLetivo: { curso: { universidadeId: "univ-b" } } });
    expect(podeEntrarNaFila(aluno(), t, false)).toEqual({ pode: false, motivo: "OUTRA_UNIVERSIDADE" });
  });

  it("outra universidade vem antes do escopo do curso", () => {
    const t = turma({ escopoMatricula: SO_DO_CURSO, periodoLetivo: { cursoId: OUTRO_CURSO, curso: { universidadeId: "univ-b" } } });
    expect(podeEntrarNaFila(aluno(), t, false)).toEqual({ pode: false, motivo: "OUTRA_UNIVERSIDADE" });
  });

  it("sem curso no perfil, ouve que falta o curso mesmo com escopo aberto", () => {
    expect(podeEntrarNaFila(aluno({ cursoAtualId: null, universidadeId: null }), turma(), false)).toEqual({
      pode: false,
      motivo: "SEM_CURSO_NO_PERFIL",
    });
  });
});

describe("recusa como erro de domínio", () => {
  it("outra universidade é regra de negócio com o texto do motivo", () => {
    const e = erroDaRecusa("OUTRA_UNIVERSIDADE");
    expect(e).toBeInstanceOf(RegraDeNegocio);
    expect(e.message).toBe("Esta turma é de outra universidade.");
  });

  it("já na fila é duplicado; conta que não é de aluno ou desativada, acesso negado; o resto, regra de negócio", () => {
    const duplicado = erroDaRecusa("JA_NA_FILA");
    expect(duplicado).toBeInstanceOf(RecursoDuplicado);
    expect(duplicado.codigo).toBe("RECURSO_DUPLICADO");
    expect(duplicado.message).toBe("Você já está na fila desta turma.");
    for (const motivo of ["NAO_E_ALUNO", "CONTA_INATIVA"] as const) {
      expect(erroDaRecusa(motivo), motivo).toBeInstanceOf(AcessoNegado);
      expect(erroDaRecusa(motivo).codigo, motivo).toBe("ACESSO_NEGADO");
    }
    const regra = MOTIVOS_RECUSA_FILA.filter((m) => m !== "JA_NA_FILA" && m !== "NAO_E_ALUNO" && m !== "CONTA_INATIVA");
    for (const motivo of regra) {
      expect(erroDaRecusa(motivo), motivo).toBeInstanceOf(RegraDeNegocio);
      expect(erroDaRecusa(motivo).codigo, motivo).toBe("REGRA_DE_NEGOCIO");
    }
  });

  it("o texto do motivo vai na mensagem, com o curso dono no motivo do escopo", () => {
    expect(erroDaRecusa("SEM_CURSO_NO_PERFIL").message).toBe("Informe o seu curso no perfil para entrar nesta fila.");
    expect(erroDaRecusa("TURMA_COM_VAGAS", "Ciência da Computação").message).toBe("Esta turma ainda tem vagas.");
    expect(erroDaRecusa("SO_ALUNOS_DO_CURSO", "Ciência da Computação").message).toBe(
      "Esta turma aceita só alunos de Ciência da Computação.",
    );
  });
});

describe("turma cheia para o aluno", () => {
  it("cheia só com oferta publicada, data do relatório e saldo zerado", () => {
    expect(cheiaParaOAluno(turma())).toBe(true);
    expect(cheiaParaOAluno(turma({ vagasOcupadas: 39 }))).toBe(false);
    expect(cheiaParaOAluno(turma({ periodoLetivo: { vagasAtualizadasEm: null } }))).toBe(false);
    expect(cheiaParaOAluno(turma({ periodoLetivo: { status: "RASCUNHO" } }))).toBe(false);
    expect(cheiaParaOAluno(turma({ periodoLetivo: { status: "ARQUIVADO" } }))).toBe(false);
    expect(cheiaParaOAluno(turma({ vagas: 0, vagasOcupadas: 0 }))).toBe(false);
  });
});

describe("posição na fila", () => {
  const t = (iso: string) => new Date(iso);
  const entradas = [
    { id: "c", criadoEm: t("2026-12-04T15:00:02.000Z") },
    { id: "b", criadoEm: t("2026-12-04T15:00:01.000Z") },
    { id: "a", criadoEm: t("2026-12-04T15:00:02.000Z") },
    { id: "d", criadoEm: t("2026-12-04T14:59:59.999Z") },
  ];

  it("ordem de chegada, com o id como desempate", () => {
    expect([...entradas].sort(compararChegada).map((e) => e.id)).toEqual(["d", "b", "a", "c"]);
    expect(compararChegada(entradas[0]!, entradas[0]!)).toBe(0);
  });

  it("numera a partir de 1 sem mexer na lista recebida", () => {
    const antes = entradas.map((e) => e.id);
    expect(numerarFila(entradas).map((e) => [e.posicao, e.id])).toEqual([
      [1, "d"],
      [2, "b"],
      [3, "a"],
      [4, "c"],
    ]);
    expect(entradas.map((e) => e.id)).toEqual(antes);
  });

  it("posição e total de uma entrada; fora da fila, null", () => {
    expect(posicaoNaFila(entradas, "a")).toEqual({ posicao: 3, total: 4 });
    expect(posicaoNaFila(entradas, "d")).toEqual({ posicao: 1, total: 4 });
    expect(posicaoNaFila(entradas, "x")).toBeNull();
    expect(posicaoNaFila([{ id: "so", criadoEm: t("2026-12-04T15:00:00Z") }], "so")).toEqual({ posicao: 1, total: 1 });
  });

  it("filas de várias turmas misturadas: cada uma com a própria numeração e o próprio total", () => {
    const mistura = [
      { id: "b2", ofertaId: "B", criadoEm: t("2026-12-04T10:00:00Z") },
      { id: "a1", ofertaId: "A", criadoEm: t("2026-12-04T09:00:00Z") },
      { id: "a3", ofertaId: "A", criadoEm: t("2026-12-04T11:00:00Z") },
      { id: "b1", ofertaId: "B", criadoEm: t("2026-12-04T08:00:00Z") },
      { id: "a2", ofertaId: "A", criadoEm: t("2026-12-04T10:00:00Z") },
    ];
    const posicoes = posicoesNasFilas(mistura);
    expect(posicoes.get("a1")).toEqual({ posicao: 1, total: 3 });
    expect(posicoes.get("a2")).toEqual({ posicao: 2, total: 3 });
    expect(posicoes.get("a3")).toEqual({ posicao: 3, total: 3 });
    expect(posicoes.get("b1")).toEqual({ posicao: 1, total: 2 });
    expect(posicoes.get("b2")).toEqual({ posicao: 2, total: 2 });
    expect(posicoes.size).toBe(5);
  });

  it("com empates, as três funções dão a mesma numeração", () => {
    const empate = t("2026-12-04T15:00:00.000Z");
    const fila = [
      { id: "m", criadoEm: empate },
      { id: "z", criadoEm: t("2026-12-04T14:00:00.000Z") },
      { id: "c", criadoEm: empate },
      { id: "k", criadoEm: empate },
      { id: "b", criadoEm: t("2026-12-04T16:00:00.000Z") },
    ];
    const numerada = new Map(numerarFila(fila).map((e) => [e.id, e.posicao]));
    expect([...numerada]).toEqual([
      ["z", 1],
      ["c", 2],
      ["k", 3],
      ["m", 4],
      ["b", 5],
    ]);
    const naMistura = posicoesNasFilas(fila.map((e) => ({ ...e, ofertaId: "T" })));
    for (const e of fila) {
      expect(posicaoNaFila(fila, e.id), e.id).toEqual({ posicao: numerada.get(e.id), total: fila.length });
      expect(naMistura.get(e.id), e.id).toEqual({ posicao: numerada.get(e.id), total: fila.length });
    }
  });
});

describe("filas por turma", () => {
  const turmaDe = (codigo: string, turma: string, ativa = true) => ({ turma, ativa, disciplina: { codigo } });
  const entrada = (id: string, ofertaId: string, hora: string, oferta: ReturnType<typeof turmaDe>) => ({
    id,
    ofertaId,
    criadoEm: new Date(`2026-12-04T${hora}:00.000Z`),
    oferta,
  });

  it("duas turmas com empate: cada fila numerada à parte, com o id no desempate", () => {
    const a = turmaDe("FSI101", "A");
    const b = turmaDe("FSI202", "B");
    const filas = agruparPorTurma([
      entrada("z", "tb", "15:00", b),
      entrada("m", "ta", "15:00", a),
      entrada("k", "tb", "15:00", b),
      entrada("c", "ta", "14:00", a),
      entrada("b", "ta", "15:00", a),
    ]);
    expect(filas.map((f) => [f.ofertaId, f.entradas.map((e) => `${e.posicao}${e.id}`)])).toEqual([
      ["ta", ["1c", "2b", "3m"]],
      ["tb", ["1k", "2z"]],
    ]);
    const posicoes = posicoesNasFilas(filas.flatMap((f) => f.entradas));
    expect(posicoes.get("m")).toEqual({ posicao: 3, total: 3 });
    expect(posicoes.get("z")).toEqual({ posicao: 2, total: 2 });
  });

  it("as turmas na ordem de compararTurmas, não na de chegada", () => {
    const filas = agruparPorTurma([
      entrada("1", "t1", "08:00", turmaDe("FSI502", "B")),
      entrada("2", "t2", "09:00", turmaDe("FCC301", "10")),
      entrada("3", "t3", "10:00", turmaDe("FSI502", "A")),
      entrada("4", "t4", "11:00", turmaDe("FCC301", "2")),
    ]);
    expect(filas.map((f) => `${f.oferta.disciplina.codigo}-${f.oferta.turma}`)).toEqual(["FCC301-2", "FCC301-10", "FSI502-A", "FSI502-B"]);
  });

  it("a turma desativada mantém a fila e leva o ativa da turma", () => {
    const desativada = turmaDe("FSI101", "A", false);
    const filas = agruparPorTurma([
      entrada("y", "td", "10:05", desativada),
      entrada("w", "tv", "09:00", turmaDe("FSI101", "B")),
      entrada("x", "td", "10:00", desativada),
    ]);
    expect(filas.map((f) => [f.ofertaId, f.oferta.ativa, f.entradas.map((e) => e.id)])).toEqual([
      ["td", false, ["x", "y"]],
      ["tv", true, ["w"]],
    ]);
  });
});

describe("ordem das listas", () => {
  const turmaDe = (codigo: string, turma: string) => ({ turma, disciplina: { codigo } });

  it("turmas pelo código e pela turma, com número em ordem numérica", () => {
    const lista = [turmaDe("FSI502", "B"), turmaDe("FCC301", "10"), turmaDe("FSI502", "A"), turmaDe("FCC301", "2")];
    expect([...lista].sort(compararTurmas).map((x) => `${x.disciplina.codigo}-${x.turma}`)).toEqual([
      "FCC301-2",
      "FCC301-10",
      "FSI502-A",
      "FSI502-B",
    ]);
  });

  it("filas do aluno: da oferta mais nova para a mais antiga, depois como as turmas", () => {
    const fila = (ano: number, semestre: number, codigo: string, turma: string) => ({
      ...turmaDe(codigo, turma),
      periodo: { ano, semestre },
    });
    const lista = [fila(2025, 2, "FSI301", "A"), fila(2026, 1, "FSI502", "B"), fila(2026, 2, "FSI101", "A"), fila(2026, 1, "FCC102", "A")];
    expect([...lista].sort(compararFilasDoAluno).map((x) => `${x.periodo.ano}/${x.periodo.semestre} ${x.disciplina.codigo}`)).toEqual([
      "2026/2 FSI101",
      "2026/1 FCC102",
      "2026/1 FSI502",
      "2025/2 FSI301",
    ]);
  });
});
