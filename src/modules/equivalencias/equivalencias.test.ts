import { describe, expect, it } from "vitest";

import { fraseDoHistorico, historicoDaAnalise, quemDecidiu, type RegistroDaAnalise } from "./historico";
import { linhasDosPrecedentes, precedentesDaDisciplina, textoDaContagem } from "./precedentes";
import {
  alternarNaEscolha,
  LIMITE_POR_LADO,
  matrizDoLado,
  metaDaDisciplina,
  motivoIndisponivel,
  opcoesDoSeletor,
  type DisciplinaDoSeletor,
  type MatrizDoSeletor,
} from "./seletor";
import {
  avisoDeCarga,
  avisoDeEmenta,
  avisoDeReabertura,
  chipsDeStatus,
  coberturaDeCarga,
  codigosDoLado,
  consequenciasDaAcao,
  contarEquivalenciasPorStatus,
  contextoDaAnalise,
  dataDaAnalise,
  descreverLado,
  estadoDaDecisao,
  lerFiltroEquivalencia,
  mudouASubstancia,
  resumoDoFormulario,
  rotuloDaAcao,
  rotuloDaTrilha,
  rotuloDoParecer,
  rotulosDaComparacao,
  statusDoFiltroEquivalencia,
  textoDoOutroLado,
  tituloDaAcao,
  totalDoLado,
} from "./visao";

const dia = (iso: string, hora = "15:00") => new Date(`${iso}T${hora}:00Z`);
const sp = (t: string | null | undefined) => t?.replace(/ /g, " ");

const gbc001 = { codigo: "GBC001", nome: "Algoritmos I", horas: 60 };
const gbc005 = { codigo: "GBC005", nome: "Cálculo I", horas: 45 };
const gbc006 = { codigo: "GBC006", nome: "Cálculo II", horas: 45 };
const facom = { codigo: "FACOM31102", nome: "Introdução à Ciência da Computação", horas: 30 };
const famo = { codigo: "FAMO310", nome: "Redes de Computadores e Sistemas Distribuídos", horas: 60 };
const gsi = { codigo: "GSI023", nome: "Redes de Computadores", horas: 60 };

