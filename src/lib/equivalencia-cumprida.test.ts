import { describe, expect, it } from "vitest";

import {
  comTurmasEquivalentes,
  cumpridasPorEquivalencia,
  equivalentesQueCumprem,
  situacaoDasEquivalentes,
  textoValeComo,
  type DisciplinaDaEquivalencia,
  type EquivalenciaDaMatriz,
  type RegistroParaEquivalencia,
} from "./equivalencia-cumprida";

const d = (codigo: string, cursoId = "bsi", cargaHoraria = 60): DisciplinaDaEquivalencia => ({
  id: codigo,
  codigo,
  nome: `Disciplina ${codigo}`,
  cursoId,
  cargaHoraria,
});

const eq = (
  id: string,
  origem: DisciplinaDaEquivalencia[],
  equivalentes: DisciplinaDaEquivalencia[],
  tipo: "TOTAL" | "PARCIAL" = "TOTAL",
): EquivalenciaDaMatriz => ({ id, tipo, origem, equivalentes });

const reg = (
  status: RegistroParaEquivalencia["status"],
  periodoCursado: string | null = "2025/1",
): RegistroParaEquivalencia => ({ status, periodoCursado });

describe("cumpridasPorEquivalencia", () => {
  it("1:1 aprovada cumpre a origem e diz por qual disciplina", () => {
    const r = cumpridasPorEquivalencia([eq("e1", [d("GSI021")], [d("FACOM32304")])], {
      FACOM32304: reg("APROVADA"),
    });
    expect(r.cumpridas.GSI021).toEqual({
      status: "APROVADA",
      equivalenciaId: "e1",
      via: [
        {
          id: "FACOM32304",
          codigo: "FACOM32304",
          nome: "Disciplina FACOM32304",
          status: "APROVADA",
          periodoCursado: "2025/1",
        },
      ],
    });
    expect(r.avisos).toEqual({});
  });

  it("1:2 só cumpre com o grupo inteiro; incompleta vira aviso com o que falta", () => {
    const e = eq("e2", [d("GSI030")], [d("FACOM33001"), d("FACOM33002")]);
    const metade = cumpridasPorEquivalencia([e], { FACOM33001: reg("APROVADA") });
    expect(metade.cumpridas).toEqual({});
    expect(metade.avisos.GSI030).toEqual([
      expect.objectContaining({
        motivo: "incompleta",
        faltam: [{ codigo: "FACOM33002", nome: "Disciplina FACOM33002" }],
      }),
    ]);

    const inteira = cumpridasPorEquivalencia([e], {
      FACOM33001: reg("APROVADA"),
      FACOM33002: reg("APROVADA", "2025/2"),
    });
    expect(inteira.cumpridas.GSI030?.status).toBe("APROVADA");
    expect(inteira.cumpridas.GSI030?.via.map((v) => v.codigo)).toEqual([
      "FACOM33001",
      "FACOM33002",
    ]);
  });

  it("1:2 com uma aprovada e outra em curso deixa a origem em curso", () => {
    const e = eq("e2", [d("GSI030")], [d("FACOM33001"), d("FACOM33002")]);
    const r = cumpridasPorEquivalencia([e], {
      FACOM33001: reg("APROVADA"),
      FACOM33002: reg("CURSANDO", "2026/2"),
    });
    expect(r.cumpridas.GSI030?.status).toBe("CURSANDO");
  });

  it("2:1: uma equivalente cumpre as duas origens", () => {
    const r = cumpridasPorEquivalencia([eq("e3", [d("A1"), d("A2")], [d("B1")])], {
      B1: reg("APROVADA"),
    });
    expect(Object.keys(r.cumpridas).sort()).toEqual(["A1", "A2"]);
  });

  it("parcial e outro curso não cumprem: só avisam", () => {
    const r = cumpridasPorEquivalencia(
      [
        eq("p", [d("GSI001")], [d("FAGEN39050")], "PARCIAL"),
        eq("c", [d("GSI002")], [d("GBC001", "bcc")]),
      ],
      { FAGEN39050: reg("APROVADA"), GBC001: reg("APROVADA") },
    );
    expect(r.cumpridas).toEqual({});
    expect(r.avisos.GSI001?.map((a) => a.motivo)).toEqual(["parcial"]);
    expect(r.avisos.GSI002?.map((a) => a.motivo)).toEqual(["outro-curso"]);
  });

  it("em curso na equivalente deixa a origem em curso; reprovada não muda nada", () => {
    const r = cumpridasPorEquivalencia(
      [eq("e1", [d("GSI021")], [d("FACOM32304")]), eq("e4", [d("GSI022")], [d("FACOM32305")])],
      { FACOM32304: reg("CURSANDO", "2026/2"), FACOM32305: reg("REPROVADA") },
    );
    expect(r.cumpridas.GSI021?.status).toBe("CURSANDO");
    expect(r.cumpridas.GSI022).toBeUndefined();
    expect(r.avisos.GSI022).toBeUndefined();
  });

  it("duas equivalências para a mesma origem: vale a aprovada", () => {
    const r = cumpridasPorEquivalencia(
      [eq("cursando", [d("GSI021")], [d("X1")]), eq("aprovada", [d("GSI021")], [d("X2")])],
      { X1: reg("CURSANDO"), X2: reg("APROVADA") },
    );
    expect(r.cumpridas.GSI021?.equivalenciaId).toBe("aprovada");
  });
});

