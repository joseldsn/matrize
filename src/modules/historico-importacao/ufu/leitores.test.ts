import { describe, expect, it } from "vitest";

import { RegraDeNegocio } from "@/lib/erros";

import { HISTORICO_EXEMPLO, item, linhasDoVisual, montarValidavel, type HistoricoSintetico } from "./amostras";
import { lerHistoricoValidavel, situacaoDaTentativa } from "./validavel";
import { lerHistoricoVisual } from "./visual";

const recusa = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    expect(e).toBeInstanceOf(RegraDeNegocio);
    return { mensagem: (e as RegraDeNegocio).message, campo: (e as RegraDeNegocio).campo };
  }
  throw new Error("Não recusou.");
};

describe("lerHistoricoValidavel", () => {
  const h = lerHistoricoValidavel(montarValidavel(HISTORICO_EXEMPLO));

  it("lê o cabeçalho e o fechamento", () => {
    expect(h).toMatchObject({
      tipo: "validavel",
      matricula: "12099XYZ001",
      nome: "Aluna Exemplo de Teste",
      curso: { codigo: "999999XX", nome: "Graduação em Curso de Exemplo: Bacharelado - Noturno" },
      curriculo: "2020-1",
      ingresso: { ano: 2024, semestre: 1 },
      emitidoEm: "2026-03-10",
      validoAte: "2026-06-08",
      cra: 68.25,
      mga: 68.25,
      situacaoAluno: "Aluno com Vínculo",
      cargaHoraria: { exigida: 3000, integralizada: 420 },
    });
  });

  it("lê cada linha pelas colunas do cabeçalho, com o nome e a situação quebrados", () => {
    expect(h.tentativas.map((t) => `${t.periodo} ${t.codigo} ${t.situacao}`)).toEqual([
      "2025/1 EXE001 APROVADA",
      "2025/1 EXE002 REPROVADA",
      "2025/1 EXE003 APROVADA",
      "2025/1 EXE004 REPROVADA",
      "2025/2 EXE002 APROVADA",
      "2025/2 EXE004 REPROVADA",
      "2026/1 FACOM90001 CURSANDO",
      "2026/1 EXE004 CURSANDO",
    ]);
    expect(h.tentativas[0]).toMatchObject({ cargaHoraria: 60, nota: 78, faltas: 6, aulas: 72, origem: null });
    expect(h.tentativas[2]).toMatchObject({
      nome: "Gestão de Projetos de Tecnologia da Informação",
      situacaoLida: "Equivalência curricular",
      nota: null,
      faltas: null,
      aulas: 60,
      origem: "54321",
    });
    expect(h.tentativas[6]).toMatchObject({ codigo: "FACOM90001", cargaHoraria: 120, nota: null, faltas: null, aulas: null });
  });

  it("lê os totais do semestre, com e sem a coluna de créditos", () => {
    expect(h.periodos).toEqual([
      { periodo: "2025/1", cargaHoraria: 240, mga: 70, cra: 70 },
      { periodo: "2025/2", cargaHoraria: 120, mga: 65.5, cra: 68.25 },
      { periodo: "2026/1", cargaHoraria: 180, mga: 0, cra: 0 },
    ]);
  });

  it("segue o semestre de uma página para a outra", () => {
    const linhas = Array.from({ length: 60 }, (_, i) => ({
      codigo: `EXE${String(100 + i)}`,
      nome: `Disciplina ${i}`,
      ch: "60",
      nota: "70",
      faltas: "0",
      aulas: "72",
      situacao: "Aprovado",
    }));
    const longo: HistoricoSintetico = {
      ...HISTORICO_EXEMPLO,
      semestres: [{ ano: 2025, semestre: 1, total: { ch: "3600", mga: "70,000", cra: "70,000" }, linhas }],
    };
    const paginas = montarValidavel(longo);
    expect(paginas.length).toBeGreaterThan(3);
    const lido = lerHistoricoValidavel(paginas);
    expect(lido.tentativas).toHaveLength(60);
    expect(new Set(lido.tentativas.map((t) => t.periodo))).toEqual(new Set(["2025/1"]));
  });

  it("recusa o Visual no campo do Validável e o que não é histórico da UFU", () => {
    const visual = linhasDoVisual(HISTORICO_EXEMPLO).map((s, i) => item(40, 800 - i * 12, s, 400));
    expect(recusa(() => lerHistoricoValidavel([{ pagina: 1, itens: visual }]))).toEqual({
      mensagem: "Este é o Histórico Visual. Envie-o no outro campo.",
      campo: "validavel",
    });
    expect(recusa(() => lerHistoricoValidavel([{ pagina: 1, itens: [item(40, 800, "Boletim escolar")] }]))).toEqual({
      mensagem: "Este arquivo não é o Histórico Validável da UFU.",
      campo: "validavel",
    });
  });
});