describe("lista de equivalências", () => {
  it("lê o filtro da tela e o do enum dos links anteriores", () => {
    expect(lerFiltroEquivalencia("em-analise")).toBe("em-analise");
    expect(lerFiltroEquivalencia("EM_ANALISE")).toBe("em-analise");
    expect(lerFiltroEquivalencia("aprovada")).toBe("aprovadas");
    expect(lerFiltroEquivalencia("outro")).toBe("todas");
    expect(lerFiltroEquivalencia(undefined)).toBe("todas");
    expect(statusDoFiltroEquivalencia("rejeitadas")).toBe("REJEITADA");
    expect(statusDoFiltroEquivalencia("todas")).toBeUndefined();
  });

  it("conta por status e esconde chip vazio, menos Todas e o atual", () => {
    const contagem = contarEquivalenciasPorStatus([{ status: "APROVADA" }, { status: "APROVADA" }, { status: "EM_ANALISE" }]);
    expect(contagem).toEqual({ todas: 3, aprovadas: 2, "em-analise": 1, rejeitadas: 0 });
    expect(chipsDeStatus(contagem, "todas")).toEqual(["todas", "aprovadas", "em-analise"]);
    expect(chipsDeStatus(contagem, "rejeitadas")).toEqual(["todas", "aprovadas", "em-analise", "rejeitadas"]);
  });

  it("escreve cada lado com código e nome e junta o conjunto com +", () => {
    expect(descreverLado([gbc001])).toBe("GBC001 Algoritmos I");
    expect(descreverLado([gbc005, gbc006])).toBe("GBC005 + GBC006");
    expect(descreverLado([{ codigo: null, nome: "Algoritmos", horas: 60 }])).toBe("Algoritmos (sem código)");
    expect(descreverLado([{ codigo: " ", nome: "Algoritmos", horas: 60 }])).toBe("Algoritmos (sem código)");
    expect(descreverLado([gbc005, { codigo: null, nome: "Algoritmos", horas: 60 }])).toBe("GBC005 + Algoritmos (sem código)");
    expect(textoDoOutroLado("INTERNA", [facom], "BCC 2023")).toBe(
      "precisa cumprir FACOM31102 Introdução à Ciência da Computação (BCC 2023)",
    );
    expect(textoDoOutroLado("EXTERNA", [gsi])).toBe("vale como GSI023 Redes de Computadores");
  });

  it("a externa sem código aparece pelo nome, com (sem código), na trilha, no título e no aviso", () => {
    const semCodigo = { codigo: null, nome: "Algoritmos", horas: 60 };
    expect(codigosDoLado([semCodigo])).toBe("Algoritmos (sem código)");
    expect(codigosDoLado([gbc005, { ...semCodigo, codigo: "  " }])).toBe("GBC005 + Algoritmos (sem código)");
    expect(rotuloDaTrilha("EXTERNA", [gsi], [semCodigo])).toBe("Algoritmos (sem código) vale como GSI023");
    expect(avisoDeEmenta([{ ...semCodigo, ementa: null }])).toBe("Ementa de Algoritmos (sem código) não cadastrada.");
    expect(codigosDoLado([gbc005, gbc006])).toBe("GBC005 + GBC006");
  });

  it("a coordenação lê primeiro o que aproveita e depois o que precisa cumprir (00:23:02)", () => {
    expect(rotuloDaTrilha("INTERNA", [gbc001], [facom])).toBe("Para aproveitar GBC001, cumprir FACOM31102");
    expect(rotuloDaTrilha("INTERNA", [gbc001], [gbc005, gbc006])).toBe("Para aproveitar GBC001, cumprir GBC005 e GBC006");
    expect(rotuloDaTrilha("EXTERNA", [gsi], [famo])).toBe("FAMO310 vale como GSI023");
    expect(rotulosDaComparacao("INTERNA")).toEqual({ primeiro: "Para aproveitar", segundo: "O aluno precisa cumprir", seta: "exige" });
    expect(rotulosDaComparacao("EXTERNA").primeiro).toBe("Cursado fora");
  });

  it("data da lista de externas: a da decisão, ou a do cadastro", () => {
    const criadoEm = dia("2026-07-02");
    expect(dataDaAnalise({ status: "EM_ANALISE", analisadoEm: null, criadoEm })).toBe("02/07/2026");
    expect(dataDaAnalise({ status: "APROVADA", analisadoEm: dia("2026-07-05"), criadoEm })).toBe("05/07/2026");
  });
});