describe("a disciplina cursada aproveita uma só", () => {
  const gsi006 = [
    eq("ed1", [d("FACOM32302")], [d("GSI006")]),
    eq("ap2", [d("FACOM32201")], [d("GSI006")]),
  ];

  it("GSI006 cumpre uma das duas; a outra avisa onde a cursada foi usada", () => {
    const r = cumpridasPorEquivalencia(gsi006, { GSI006: reg("APROVADA") });
    expect(Object.keys(r.cumpridas)).toEqual(["FACOM32201"]);
    expect(r.avisos.FACOM32201).toBeUndefined();
    expect(r.avisos.FACOM32302).toEqual([
      expect.objectContaining({
        equivalenciaId: "ed1",
        motivo: "ja-usada",
        aproveita: ["FACOM32201"],
        cursadas: [expect.objectContaining({ codigo: "GSI006" })],
      }),
    ]);
  });

  it("a origem já aprovada não gasta a cursada, que fica para a outra", () => {
    const r = cumpridasPorEquivalencia(gsi006, {
      GSI006: reg("APROVADA"),
      FACOM32201: reg("APROVADA"),
    });
    expect(Object.keys(r.cumpridas)).toEqual(["FACOM32302"]);
    expect(r.avisos).toEqual({});
  });

  it("a origem lançada como Equivalência curricular já gastou a cursada: o histórico prevalece", () => {
    const r = cumpridasPorEquivalencia(gsi006, {
      GSI006: reg("APROVADA"),
      FACOM32302: { ...reg("APROVADA"), situacaoDocumento: "Equivalência curricular" },
    });
    expect(r.cumpridas).toEqual({});
    expect(r.avisos.FACOM32201?.[0]).toMatchObject({
      motivo: "ja-usada",
      aproveita: ["FACOM32302"],
    });
    expect(r.avisos.FACOM32302).toBeUndefined();
  });

  it("em curso nos dois lados não gasta: o registro da própria disciplina resolve", () => {
    const r = cumpridasPorEquivalencia(gsi006, {
      GSI006: reg("CURSANDO"),
      FACOM32201: reg("CURSANDO"),
    });
    expect(r.cumpridas.FACOM32201).toBeUndefined();
    expect(r.cumpridas.FACOM32302?.status).toBe("CURSANDO");
  });

  it("a linha de 2:1 cumpre as duas; a outra, da mesma origem, não gasta nem avisa", () => {
    const r = cumpridasPorEquivalencia(
      [
        eq("so-uma", [d("FACOM32101", "bsi", 30)], [d("GSI003")]),
        eq("as-duas", [d("FACOM32101", "bsi", 30), d("FACOM32104", "bsi", 30)], [d("GSI003")]),
      ],
      { GSI003: reg("APROVADA") },
    );
    expect(Object.keys(r.cumpridas).sort()).toEqual(["FACOM32101", "FACOM32104"]);
    expect(r.cumpridas.FACOM32101?.equivalenciaId).toBe("as-duas");
    expect(r.avisos).toEqual({});
  });

  it("vence a linha que cobre mais horas; só disputa quem tem o grupo inteiro", () => {
    const linhas = [
      eq("gsi009", [d("GSI009", "bsi", 30)], [d("FACOM32101")]),
      eq("gsi003", [d("GSI003", "bsi", 60)], [d("FACOM32101"), d("FACOM32104")]),
    ];
    const inteira = cumpridasPorEquivalencia(linhas, {
      FACOM32101: reg("APROVADA"),
      FACOM32104: reg("APROVADA"),
    });
    expect(Object.keys(inteira.cumpridas)).toEqual(["GSI003"]);
    expect(inteira.avisos.GSI009?.[0]).toMatchObject({
      motivo: "ja-usada",
      aproveita: ["GSI003"],
    });

    const metade = cumpridasPorEquivalencia(linhas, { FACOM32101: reg("APROVADA") });
    expect(Object.keys(metade.cumpridas)).toEqual(["GSI009"]);
    expect(metade.avisos.GSI003?.map((a) => a.motivo)).toEqual(["incompleta"]);
  });

  it("a aprovada passa na frente da em curso, mesmo cobrindo menos horas", () => {
    const r = cumpridasPorEquivalencia(
      [
        eq("em-curso", [d("A", "bsi", 120)], [d("Q"), d("R")]),
        eq("aprovada", [d("B", "bsi", 30)], [d("R")]),
      ],
      { Q: reg("CURSANDO"), R: reg("APROVADA") },
    );
    expect(Object.keys(r.cumpridas)).toEqual(["B"]);
    expect(r.avisos.A?.[0]).toMatchObject({ motivo: "ja-usada", aproveita: ["B"] });
  });

  it("sem aviso quando outra linha já cumpre a origem", () => {
    const r = cumpridasPorEquivalencia(
      [eq("a-q", [d("A")], [d("Q")]), eq("b-q", [d("B")], [d("Q")]), eq("b-r", [d("B")], [d("R")])],
      { Q: reg("APROVADA"), R: reg("APROVADA") },
    );
    expect(r.cumpridas.A?.equivalenciaId).toBe("a-q");
    expect(r.cumpridas.B?.equivalenciaId).toBe("b-r");
    expect(r.avisos).toEqual({});
  });

  it("outro curso não disputa: só avisa, e não gasta a cursada", () => {
    const r = cumpridasPorEquivalencia(
      [eq("outro", [d("A", "bcc")], [d("Q")]), eq("mesmo", [d("B")], [d("Q")])],
      { Q: reg("APROVADA") },
    );
    expect(Object.keys(r.cumpridas)).toEqual(["B"]);
    expect(r.avisos.A?.map((a) => a.motivo)).toEqual(["outro-curso"]);
  });
});

