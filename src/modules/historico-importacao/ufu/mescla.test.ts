import { describe, expect, it } from "vitest";

import { HISTORICO_EXEMPLO, linhasDoVisual, montarValidavel } from "./amostras";
import { conferirHistoricos } from "./conferir";
import { consolidarTentativas, frequenciaDaTentativa, notaDoApp, type DisciplinaConsolidada } from "./consolidar";
import { comOQuePodeValer, planejarMescla, resumirPlano, textoForaDaMatriz, type ForaDaMatriz, type RegistroAtual } from "./plano";
import { lerHistoricoValidavel } from "./validavel";
import { lerHistoricoVisual } from "./visual";

const validavel = lerHistoricoValidavel(montarValidavel(HISTORICO_EXEMPLO));
const visual = lerHistoricoVisual(linhasDoVisual(HISTORICO_EXEMPLO).join("\n"));

describe("consolidarTentativas", () => {
  const c = Object.fromEntries(consolidarTentativas(validavel.tentativas).map((d) => [d.codigo, d]));

  it("vale a aprovação mais recente e conta as reprovações", () => {
    expect(c.EXE002).toMatchObject({ status: "APROVADA", nota: 81, frequencia: 94, periodo: "2025/2", tentativas: 2, reprovacoes: 1 });
  });

  it("equivalência é aprovação sem nota nem frequência", () => {
    expect(c.EXE003).toMatchObject({ status: "APROVADA", nota: null, frequencia: null, situacaoLida: "Equivalência curricular" });
  });

  it("matriculado depois de reprovar: cursando, sem nota", () => {
    expect(c.EXE004).toMatchObject({ status: "CURSANDO", nota: null, frequencia: null, periodo: "2026/1", reprovacoes: 2 });
  });

  it("só reprovações: a mais recente", () => {
    const so = consolidarTentativas(validavel.tentativas.filter((t) => t.codigo === "EXE004" && t.situacao === "REPROVADA"));
    expect(so).toEqual([expect.objectContaining({ codigo: "EXE004", status: "REPROVADA", periodo: "2025/2", nota: null })]);
  });

  it("trancamento não vira registro", () => {
    expect(consolidarTentativas([{ ...validavel.tentativas[0]!, situacao: "OUTRA", situacaoLida: "Trancamento" }])).toEqual([]);
  });

  it("mantém a nota de 0 a 100 do documento e calcula a frequência", () => {
    expect([notaDoApp(78), notaDoApp(100), notaDoApp(66.5), notaDoApp(null), notaDoApp(120)]).toEqual([78, 100, 66.5, null, null]);
    expect(frequenciaDaTentativa({ faltas: 6, aulas: 72, situacaoLida: "Aprovado" })).toBe(92);
    expect(frequenciaDaTentativa({ faltas: null, aulas: 60, situacaoLida: "Equivalência curricular" })).toBeNull();
  });
});

describe("conferirHistoricos", () => {
  it("os dois do mesmo dia batem", () => {
    expect(conferirHistoricos(validavel, visual, "2026-03-12")).toEqual({ bloqueios: [], avisos: [] });
  });

  it("sem o Visual: nada a cruzar, só o prazo do Validável", () => {
    expect(conferirHistoricos(validavel, null, "2026-03-12")).toEqual({ bloqueios: [], avisos: [] });
    expect(conferirHistoricos(validavel, null, "2026-07-21").avisos).toEqual([
      "O Histórico Validável venceu em 08/06/2026. Se você cursou algo depois de 10/03/2026, emita um novo.",
    ]);
  });

  it("matrículas diferentes impedem", () => {
    const outro = { ...visual, matricula: "12099XYZ999" };
    expect(conferirHistoricos(validavel, outro, "2026-03-12").bloqueios).toEqual([
      "Os dois históricos são de matrículas diferentes. Envie os dois do mesmo aluno.",
    ]);
  });

  it("avisa datas distantes, Validável vencido e semestres que não batem", () => {
    const novo = {
      ...visual,
      emitidoEm: "2026-07-20",
      cra: 70.1,
      semestres: [...visual.semestres, { periodo: "2026/2", codigos: ["EXE009"], cra: null, mga: null }],
    };
    expect(conferirHistoricos(validavel, novo, "2026-07-21").avisos).toEqual([
      "Os históricos foram emitidos com 132 dias de diferença. Se algo mudou entre as datas, emita os dois de novo.",
      "O Histórico Validável venceu em 08/06/2026. Se você cursou algo depois de 10/03/2026, emita um novo.",
      "O Histórico Visual tem disciplinas que o Validável não traz em 2026/2. Emita os dois no mesmo dia.",
      "O CRA dos históricos é diferente (68,250 e 70,100). Vale o do Validável.",
    ]);
  });
});