describe("comparação e decisão", () => {
  it("cobertura é o quanto o que se cumpre cobre da disciplina aproveitada", () => {
    expect(coberturaDeCarga([gbc001], [facom])).toEqual({ percentual: 50, texto: "Cumpre 30 h para aproveitar 60 h." });
    expect(coberturaDeCarga([gsi], [famo])).toEqual({ percentual: 100, texto: "Cumpre 60 h para aproveitar 60 h." });
    expect(coberturaDeCarga([facom], [gbc001])?.percentual).toBe(100);
    expect(coberturaDeCarga([], [facom])).toBeNull();
  });

  it("carga menor só avisa: a regra é igual ou maior e 80% da ementa (00:13:04)", () => {
    const aproveitada = { horas: 120 };
    expect(avisoDeCarga("INTERNA", [aproveitada], [{ horas: 105 }])).toBe(
      "A carga a cumprir (105 h) é menor que a aproveitada (120 h). A regra pede carga igual ou maior e 80% da ementa.",
    );
    expect(avisoDeCarga("EXTERNA", [{ horas: 60 }], [{ horas: 30 }])).toBe(
      "A carga cursada fora (30 h) é menor que a da UFU (60 h). A regra pede carga igual ou maior e 80% da ementa.",
    );
    expect(avisoDeCarga("INTERNA", [aproveitada], [{ horas: 120 }])).toBeNull();
    expect(avisoDeCarga("INTERNA", [{ horas: 90 }], [{ horas: 120 }])).toBeNull();
    expect(avisoDeCarga("INTERNA", [{ horas: 30 }], [{ horas: 15 }, { horas: 15 }])).toBeNull();
    expect(avisoDeCarga("INTERNA", [], [aproveitada])).toBeNull();
    expect(avisoDeCarga("INTERNA", [aproveitada], [])).toBeNull();
  });

  it("só mudar as disciplinas é mudar a substância", () => {
    const antes = { origem: new Set(["i:a"]), equivalente: new Set(["i:b", "i:c"]), tipo: "TOTAL" as const };
    expect(mudouASubstancia(antes, { origem: new Set(["i:a"]), equivalente: new Set(["i:c", "i:b"]) })).toBe(false);
    expect(mudouASubstancia(antes, { origem: new Set(["i:x"]), equivalente: antes.equivalente })).toBe(true);
    expect(mudouASubstancia(antes, { origem: antes.origem, equivalente: new Set(["i:b"]) })).toBe(true);
    expect(mudouASubstancia({ ...antes, tipo: "PARCIAL" }, { origem: antes.origem, equivalente: antes.equivalente })).toBe(true);
  });

  it("avisa a ementa que falta no cursado fora", () => {
    expect(avisoDeEmenta([{ ...famo, ementa: null }])).toBe("Ementa de FAMO310 não cadastrada.");
    expect(avisoDeEmenta([{ ...famo, ementa: "  " }, { codigo: "FAMO311", nome: "Redes II", horas: 30, ementa: null }])).toBe(
      "Ementas de FAMO310 e FAMO311 não cadastradas.",
    );
    expect(avisoDeEmenta([{ ...famo, ementa: "Camadas e protocolos." }])).toBeNull();
  });

  it("o cabeçalho diz o curso, o cadastro e a decisão", () => {
    const base = { escopo: "INTERNA" as const, ativa: true, criadoEm: dia("2026-07-02") };
    expect(sp(contextoDaAnalise({ ...base, status: "EM_ANALISE", analisadoEm: null }, "Sistemas de Informação"))).toBe(
      "Sistemas de Informação · cadastrada em 02/07/2026",
    );
    expect(sp(contextoDaAnalise({ ...base, status: "APROVADA", analisadoEm: dia("2026-07-03") }, "Sistemas de Informação"))).toBe(
      "Sistemas de Informação · cadastrada em 02/07/2026 · aprovada em 03/07/2026",
    );
  });

  it("estado da decisão: em análise, decidida com quem decidiu, inativa", () => {
    const eq = { escopo: "INTERNA" as const, status: "EM_ANALISE" as const, ativa: true, analisadoEm: null };
    expect(estadoDaDecisao(eq)).toEqual({ tipo: "em-analise" });
    expect(estadoDaDecisao({ ...eq, status: "APROVADA", analisadoEm: dia("2026-07-02") }, "você")).toEqual({
      tipo: "decidida",
      status: "APROVADA",
      texto: "Aprovada em 02/07/2026 por você",
    });
    expect(estadoDaDecisao({ ...eq, status: "REJEITADA", analisadoEm: dia("2026-07-02") }).tipo).toBe("decidida");
    expect(estadoDaDecisao({ ...eq, ativa: false })).toEqual({ tipo: "inativa", texto: "Equivalência inativa: reative para decidir." });
    expect(estadoDaDecisao({ ...eq, escopo: "EXTERNA", ativa: false })).toEqual({ tipo: "inativa", texto: "Análise inativa: reative para decidir." });
    expect(rotuloDoParecer("EM_ANALISE")).toBe("Parecer da última decisão");
    expect(rotuloDoParecer("APROVADA")).toBe("Parecer");
  });

  it("aviso de reabertura só na edição de análise decidida", () => {
    expect(avisoDeReabertura("INTERNA", "EM_ANALISE")).toBeNull();
    expect(avisoDeReabertura("INTERNA", "APROVADA")).toBe(
      "Mudar as disciplinas volta a análise para Em análise e a tira da consulta dos alunos; mudar só as observações não altera o status.",
    );
    expect(avisoDeReabertura("EXTERNA", "APROVADA")).not.toContain("alunos");
    expect(avisoDeReabertura("INTERNA", "REJEITADA")).not.toContain("alunos");
  });
});