describe("importação e folha", () => {
  const lista = [
    eq("e1", [d("GSI021")], [d("FACOM32304")]),
    eq("e5", [d("GSI022")], [d("FACOM32304")]),
    eq("p", [d("GSI030")], [d("FACOM39999")], "PARCIAL"),
  ];

  it("as equivalentes que podem cumprir, cada uma com o que vale", () => {
    expect(equivalentesQueCumprem(lista)).toEqual([
      {
        id: "FACOM32304",
        codigo: "FACOM32304",
        nome: "Disciplina FACOM32304",
        valePara: [
          { codigo: "GSI021", nome: "Disciplina GSI021" },
          { codigo: "GSI022", nome: "Disciplina GSI022" },
        ],
      },
    ]);
  });

  it("a folha da origem mostra as turmas da equivalente, sem repetir", () => {
    const t = (ofertaId: string) => ({ ofertaId, turma: ofertaId });
    const r = comTurmasEquivalentes(
      { FACOM32304: [t("o1")], GSI021: [t("o0")], FACOM39999: [t("o9")] },
      lista,
    );
    expect(r.GSI021).toEqual([t("o0"), { ...t("o1"), como: "FACOM32304" }]);
    expect(r.GSI022).toEqual([{ ...t("o1"), como: "FACOM32304" }]);
    expect(r.GSI030).toBeUndefined();
  });
});

