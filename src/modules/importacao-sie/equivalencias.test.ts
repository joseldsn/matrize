import { describe, expect, it } from "vitest";

import {
  blocosDoCurriculo,
  chaveDaDecisao,
  classificarBlocos,
  conjuntoDe,
  mesmoCampus,
  resumoDaClassificacao,
  textoDoPlanoDeEquivalencias,
  type BlocoDoSie,
  type MatrizCandidata,
  type OrigemDosBlocos,
} from "./equivalencias";

const matriz = (id: string, cursoId: string, codigos: string[], extra: Partial<MatrizCandidata> = {}): MatrizCandidata => ({
  id,
  nome: id,
  cursoId,
  campus: "Santa Mônica",
  anoInicio: 2023,
  publicada: true,
  disciplinas: new Map(codigos.map((c) => [c, `${id}-${c}`])),
  ...extra,
});

const bloco = (origem: string, codigos: string[], numero = "01"): BlocoDoSie => ({
  origem,
  bloco: numero,
  itens: codigos.map((codigo) => ({ codigo, nome: `Disciplina ${codigo}` })),
});

const origem: OrigemDosBlocos = { matrizId: "bsi-2022", campus: "Santa Mônica", publicada: true, codigos: new Set(["GSI006", "GSI003"]) };

const classificar = (blocos: BlocoDoSie[], matrizes: MatrizCandidata[], extra: Partial<OrigemDosBlocos> = {}, decisoes: string[] = []) =>
  classificarBlocos({ blocos, origem: { ...origem, ...extra }, matrizes, decisoes: new Set(decisoes) });

describe("classificação dos blocos do currículo", () => {
  it("o conjunto é a identidade do bloco: ordem, caixa e número não importam", () => {
    expect(conjuntoDe(["FACOM32302", "facom32201 "])).toBe("FACOM32201+FACOM32302");
    const r = classificar(
      [bloco("GSI006", ["FACOM32201", "FACOM32302"], "01"), bloco("GSI006", ["FACOM32302", "FACOM32201"], "07")],
      [matriz("bcc", "cc", ["FACOM32201", "FACOM32302"])],
    );
    expect(r.novas).toHaveLength(1);
  });

  it("decisão da coordenação vence: rejeitada ou inativa não volta nem vira texto", () => {
    const r = classificar([bloco("GSI006", ["FACOM32201"])], [matriz("bcc", "cc", ["FACOM32201"])], {}, [
      chaveDaDecisao("GSI006", "FACOM32201"),
    ]);
    expect([r.novas, r.informativas, r.decididas]).toEqual([[], [], 1]);
  });

  it("uma equivalência por curso, na matriz publicada mais nova", () => {
    const r = classificar(
      [bloco("GSI006", ["FACOM32201"])],
      [
        matriz("bcc-2012", "cc", ["FACOM32201"], { anoInicio: 2012 }),
        matriz("bcc-2023", "cc", ["FACOM32201"]),
        matriz("bcc-2030", "cc", ["FACOM32201"], { anoInicio: 2030, publicada: false }),
        matriz("bia-2023", "ia", ["FACOM32201"]),
      ],
    );
    expect(r.novas[0]!.matrizes.map((m) => [m.id, m.disciplinaIds])).toEqual([
      ["bcc-2023", ["bcc-2023-FACOM32201"]],
      ["bia-2023", ["bia-2023-FACOM32201"]],
    ]);
    expect(resumoDaClassificacao(r).novas).toBe(2);
  });

  it("outra matriz do mesmo curso serve, e a própria fica de fora", () => {
    const propria = matriz("bsi-2022", "si", ["GSI006", "LIBRAS02"]);
    expect(classificar([bloco("GSI006", ["LIBRAS02"])], [propria]).informativas[0]!.motivo).toBe("SEM_MATRIZ");
    const r = classificar([bloco("GSI006", ["LIBRAS02"])], [propria, matriz("bsi-2016", "si", ["LIBRAS02"], { anoInicio: 2016 })]);
    expect(r.novas[0]!.matrizes.map((m) => m.id)).toEqual(["bsi-2016"]);
  });

  it("todas as disciplinas precisam estar na mesma matriz: bloco não se divide", () => {
    const juntas = classificar(
      [bloco("GSI003", ["FACOM32101", "FACOM32104"])],
      [matriz("bcc", "cc", ["FACOM32101"]), matriz("bia", "ia", ["FACOM32104"])],
    );
    expect(juntas.novas).toEqual([]);
    expect(juntas.informativas[0]).toMatchObject({ motivo: "MATRIZES_DIFERENTES", conjunto: "FACOM32101+FACOM32104", campus: null });

    const faltaUma = classificar([bloco("GSI003", ["FACOM32101", "GCC014"])], [matriz("bcc", "cc", ["FACOM32101"])]);
    expect(faltaUma.informativas[0]).toMatchObject({ motivo: "SEM_MATRIZ" });
    expect(faltaUma.informativas[0]!.itens.map((i) => i.nome)).toEqual(["Disciplina FACOM32101", "Disciplina GCC014"]);
  });

  it("outro campus vira informação, com o nome do campus", () => {
    const r = classificar([bloco("GSI006", ["GSI601"])], [matriz("bsi-mc", "mc", ["GSI601"], { campus: "Monte Carmelo" })]);
    expect(r.novas).toEqual([]);
    expect(r.informativas[0]).toMatchObject({ motivo: "OUTRO_CAMPUS", campus: "Monte Carmelo" });
  });

  it("campus desconhecido não separa, e a grafia não importa", () => {
    expect(mesmoCampus(null, "Monte Carmelo")).toBe(true);
    expect(mesmoCampus("Campus Santa Mônica", "santa monica")).toBe(true);
    expect(mesmoCampus("Santa Mônica", "Monte Carmelo")).toBe(false);
  });

  it("matriz de origem em rascunho só espera a publicação", () => {
    const r = classificar([bloco("GSI006", ["FACOM32201"]), bloco("GSI003", ["GCC014"])], [matriz("bcc", "cc", ["FACOM32201"])], {
      publicada: false,
      matrizId: null,
    });
    expect(r.novas).toEqual([]);
    expect(r.informativas.map((l) => [l.origem, l.motivo])).toEqual([
      ["GSI006", "ORIGEM_EM_RASCUNHO"],
      ["GSI003", "SEM_MATRIZ"],
    ]);
  });

  it("matriz em rascunho não é candidata do lado equivalente: o código segue sem matriz", () => {
    expect(classificar([bloco("GSI006", ["X1"])], []).informativas[0]!.motivo).toBe("SEM_MATRIZ");
  });

  it("bloco de disciplina que não está na matriz de destino fica de fora", () => {
    const r = classificar([bloco("OUTRA", ["FACOM32201"])], [matriz("bcc", "cc", ["FACOM32201"])]);
    expect([r.novas, r.informativas, r.semOrigem]).toEqual([[], [], 1]);
  });

  it("os blocos do relatório levam o nome de cada disciplina", () => {
    expect(blocosDoCurriculo([{ origem: "GSI006", bloco: "01", equivalentes: ["GCC014"], nomes: { GCC014: "Estatística" } }])).toEqual([
      { origem: "GSI006", bloco: "01", itens: [{ codigo: "GCC014", nome: "Estatística" }] },
    ]);
  });
});