describe("ações da análise", () => {
  it("título e botão com verbo e objeto", () => {
    expect(tituloDaAcao("rejeitar", "EXTERNA", [gsi], [famo])).toBe("Rejeitar a análise de FAMO310?");
    expect(tituloDaAcao("aprovar", "INTERNA", [gbc005, gbc006], [facom])).toBe("Aprovar a equivalência de GBC005 + GBC006?");
    expect(tituloDaAcao("reabrir", "INTERNA", [gbc001], [facom])).toBe("Reabrir a análise de GBC001?");
    expect(rotuloDaAcao("aprovar", "INTERNA")).toBe("Aprovar equivalência");
    expect(rotuloDaAcao("rejeitar", "EXTERNA")).toBe("Rejeitar análise");
    expect(rotuloDaAcao("reabrir", "INTERNA")).toBe("Reabrir análise");
  });

  it("consequências mudam com o escopo e o status", () => {
    expect(consequenciasDaAcao("rejeitar", { escopo: "EXTERNA", status: "EM_ANALISE" })).toEqual([
      "a análise passa a Rejeitada",
      "outros cursos veem a rejeição no catálogo",
      "dá para reabrir a análise depois",
    ]);
    expect(consequenciasDaAcao("aprovar", { escopo: "INTERNA", status: "EM_ANALISE" })).toContain("os alunos passam a ver a equivalência na consulta");
    expect(consequenciasDaAcao("reabrir", { escopo: "INTERNA", status: "APROVADA" })).toContain("sai da consulta dos alunos até a nova decisão");
    expect(consequenciasDaAcao("reabrir", { escopo: "INTERNA", status: "REJEITADA" })).toHaveLength(2);
    expect(consequenciasDaAcao("inativar", { escopo: "INTERNA", status: "APROVADA" })[0]).toBe("deixa de aparecer na consulta de equivalências dos alunos");
    expect(consequenciasDaAcao("inativar", { escopo: "EXTERNA", status: "APROVADA" })[0]).toBe("sai da lista ativa de precedentes externos");
    expect(consequenciasDaAcao("reativar", { escopo: "INTERNA", status: "EM_ANALISE" })).toEqual(["volta para a lista ativa e pode ser decidida"]);
    expect(consequenciasDaAcao("excluir", { escopo: "EXTERNA", status: "REJEITADA" })).toContain("o catálogo externo não é alterado");
    for (const acao of ["aprovar", "rejeitar", "reabrir", "inativar", "reativar", "excluir"] as const) {
      for (const c of consequenciasDaAcao(acao, { escopo: "INTERNA", status: "APROVADA" })) {
        expect(c.charAt(0)).toBe(c.charAt(0).toLowerCase());
        expect(c.endsWith(".")).toBe(false);
      }
    }
  });

  it("resumo fixo do formulário", () => {
    expect(resumoDoFormulario("INTERNA", [gbc001], [facom])).toBe("Para aproveitar GBC001, cumprir FACOM31102.");
    expect(resumoDoFormulario("EXTERNA", [gsi], [famo])).toBe("FAMO310 vale como GSI023.");
    expect(resumoDoFormulario("INTERNA", [famo], [])).toBe("Escolha as disciplinas dos dois lados.");
    expect(sp(totalDoLado([gbc005, gbc006]))).toBe("2 disciplinas · 90 h");
    expect(totalDoLado([gbc001])).toBeNull();
  });
});

