import { describe, expect, it } from "vitest";

import { atalhosDaSemana, montarSemana, type TurmaDaSemana } from "./semana";

function turma(codigo: string, horarios: Array<[string, string, string]>, extra: Partial<TurmaDaSemana> = {}): TurmaDaSemana {
  return {
    vinculoId: `v-${codigo}-${extra.turma ?? "A"}`,
    ofertaId: `o-${codigo}-${extra.turma ?? "A"}`,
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

const atalhos = (turmas: TurmaDaSemana[]) => {
  const s = montarSemana(turmas);
  return atalhosDaSemana(s.turmas, s.blocos);
};

describe("atalhos da Minha semana", () => {
  it("um por turma, pelo código com número em ordem, com o marcador e o nome", () => {
    const lista = atalhos([
      turma("FSI10", [["SEGUNDA", "19:00", "20:40"]], { cor: "teal" }),
      turma("FSI2", [["TERCA", "08:00", "09:40"]], { cor: "rose" }),
      turma("FSI2", [["QUARTA", "10:00", "11:40"]], { turma: "B" }),
    ]);
    expect(lista.map((a) => `${a.codigo} ${a.turma}`)).toEqual(["FSI2 A", "FSI2 B", "FSI10 A"]);
    expect(lista[0]).toEqual({ ofertaId: "o-FSI2-A", codigo: "FSI2", nome: "Disciplina FSI2", turma: "A", cor: "rose", inicio: "08:00" });
  });

  it("a aula mais cedo da turma, em qualquer dia, dá o turno do quadro", () => {
    const [a] = atalhos([
      turma("GSI011", [
        ["SEGUNDA", "20:50", "22:30"],
        ["QUINTA", "19:00", "20:40"],
      ]),
    ]);
    expect(a?.inicio).toBe("19:00");
  });

  it("a turma sem horário também entra, sem a aula mais cedo", () => {
    const lista = atalhos([turma("GSI050", []), turma("GSI011", [["SEGUNDA", "19:00", "20:40"]])]);
    expect(lista.map((a) => [a.codigo, a.inicio])).toEqual([
      ["GSI011", "19:00"],
      ["GSI050", null],
    ]);
  });

  it("a turma de outro curso, por equivalência, aparece pelo próprio código", () => {
    const lista = atalhos([
      turma("FCC102", [["TERCA", "08:00", "09:40"]], {
        equivalente: { equivalenciaId: "eq-1", origem: { id: "FSI202", codigo: "FSI202", nome: "Estruturas de Dados" }, curso: "CC" },
      }),
    ]);
    expect(lista.map((a) => a.codigo)).toEqual(["FCC102"]);
  });

  it("a turma indisponível fica fora, como na agenda; semana vazia, nenhum atalho", () => {
    const lista = atalhos([
      turma("GSI011", [["SEGUNDA", "19:00", "20:40"]]),
      turma("GSI020", [["TERCA", "19:00", "20:40"]], { disponivel: false, motivoIndisponivel: "Turma desativada." }),
    ]);
    expect(lista.map((a) => a.codigo)).toEqual(["GSI011"]);
    expect(atalhos([])).toEqual([]);
  });
});