describe("texto do plano", () => {
  const vazio = { novas: 0, matrizes: [], emRascunho: 0, semMatriz: 0, outroCampus: 0, matrizesDiferentes: 0, decididas: 0 };

  it("diz o que entra, o que só informa e o que já estava decidido", () => {
    expect(
      textoDoPlanoDeEquivalencias({
        ...vazio,
        novas: 43,
        matrizes: ["BCC 2023-1", "BIA 2023"],
        semMatriz: 100,
        outroCampus: 45,
        matrizesDiferentes: 1,
        decididas: 30,
      }),
    ).toBe(
      "43 equivalências novas com as matrizes BCC 2023-1 e BIA 2023, aprovadas como o relatório registra. 146 ficam só como informação para o aluno: 100 sem matriz cadastrada, 45 de outro campus e 1 em matrizes diferentes. 30 já estavam decididas e não mudam.",
    );
    expect(textoDoPlanoDeEquivalencias({ ...vazio, novas: 1, matrizes: ["BCC 2023-1"], outroCampus: 1, decididas: 1 })).toBe(
      "1 equivalência nova com a matriz BCC 2023-1, aprovada como o relatório registra. 1 fica só como informação para o aluno: 1 de outro campus. 1 já estava decidida e não muda.",
    );
  });

  it("em rascunho, avisa que entram ao publicar", () => {
    expect(textoDoPlanoDeEquivalencias({ ...vazio, emRascunho: 49, semMatriz: 2 })).toBe(
      "49 equivalências entram quando a matriz for publicada. 2 ficam só como informação para o aluno: 2 sem matriz cadastrada.",
    );
  });

  it("sem bloco nenhum", () => {
    expect(textoDoPlanoDeEquivalencias(vazio)).toBe("O relatório não traz equivalências para esta matriz.");
  });
});