describe("histórico da análise", () => {
  const registro = (id: string, acao: string, extra: Partial<RegistroDaAnalise> = {}): RegistroDaAnalise => ({
    id,
    acao,
    usuarioId: "u1",
    valorAnterior: null,
    valorNovo: null,
    criadoEm: dia("2026-07-02", "13:15"),
    usuario: { nome: "Coordenação Demo" },
    ...extra,
  });

  it("frases da própria análise, com quem fez", () => {
    expect(fraseDoHistorico(registro("1", "equivalencia.criar", { valorNovo: { status: "EM_ANALISE" } }), "u1")).toBe("criada em análise por você");
    expect(fraseDoHistorico(registro("1", "equivalencia.criar", { valorNovo: { status: "APROVADA" } }))).toBe("criada já aprovada por Coordenação Demo");
    expect(
      fraseDoHistorico(registro("2", "equivalencia.atualizar", { valorAnterior: { status: "APROVADA" }, valorNovo: { status: "EM_ANALISE" } }), "u1"),
    ).toBe("editada por você; a análise voltou para Em análise");
    expect(fraseDoHistorico(registro("3", "equivalencia.atualizar", { valorAnterior: { status: "APROVADA" }, valorNovo: { status: "APROVADA" } }), "u1")).toBe(
      "editada por você",
    );
    expect(fraseDoHistorico(registro("4", "equivalencia.reabrir"), "u2")).toBe("análise reaberta por Coordenação Demo");
  });

  it("agrupa por dia, com hora local e o que mudou", () => {
    const grupos = historicoDaAnalise(
      [
        registro("2", "equivalencia.aprovar", {
          criadoEm: dia("2026-07-03"),
          valorAnterior: { status: "EM_ANALISE", parecer: null },
          valorNovo: { status: "APROVADA", parecer: "Ementas equivalentes." },
        }),
        registro("1", "equivalencia.criar", { valorNovo: { status: "EM_ANALISE" } }),
      ],
      "2026-07-03",
      "u1",
    );
    expect(grupos.map((g) => g.rotulo)).toEqual(["Hoje", "Ontem"]);
    expect(grupos[1]!.itens[0]).toMatchObject({ hora: "10:15", frase: "criada em análise por você", mudancas: [] });
    expect(grupos[0]!.itens[0]!.mudancas).toEqual([
      { campo: "Status", antes: "Em análise", depois: "Aprovada" },
      { campo: "Parecer", antes: "Vazio", depois: "Ementas equivalentes." },
    ]);
  });

  it("quem decidiu é o registro de decisão mais recente", () => {
    const outro = { usuarioId: "u2", usuario: { nome: "Outra Coordenação" } };
    expect(
      quemDecidiu(
        [
          registro("3", "equivalencia.atualizar", { valorAnterior: { status: "APROVADA" }, valorNovo: { status: "APROVADA" } }),
          registro("2", "equivalencia.aprovar", outro),
          registro("1", "equivalencia.criar", { valorNovo: { status: "EM_ANALISE" } }),
        ],
        "u1",
      ),
    ).toBe("Outra Coordenação");
    expect(quemDecidiu([registro("1", "equivalencia.criar", { valorNovo: { status: "APROVADA" } })], "u1")).toBe("você");
    expect(quemDecidiu([registro("1", "equivalencia.criar", { valorNovo: { status: "EM_ANALISE" } })], "u1")).toBeNull();
  });
});

describe("precedentes do catálogo", () => {
  it("separa o seu curso dos outros e só oferece registrar sem análise sua", () => {
    const p = precedentesDaDisciplina(
      [
        { status: "APROVADA", ativa: true, cursoId: "outro" },
        { status: "REJEITADA", ativa: true, cursoId: "outro" },
        { status: "EM_ANALISE", ativa: false, cursoId: "meu" },
      ],
      ["meu"],
    );
    expect(p).toEqual({ seuCurso: null, outrosCursos: { APROVADA: 1, EM_ANALISE: 0, REJEITADA: 1 }, podeRegistrar: true });
    expect(linhasDosPrecedentes(p, 1)).toEqual(["Outros cursos: 1 aprovada, 0 em análise, 1 rejeitada"]);

    const meu = precedentesDaDisciplina([{ status: "EM_ANALISE", ativa: true, cursoId: "meu" }], ["meu"]);
    expect(meu.podeRegistrar).toBe(false);
    expect(linhasDosPrecedentes(meu, 2)).toEqual(["Seus cursos: 0 aprovadas, 1 em análise, 0 rejeitadas"]);
    expect(linhasDosPrecedentes(precedentesDaDisciplina([], ["meu"]), 1)).toEqual(["Nenhuma análise"]);
    expect(textoDaContagem({ APROVADA: 2, EM_ANALISE: 1, REJEITADA: 1 })).toBe("2 aprovadas, 1 em análise, 1 rejeitada");
  });
});