describe("situacaoDaTentativa", () => {
  it("traduz as situações do documento", () => {
    expect(situacaoDaTentativa("Aprovado")).toBe("APROVADA");
    expect(situacaoDaTentativa("Equivalência curricular")).toBe("APROVADA");
    expect(situacaoDaTentativa("S/Aproveitamento")).toBe("REPROVADA");
    expect(situacaoDaTentativa("Reprovado por Frequência")).toBe("REPROVADA");
    expect(situacaoDaTentativa("Matrícula")).toBe("CURSANDO");
    expect(situacaoDaTentativa("Trancamento")).toBe("OUTRA");
  });

  it("conta a isenção como aprovação", () => {
    expect(situacaoDaTentativa("Isenção")).toBe("APROVADA");
    expect(situacaoDaTentativa("Isento")).toBe("APROVADA");
  });
});

describe("lerHistoricoVisual", () => {
  const texto = linhasDoVisual(HISTORICO_EXEMPLO).join("\n");

  it("lê o cabeçalho e o Cálculo do CRA, sem o CPF", () => {
    const v = lerHistoricoVisual(texto);
    expect(v).toMatchObject({
      tipo: "visual",
      matricula: "12099XYZ001",
      nome: "Aluna Exemplo de Teste",
      curso: { codigo: "999999XX" },
      curriculo: "2020-1",
      ingresso: { ano: 2024, semestre: 1 },
      emitidoEm: "2026-03-11",
      cra: 68.25,
      mga: 68.25,
    });
    expect(JSON.stringify(v)).not.toMatch(/CPF|000\.000/);
    expect(v.semestres).toEqual([
      { periodo: "2025/1", codigos: ["EXE001", "EXE002", "EXE003", "EXE004"], cra: 70, mga: 70 },
      { periodo: "2025/2", codigos: ["EXE002", "EXE004"], cra: 68.25, mga: 65.5 },
      { periodo: "2026/1", codigos: ["FACOM90001", "EXE004"], cra: null, mga: null },
    ]);
  });

  it("junta a linha do semestre que quebrou", () => {
    const quebrado = texto.replace("EXE002 EXE003 EXE004 70,000", "EXE002\nEXE003 EXE004 70,000");
    expect(lerHistoricoVisual(quebrado).semestres[0]!.codigos).toEqual(["EXE001", "EXE002", "EXE003", "EXE004"]);
  });

  it("recusa o Validável no campo do Visual e o histórico escolar antigo nos dois campos", () => {
    expect(recusa(() => lerHistoricoVisual("HISTÓRICO ESCOLAR\nTotal Créditos/Carga Horária no Período:"))).toEqual({
      mensagem: "Este é o Histórico Validável. Envie-o no outro campo.",
      campo: "visual",
    });
    const antigo = ["HISTÓRICO ESCOLAR", "Disciplina Nota Faltas"];
    expect(recusa(() => lerHistoricoVisual(antigo.join("\n")))).toEqual({
      mensagem: "Este arquivo não é o Histórico Visual da UFU.",
      campo: "visual",
    });
    expect(recusa(() => lerHistoricoValidavel([{ pagina: 1, itens: antigo.map((s, i) => item(40, 800 - i * 12, s)) }]))).toEqual({
      mensagem: "Este arquivo não é o Histórico Validável da UFU.",
      campo: "validavel",
    });
  });
});