describe("situacaoDasEquivalentes", () => {
  const derivadas = [
    { id: "GSI001", codigo: "GSI001", nome: "Empreendedorismo", progresso: "APROVADA" as const },
    { id: "GSI021", codigo: "GSI021", nome: "Banco de Dados 2", progresso: "BLOQUEADA" as const },
    { id: "GSI030", codigo: "GSI030", nome: "Projeto", progresso: "LIBERADA" as const },
  ];

  it("o código equivalente leva a situação da origem; parcial e outro curso ficam de fora", () => {
    const r = situacaoDasEquivalentes(derivadas, [
      eq("e1", [d("GSI001")], [d("FAGEN39050")]),
      eq("e2", [d("GSI021")], [d("FACOM32304")]),
      eq("e3", [d("GSI030")], [d("FACOM33001"), d("FACOM33002")]),
      eq("p", [d("GSI030")], [d("FACOM39999")], "PARCIAL"),
      eq("c", [d("GSI030")], [d("GBC001", "bcc")]),
    ]);
    expect(r.FAGEN39050).toEqual({
      progresso: "APROVADA",
      origem: [{ codigo: "GSI001", nome: "Empreendedorismo" }],
      junto: [],
      alternativas: false,
    });
    expect(r.FACOM32304?.progresso).toBe("BLOQUEADA");
    expect(r.FACOM33001).toMatchObject({ progresso: "LIBERADA", junto: ["FACOM33002"] });
    expect(r.FACOM39999).toBeUndefined();
    expect(r.GBC001).toBeUndefined();
  });

  it("com várias origens, a que ainda pede a turma", () => {
    const r = situacaoDasEquivalentes(derivadas, [eq("e", [d("GSI001"), d("GSI030")], [d("B1")])]);
    expect(r.B1?.progresso).toBe("LIBERADA");
    expect(textoValeComo(r.B1!)).toBe("Vale como GSI001 Empreendedorismo e GSI030 Projeto.");
  });

  it("linhas diferentes viram alternativa: a disciplina aproveita uma só", () => {
    const r = situacaoDasEquivalentes(derivadas, [
      eq("e1", [d("GSI001")], [d("B1")]),
      eq("e2", [d("GSI030")], [d("B1")]),
    ]);
    expect(r.B1?.alternativas).toBe(true);
    expect(textoValeComo(r.B1!)).toBe("Vale como GSI001 Empreendedorismo ou GSI030 Projeto.");
  });

  it("a mesma origem em duas linhas não é alternativa", () => {
    const r = situacaoDasEquivalentes(derivadas, [
      eq("e1", [d("GSI001"), d("GSI030")], [d("B1")]),
      eq("e2", [d("GSI001")], [d("B1")]),
    ]);
    expect(r.B1?.alternativas).toBe(false);
  });

  it("texto com o resto do grupo", () => {
    expect(
      textoValeComo({ origem: [{ codigo: "GSI030", nome: "Projeto" }], junto: ["FACOM33002"] }),
    ).toBe("Vale como GSI030 Projeto, junto com FACOM33002.");
  });
});
