import { describe, expect, it } from "vitest";

import {
  atualizacaoDaTurma,
  dataDasVagas,
  descricaoAtualizarExistentes,
  diferencasDaTurma,
  linhasDaTurmaExistente,
  linhasDasMudancas,
  salaDaOferta,
  textoForaDoRelatorio,
  type AulaDaTurma,
  type DadosDaTurma,
} from "./sincronizar";

const aula = (diaSemana: AulaDaTurma["diaSemana"], horaInicio: string, horaFim: string, sala: string | null = null): AulaDaTurma => ({
  diaSemana,
  horaInicio,
  horaFim,
  sala,
});

const turma = (d: Partial<DadosDaTurma> = {}): DadosDaTurma => ({
  professor: null,
  sala: null,
  vagas: null,
  vagasOcupadas: null,
  escopoMatricula: null,
  horarios: [],
  ...d,
});

describe("salaDaOferta", () => {
  it("junta as salas distintas da semana", () => {
    expect(salaDaOferta([{ sala: "1B 208" }, { sala: "LAB 3" }, { sala: "1B 208" }])).toBe("1B 208 e LAB 3");
    expect(salaDaOferta([{ sala: null }, { sala: "  " }])).toBeNull();
  });

  it("longa demais, fica a primeira", () => {
    const longa = "S".repeat(40);
    expect(salaDaOferta([{ sala: longa }, { sala: "OUTRA SALA BEM LONGA DO BLOCO" }])).toBe(longa);
  });
});

describe("diferencasDaTurma", () => {
  it("horário novo vem com a sala da aula, sem repetir a sala da oferta", () => {
    const hoje = turma({
      sala: "1B 206",
      horarios: [aula("SEGUNDA", "13:10", "14:50", "1B 206"), aula("QUARTA", "16:50", "18:30", "1B 206")],
    });
    const sie = turma({
      sala: "1B 206 e 1B 208",
      horarios: [aula("QUINTA", "16:50", "18:30", "1B 208"), aula("TERCA", "13:10", "14:50", "1B 206")],
    });
    expect(diferencasDaTurma(hoje, sie)).toEqual([
      {
        campo: "horarios",
        antes: "Seg 13:10–14:50 (1B 206), Qua 16:50–18:30 (1B 206)",
        depois: "Ter 13:10–14:50 (1B 206), Qui 16:50–18:30 (1B 208)",
      },
    ]);
  });

  it("relatório sem horário não apaga os horários do período (ACE, TCC, estágio)", () => {
    const hoje = turma({ professor: "Fulano", horarios: [aula("SEXTA", "19:00", "22:30")] });
    expect(diferencasDaTurma(hoje, turma({ professor: "Fulano" }))).toEqual([]);
  });

  it("mesmas aulas em outra ordem não é mudança", () => {
    const aulas = [aula("TERCA", "08:00", "09:40", "3Q 102"), aula("QUINTA", "10:40", "12:20", "3Q 102")];
    expect(diferencasDaTurma(turma({ horarios: aulas }), turma({ horarios: [...aulas].reverse() }))).toEqual([]);
  });

  it("aula que ganha sala é mudança de horário", () => {
    const mudancas = diferencasDaTurma(
      turma({ horarios: [aula("TERCA", "08:00", "09:40")] }),
      turma({ sala: "3Q 102", horarios: [aula("TERCA", "08:00", "09:40", "3Q 102")] }),
    );
    expect(mudancas.map((m) => m.campo)).toEqual(["horarios", "sala"]);
  });

  it("sala trocada aparece à parte quando as aulas de hoje não têm sala (GBC073 C, 1B 106 para 1B 206)", () => {
    const aulas = [aula("QUARTA", "14:50", "16:50"), aula("SEXTA", "13:10", "14:50")];
    const sie = turma({ sala: "1B 206", horarios: aulas.map((a) => ({ ...a, sala: "1B 206" })) });
    expect(linhasDasMudancas(diferencasDaTurma(turma({ sala: "1B 106", horarios: aulas }), sie))).toEqual([
      "Horários: Qua 14:50–16:50, Sex 13:10–14:50 → Qua 14:50–16:50 (1B 206), Sex 13:10–14:50 (1B 206)",
      "Sala: 1B 106 → 1B 206",
    ]);
  });

  it("aula sem sala no relatório fica com a sala que tem", () => {
    const hoje = turma({
      sala: "1B 204",
      horarios: [aula("SEGUNDA", "14:50", "16:50", "1B 204"), aula("QUARTA", "14:50", "16:50", "1B 204")],
    });
    expect(diferencasDaTurma(hoje, turma({ horarios: [aula("SEGUNDA", "14:50", "16:50"), aula("QUARTA", "14:50", "16:50")] }))).toEqual([]);
    const a = atualizacaoDaTurma(hoje, turma({ horarios: [aula("SEGUNDA", "14:50", "16:50"), aula("SEXTA", "14:50", "16:50")] }));
    expect(a!.horarios).toEqual([aula("SEGUNDA", "14:50", "16:50", "1B 204"), aula("SEXTA", "14:50", "16:50")]);
  });

  it("valor em branco no relatório não muda nada; valor novo muda", () => {
    const hoje = turma({ professor: "Ana", sala: "1B 206", vagas: 40, vagasOcupadas: 30 });
    expect(diferencasDaTurma(hoje, turma({ professor: "  ", vagas: null }))).toEqual([]);
    expect(
      linhasDasMudancas(
        diferencasDaTurma(
          hoje,
          turma({ professor: "Ana Maria", vagas: 40, vagasOcupadas: 35, escopoMatricula: "Somente alunos do curso podem matr." }),
        ),
      ),
    ).toEqual(["Docente: Ana → Ana Maria", "Matriculados: 30 → 35", "Escopo: sem dado → Somente alunos do curso podem matr."]);
  });

  it("o docente que chega depois muda só o docente", () => {
    const horarios = [aula("TERCA", "08:00", "09:40", "1B 206")];
    const hoje = turma({ sala: "1B 206", vagas: 40, vagasOcupadas: 12, horarios });
    expect(linhasDasMudancas(diferencasDaTurma(hoje, { ...hoje, professor: "Ana" }))).toEqual(["Docente: sem docente → Ana"]);
  });

  it("dado que o período não tinha aparece como sem docente ou sem dado", () => {
    expect(linhasDasMudancas(diferencasDaTurma(turma(), turma({ professor: "Ana", sala: "LAB 1", vagas: 20 })))).toEqual([
      "Docente: sem docente → Ana",
      "Sala: sem sala → LAB 1",
      "Vagas: sem dado → 20",
    ]);
  });
});