describe("planejarMescla", () => {
  const consolidadas = consolidarTentativas(validavel.tentativas);
  const matriz = [
    { id: "d1", codigo: "EXE001", nome: "Introdução ao Exemplo" },
    { id: "d2", codigo: "EXE002", nome: "Cálculo de Exemplo" },
    { id: "d3", codigo: "EXE003", nome: "Gestão de Projetos" },
    { id: "d4", codigo: "EXE004", nome: "Estruturas de Exemplo" },
    { id: "d9", codigo: "EXE009", nome: "Optativa que o aluno marcou" },
  ];
  const antes = "2026-03-01T12:00:00.000Z";
  const depois = "2026-03-10T15:00:00.000Z";
  const registro = (disciplinaId: string, r: Partial<RegistroAtual>): RegistroAtual => ({
    disciplinaId,
    status: "APROVADA",
    nota: null,
    frequencia: null,
    periodoCursado: null,
    situacaoDocumento: null,
    atualizadoEm: antes,
    ...r,
  });

  it("sem histórico no app: tudo novo e marcado; o que está fora da matriz só aparece", () => {
    const plano = planejarMescla(consolidadas, matriz, [], "2026-03-10");
    expect(plano.itens.map((i) => [i.codigo, i.acao, i.marcado])).toEqual([
      ["EXE001", "nova", true],
      ["EXE002", "nova", true],
      ["EXE003", "nova", true],
      ["EXE004", "nova", true],
    ]);
    expect(plano.foraDaMatriz).toEqual([{ codigo: "FACOM90001", nome: "Trabalho de Exemplo", status: "CURSANDO", periodo: "2026/1" }]);
    expect(resumirPlano(plano)).toEqual({ novas: 4, atualiza: 0, iguais: 0, conflitos: 0, fora: 1, mantidos: 0 });
  });

  it("importar de novo o que foi gravado não muda nada", () => {
    const primeiro = planejarMescla(consolidadas, matriz, [], "2026-03-10");
    const gravado = primeiro.itens.map((i) => registro(i.disciplinaId, { ...i.novo, atualizadoEm: "2026-03-12T10:00:00.000Z" }));
    const segundo = planejarMescla(consolidadas, matriz, gravado, "2026-03-10");
    expect(segundo.itens.every((i) => i.acao === "igual" && !i.marcado)).toBe(true);
  });

  it("registro antigo e diferente é atualizado; o que mudou depois da emissão é conflito desmarcado", () => {
    const plano = planejarMescla(
      consolidadas,
      matriz,
      [
        registro("d1", { status: "CURSANDO", periodoCursado: "2025/1" }),
        registro("d2", { status: "REPROVADA", nota: 28, atualizadoEm: depois }),
      ],
      "2026-03-10",
    );
    const [d1, d2] = plano.itens;
    expect(d1).toMatchObject({ acao: "atualiza", marcado: true, mudancas: ["status", "nota", "frequencia"] });
    expect(d2).toMatchObject({ acao: "conflito", marcado: false, atual: { status: "REPROVADA", nota: 28 } });
  });

  it("mesma situação: a nota que o documento não traz fica a do app", () => {
    const plano = planejarMescla(
      consolidadas,
      matriz,
      [registro("d3", { status: "APROVADA", nota: 90, periodoCursado: "2025-1" })],
      "2026-03-10",
    );
    expect(plano.itens.find((i) => i.codigo === "EXE003")).toMatchObject({ acao: "igual", novo: { nota: 90, periodoCursado: "2025/1" } });
  });

  it("não apaga o que os documentos não citam", () => {
    const plano = planejarMescla(consolidadas, matriz, [registro("d9", {}), registro("d1", { status: "PENDENTE" })], "2026-03-10");
    expect(plano.mantidos).toBe(1);
    expect(plano.itens.some((i) => i.disciplinaId === "d9")).toBe(false);
  });

  it("sem a data de emissão, mudar um registro existente é conflito", () => {
    const plano = planejarMescla(consolidadas, matriz, [registro("d1", { status: "CURSANDO" })], null);
    expect(plano.itens[0]).toMatchObject({ acao: "conflito", marcado: false });
  });

  it("equivalente de outra matriz do curso: o registro fica nela e diz para qual vale", () => {
    const valePara = [{ codigo: "EXE009", nome: "Optativa que o aluno marcou" }];
    const equivalentes = [
      { id: "q1", codigo: "FACOM90001", nome: "Trabalho de Exemplo", valePara },
      { id: "q2", codigo: "EXE001", nome: "Mesmo código em outra matriz", valePara },
    ];
    const plano = planejarMescla(consolidadas, matriz, [], "2026-03-10", equivalentes);
    expect(plano.foraDaMatriz).toEqual([]);
    expect(plano.itens.find((i) => i.codigo === "FACOM90001")).toMatchObject({
      disciplinaId: "q1",
      acao: "nova",
      marcado: true,
      valePara,
      novo: { status: "CURSANDO", periodoCursado: "2026/1" },
    });
    expect(plano.itens.find((i) => i.codigo === "EXE001")).toMatchObject({ disciplinaId: "d1", valePara: null });
  });

  it("a situação do documento vai junto, mas sozinha não é mudança", () => {
    const plano = planejarMescla(consolidadas, matriz, [], "2026-03-10");
    expect(plano.itens.find((i) => i.codigo === "EXE003")?.novo.situacaoDocumento).toBe("Equivalência curricular");
    const gravado = plano.itens.map((i) => registro(i.disciplinaId, { ...i.novo, situacaoDocumento: null }));
    const denovo = planejarMescla(consolidadas, matriz, gravado, "2026-03-10");
    expect(denovo.itens.every((i) => i.acao === "igual" && i.mudancas.length === 0)).toBe(true);
    expect(denovo.itens.find((i) => i.codigo === "EXE003")).toMatchObject({
      atual: { situacaoDocumento: null },
      novo: { situacaoDocumento: "Equivalência curricular" },
    });
  });

  it("disciplina repetida na consolidação entra uma vez", () => {
    const repetida: DisciplinaConsolidada[] = [...consolidadas, { ...consolidadas[0]!, codigo: "exe001" }];
    expect(planejarMescla(repetida, matriz, [], "2026-03-10").itens.filter((i) => i.disciplinaId === "d1")).toHaveLength(1);
  });
});