describe("seletor de disciplinas", () => {
  const matrizes: MatrizDoSeletor[] = [
    { id: "si24", cursoId: "si", cursoNome: "Sistemas de Informação", nome: "SI 2024", anoInicio: 2024 },
    { id: "si16", cursoId: "si", cursoNome: "Sistemas de Informação", nome: "SI 2016", anoInicio: 2016 },
    { id: "bcc23", cursoId: "bcc", cursoNome: "Ciência da Computação", nome: "BCC 2023", anoInicio: 2023 },
  ];
  const d = (id: string, matrizId: string, codigo: string, periodo: number | null = 1): DisciplinaDoSeletor => ({
    id,
    matrizId,
    codigo,
    nome: `Disciplina ${codigo}`,
    horas: 60,
    periodo,
    optativa: false,
  });
  const disciplinas = [d("a", "si24", "GBC001"), d("b", "si24", "GBC002", 2), d("c", "si16", "GSI001"), d("e", "bcc23", "FACOM31102")];
  const porId = new Map(disciplinas.map((x) => [x.id, x]));
  const matrizPorId = new Map(matrizes.map((m) => [m.id, m]));

  it("aplica as regras do serviço com o motivo", () => {
    const escolha = { origem: ["a"], equivalente: [] };
    expect(matrizDoLado(escolha.origem, porId)).toBe("si24");
    expect(motivoIndisponivel(porId.get("a")!, "origem", escolha, porId, matrizPorId)).toBeNull();
    expect(motivoIndisponivel(porId.get("c")!, "origem", escolha, porId, matrizPorId)).toBe("Este lado já usa SI 2024");
    expect(motivoIndisponivel(porId.get("a")!, "equivalente", escolha, porId, matrizPorId)).toBe("Já está no outro lado");
    expect(motivoIndisponivel(porId.get("b")!, "equivalente", escolha, porId, matrizPorId)).toBe("SI 2024 já está no outro lado");
    expect(motivoIndisponivel(porId.get("e")!, "equivalente", escolha, porId, matrizPorId)).toBeNull();
    const cheio = { origem: Array.from({ length: LIMITE_POR_LADO }, (_, i) => `x${i}`), equivalente: [] };
    expect(motivoIndisponivel(porId.get("e")!, "origem", cheio, porId, matrizPorId)).toBe("Limite de 20 por lado");
  });

  it("agrupa por matriz, filtra por curso permitido e busca sem acento", () => {
    const grupos = opcoesDoSeletor({ lado: "origem", escolha: { origem: [], equivalente: [] }, disciplinas, matrizes, cursosPermitidos: ["si"] });
    expect(grupos.map((g) => g.matriz.nome)).toEqual(["SI 2024", "SI 2016"]);
    expect(grupos[0]!.opcoes.map((o) => o.disciplina.codigo)).toEqual(["GBC001", "GBC002"]);
    const busca = opcoesDoSeletor({ lado: "equivalente", escolha: { origem: [], equivalente: [] }, disciplinas, matrizes, filtro: { busca: "facom" } });
    expect(busca.map((g) => g.matriz.nome)).toEqual(["BCC 2023"]);
    expect(opcoesDoSeletor({ lado: "equivalente", escolha: { origem: [], equivalente: [] }, disciplinas, matrizes, filtro: { matrizId: "si16" } })).toHaveLength(1);
  });

  it("marcar respeita o motivo; desmarcar sempre vale", () => {
    const escolha = { origem: ["a"], equivalente: [] };
    expect(alternarNaEscolha(escolha, "origem", porId.get("b")!, porId, matrizPorId).origem).toEqual(["a", "b"]);
    expect(alternarNaEscolha(escolha, "origem", porId.get("c")!, porId, matrizPorId)).toBe(escolha);
    expect(alternarNaEscolha(escolha, "origem", porId.get("a")!, porId, matrizPorId).origem).toEqual([]);
    expect(sp(metaDaDisciplina({ periodo: 3, optativa: true }))).toBe("3º período · Optativa");
    expect(metaDaDisciplina({ periodo: null, optativa: false })).toBe("Obrigatória");
  });
});