describe("atualizacaoDaTurma", () => {
  it("nada muda: null", () => {
    const t = turma({ professor: "Ana", horarios: [aula("TERCA", "08:00", "09:40")] });
    expect(atualizacaoDaTurma(t, t)).toBeNull();
  });

  it("grava só o que o relatório traz e mantém as aulas quando elas não mudam", () => {
    const a = atualizacaoDaTurma(
      turma({ professor: "Ana", sala: "1B 206", vagas: 40, horarios: [aula("SEXTA", "19:00", "22:30")] }),
      turma({ professor: "Ana Maria", vagasOcupadas: 12 }),
    );
    expect(a).toMatchObject({ oferta: { professor: "Ana Maria", vagasOcupadas: 12 }, horarios: null, voltaParaConferencia: true });
    expect(a!.oferta).not.toHaveProperty("sala");
    expect(a!.oferta).not.toHaveProperty("vagas");
  });

  it("aulas novas substituem as de hoje, em ordem de dia", () => {
    const a = atualizacaoDaTurma(
      turma({ horarios: [aula("SEGUNDA", "13:10", "14:50")] }),
      turma({ horarios: [aula("QUINTA", "16:50", "18:30", "1B 208"), aula("TERCA", "13:10", "14:50", "1B 206")] }),
    );
    expect(a!.horarios).toEqual([aula("TERCA", "13:10", "14:50", "1B 206"), aula("QUINTA", "16:50", "18:30", "1B 208")]);
  });

  it("só vagas e matriculados: atualiza sem reabrir a conferência", () => {
    const a = atualizacaoDaTurma(turma({ vagas: 40, vagasOcupadas: 30 }), turma({ vagas: 45, vagasOcupadas: 41 }));
    expect(a).toMatchObject({ oferta: { vagas: 45, vagasOcupadas: 41 }, voltaParaConferencia: false });
  });
});

describe("textos das duas telas", () => {
  it("o que muda na turma que já existe e quem a tem na semana", () => {
    const docente = { campo: "professor" as const, antes: "Ana", depois: "Ana Maria" };
    expect(linhasDaTurmaExistente([docente], 3)).toEqual(["Docente: Ana → Ana Maria", "3 alunos têm a turma na semana."]);
    expect(linhasDaTurmaExistente([docente], 0)).toEqual(["Docente: Ana → Ana Maria"]);
    expect(linhasDaTurmaExistente([], 3)).toEqual([]);
    expect(descricaoAtualizarExistentes(1)).toBe(
      "1 turma muda no relatório. A que muda de horário, sala, docente ou escopo volta para conferência.",
    );
  });

  it("as turmas do período que o relatório não traz", () => {
    expect(textoForaDoRelatorio([])).toBeNull();
    expect(textoForaDoRelatorio([{ codigo: "GSI541", turma: "S", alunosNaSemana: 0 }])).toBe(
      "1 turma da oferta não está no relatório e fica como está: GSI541 S.",
    );
    const muitas = Array.from({ length: 12 }, (_, i) => ({
      codigo: `X${String(i).padStart(2, "0")}`,
      turma: "A",
      alunosNaSemana: i === 3 ? 2 : 0,
    }));
    expect(textoForaDoRelatorio(muitas)).toBe(
      "12 turmas da oferta não estão no relatório e ficam como estão: X00 A, X01 A, X02 A, X03 A, X04 A, X05 A, X06 A, X07 A, X08 A, X09 A e mais 2. Na semana de alunos: X03 A (2 alunos).",
    );
  });
});

describe("data das vagas", () => {
  const agora = new Date("2026-11-04T15:00:00.000Z");

  it("é a do relatório, no começo desse dia em Brasília", () => {
    expect(dataDasVagas("23/10/2026", agora).toISOString()).toBe("2026-10-23T03:00:00.000Z");
  });

  it("sem data legível, ou com uma no futuro, vale o envio", () => {
    expect(dataDasVagas(null, agora)).toBe(agora);
    expect(dataDasVagas("2026-10-23", agora)).toBe(agora);
    expect(dataDasVagas("31/02/2026", agora)).toBe(agora);
    expect(dataDasVagas("05/11/2026", agora)).toBe(agora);
  });
});