describe("cursada fora da matriz", () => {
  const fora = (codigo: string, status: ForaDaMatriz["status"] = "APROVADA"): ForaDaMatriz => ({
    codigo,
    nome: `Nome ${codigo}`,
    status,
    periodo: "2025/1",
  });

  it("a aprovada fica como ainda não aproveitada; a reprovada, só como fora da matriz", () => {
    expect(textoForaDaMatriz(fora("X1"))).toBe("Fora da sua matriz: ainda não aproveitada");
    expect(textoForaDaMatriz(fora("X1", "REPROVADA"))).toBe("Fora da sua matriz");
    expect(textoForaDaMatriz({ status: "APROVADA", podeValerPor: ["GSI007", "GSI008"] })).toBe(
      "Fora da sua matriz: ainda não aproveitada. Pode valer por GSI007 ou GSI008 quando a equivalência for lançada no seu histórico",
    );
  });

  it("pode valer só com tudo o que a equivalência exige aprovado", () => {
    const r = comOQuePodeValer({ itens: [], foraDaMatriz: [fora("X1"), fora("X2"), fora("X3", "CURSANDO")] }, [
      { origens: ["GSI007"], exigidas: ["x1"] },
      { origens: ["GSI008"], exigidas: ["X1", "X2"] },
      { origens: ["GSI009"], exigidas: ["X2", "X3"] },
      { origens: ["GSI010"], exigidas: ["X3"] },
    ]);
    expect(r.map((f) => [f.codigo, f.podeValerPor])).toEqual([
      ["X1", ["GSI007", "GSI008"]],
      ["X2", ["GSI008"]],
      ["X3", undefined],
    ]);
  });

  it("a disciplina da matriz já cumprida não aparece", () => {
    const itens = planejarMescla(
      consolidarTentativas(validavel.tentativas),
      [{ id: "d1", codigo: "EXE002", nome: "Exemplo" }],
      [],
      "2026-03-10",
    ).itens;
    const r = comOQuePodeValer({ itens, foraDaMatriz: [fora("X1")] }, [{ origens: ["EXE002"], exigidas: ["X1"] }]);
    expect(r[0]!.podeValerPor).toBeUndefined();
  });
});
