import { describe, expect, it } from "vitest";

import {
  avaliarExclusaoDisciplina,
  avaliarExclusaoMatriz,
  efeitoDaExclusaoDisciplina,
  type LigacoesDisciplina,
  type LigacoesMatriz,
} from "./exclusao";
import {
  contarMatrizesPorStatus,
  dataDaMatriz,
  lerFiltroMatriz,
  metaDaMatriz,
  opcoesDeCursoAdmin,
  statusDoFiltroMatriz,
  sugestaoNovaVersao,
  textoDaFaixa,
} from "./lista";
import { resumirPublicacao, type DadosPublicacao } from "./publicacao";
import { agruparPorPeriodo, cargaExigida, contagemPorTipo, type DisciplinaMatriz } from "./visao";

const dia = (iso: string) => new Date(`${iso}T15:00:00Z`);

const semLigacao: LigacoesMatriz = {
  ofertas: 0,
  periodosComOferta: [],
  historicos: 0,
  equivalencias: 0,
  alunosNoPerfil: 0,
  disciplinas: 0,
  preRequisitos: 0,
};

describe("exclusão de matriz", () => {
  it("turma, histórico ou equivalência recusam, com a saída de arquivar", () => {
    const r = avaliarExclusaoMatriz({ ...semLigacao, ofertas: 12, periodosComOferta: ["2026/1"], historicos: 4 }, "PUBLICADA");
    expect(r).toEqual({
      permitido: false,
      recusa:
        "Há turmas desta matriz na oferta 2026/1 e histórico de alunos. Arquive a matriz: ela fica somente leitura, e quem a usa continua vendo o histórico.",
    });
  });

  it("muitas ofertas viram contagem; arquivada não sugere arquivar de novo", () => {
    const r = avaliarExclusaoMatriz(
      { ...semLigacao, ofertas: 9, periodosComOferta: ["2026/1", "2025/2", "2025/1", "2024/2"], equivalencias: 1 },
      "ARQUIVADA",
    );
    expect(r.permitido ? "" : r.recusa).toBe(
      "Há turmas desta matriz em 4 ofertas e equivalências que usam disciplinas desta matriz. A matriz já está arquivada: fica somente leitura, e quem a usa continua vendo o histórico.",
    );
  });

  it("sem dado ligado, lista o que sai junto e os alunos que mudam de matriz", () => {
    expect(avaliarExclusaoMatriz({ ...semLigacao, disciplinas: 42, preRequisitos: 30, alunosNoPerfil: 2 }, "RASCUNHO")).toEqual({
      permitido: true,
      consequencias: [
        "a matriz é apagada com 42 disciplinas e 30 relações de pré-requisito",
        "2 alunos têm esta matriz no perfil e passam à matriz padrão do curso",
      ],
    });
    expect(avaliarExclusaoMatriz({ ...semLigacao, alunosNoPerfil: 1 }, "RASCUNHO")).toEqual({
      permitido: true,
      consequencias: [
        "a matriz é apagada; ela não tem disciplinas",
        "1 aluno tem esta matriz no perfil e passa à matriz padrão do curso",
      ],
    });
  });
});

describe("exclusão de disciplina", () => {
  const nada: LigacoesDisciplina = { ofertas: 0, periodosComOferta: [], historicos: 0, equivalencias: 0, preRequisitos: 0 };

  it("recusa com o que impede", () => {
    const r = avaliarExclusaoDisciplina({ ...nada, ofertas: 2, periodosComOferta: ["2026/1", "2025/2"] });
    expect(r.permitido ? "" : r.recusa).toBe(
      "Há turmas desta disciplina nas ofertas 2026/1 e 2025/2. A disciplina fica na matriz enquanto esses registros existirem.",
    );
  });

  it("permitida, diz quantas relações saem junto", () => {
    expect(avaliarExclusaoDisciplina({ ...nada, preRequisitos: 3 })).toEqual({
      permitido: true,
      consequencias: ["a disciplina sai da matriz", "3 relações de pré-requisito saem junto"],
    });
    expect(avaliarExclusaoDisciplina({ ...nada, preRequisitos: 1 })).toMatchObject({
      consequencias: ["a disciplina sai da matriz", "1 relação de pré-requisito sai junto"],
    });
    expect(efeitoDaExclusaoDisciplina(3)).toBe(
      "Remove também 3 relações de pré-requisito. Só é possível enquanto a matriz está em rascunho.",
    );
    expect(efeitoDaExclusaoDisciplina(0)).toBe("Só é possível enquanto a matriz está em rascunho.");
  });
});

describe("publicação", () => {
  const dados = (d: Partial<DadosPublicacao> = {}): DadosPublicacao => ({
    anoInicio: 2026,
    disciplinas: [
      { ativa: true, periodoVisual: 1, periodoRecomendado: 1 },
      { ativa: true, periodoVisual: 3, periodoRecomendado: 2 },
      { ativa: false, periodoVisual: 4, periodoRecomendado: 4 },
    ],
    outrasPublicadas: [],
    ciclo: null,
    ...d,
  });

  it("única publicada do curso vira a padrão; conta ativas, inativas e o período a sincronizar", () => {
    const r = resumirPublicacao(dados());
    expect(r).toMatchObject({ ativas: 2, inativas: 1, sincronizar: 1, viraPadrao: true, recusa: null, aviso: null });
    expect(r.consequencias).toEqual([
      "alunos que a escolherem no perfil passam a vê‑la",
      "por ser a única publicada do curso, vira a padrão de quem não escolheu matriz",
      "código, carga, tipo e pré-requisitos ficam bloqueados",
      "para mudar a estrutura depois, crie uma nova versão",
      "1 disciplina terá o período recomendado atualizado para o período do quadro",
      "2 disciplinas ativas; 1 inativa fica fora da vista dos alunos",
    ]);
  });

  it("maior ano vira a padrão; ano menor deixa a padrão atual", () => {
    const outras = [
      { nome: "SI 2016", anoInicio: 2016 },
      { nome: "SI 2022", anoInicio: 2022 },
    ];
    expect(resumirPublicacao(dados({ outrasPublicadas: outras })).consequencias[1]).toBe(
      "por ter o maior ano de início do curso, vira a padrão de quem não escolheu matriz (SI 2022 continua publicada)",
    );
    const antiga = resumirPublicacao(dados({ anoInicio: 2020, outrasPublicadas: outras }));
    expect(antiga.viraPadrao).toBe(false);
    expect(antiga.consequencias[1]).toBe(
      "SI 2022 continua a padrão de quem não escolheu matriz, por ter o maior ano de início do curso",
    );
  });

  it("sem disciplina ativa, recusa; ciclo vira aviso sem impedir", () => {
    const vazia = resumirPublicacao(dados({ disciplinas: [{ ativa: false, periodoVisual: 1, periodoRecomendado: 1 }] }));
    expect(vazia.recusa).toBe("Adicione ao menos uma disciplina ativa antes de publicar.");
    const ciclo = resumirPublicacao(dados({ ciclo: ["GBC001", "GBC002", "GBC003", "GBC001"] }));
    expect(ciclo.recusa).toBeNull();
    expect(ciclo.aviso).toBe(
      "Há um ciclo de pré-requisitos entre GBC001, GBC002 e GBC003. Nenhuma delas fica liberada para os alunos enquanto o ciclo existir.",
    );
  });
});

describe("lista de matrizes", () => {
  it("filtro do endereço, status e contagem dos chips", () => {
    expect(lerFiltroMatriz("Rascunho")).toBe("rascunho");
    expect(lerFiltroMatriz("qualquer")).toBe("todas");
    expect(statusDoFiltroMatriz("arquivada")).toBe("ARQUIVADA");
    expect(statusDoFiltroMatriz("todas")).toBeUndefined();
    expect(contarMatrizesPorStatus([{ status: "RASCUNHO" }, { status: "PUBLICADA" }, { status: "PUBLICADA" }])).toEqual({
      todas: 3,
      rascunho: 1,
      publicada: 2,
      arquivada: 0,
    });
  });

  it("linha da matriz com milhar e datas por estado", () => {
    const sem = (t: string) => t.replace(/ /g, " ");
    expect(sem(metaDaMatriz({ periodos: 8, obrigatorias: 40, optativas: 46, horas: 3150 }))).toBe(
      "8 períodos · 40 obrigatórias e 46 optativas · 3.150 h",
    );
    expect(sem(metaDaMatriz({ periodos: 1, obrigatorias: 1, optativas: 0, horas: 60 }))).toBe("1 período · 1 obrigatória · 60 h");
    expect(sem(metaDaMatriz({ periodos: 2, obrigatorias: 0, optativas: 1, horas: 60 }))).toBe("2 períodos · 1 optativa · 60 h");
    const hoje = dia("2026-10-09");
    const datas = { alteradaEm: dia("2026-10-07"), publicadaEm: dia("2026-07-02"), arquivadaEm: null };
    expect(dataDaMatriz({ ...datas, status: "RASCUNHO" }, hoje)).toBe("alterada em 07/10");
    expect(dataDaMatriz({ ...datas, status: "RASCUNHO", alteradaEm: dia("2025-12-01") }, hoje)).toBe("alterada em 01/12/2025");
    expect(dataDaMatriz({ ...datas, status: "PUBLICADA" }, hoje)).toBe("desde 02/07/2026");
    expect(dataDaMatriz({ ...datas, status: "ARQUIVADA" }, hoje)).toBe("alterada em 07/10");
  });

  it("frase da faixa de estado", () => {
    expect(textoDaFaixa({ status: "RASCUNHO", publicadaEm: null, arquivadaEm: null })).toBe(
      "Rascunho: os alunos ainda não veem esta matriz.",
    );
    expect(textoDaFaixa({ status: "PUBLICADA", publicadaEm: dia("2026-07-02"), arquivadaEm: null })).toBe(
      "Publicada em 02/07/2026. Os alunos veem esta matriz. Nas disciplinas, só nome, período, cor, ementa e a divisão entre teórica e prática podem mudar.",
    );
    expect(textoDaFaixa({ status: "ARQUIVADA", publicadaEm: null, arquivadaEm: dia("2026-10-07") })).toBe(
      "Arquivada em 07/10/2026. Somente leitura.",
    );
  });

  it("nova versão sugere a cópia e o primeiro ano livre", () => {
    expect(sugestaoNovaVersao({ nome: "SI 2024" }, [2024, 2026, 2027], 2026)).toEqual({ nome: "SI 2024 (cópia)", ano: 2028 });
    expect(sugestaoNovaVersao({ nome: "BCC" }, [2023], 2026)).toEqual({ nome: "BCC (cópia)", ano: 2026 });
  });

  it("filtro de curso da administração com a universidade e o curso inativo marcado", () => {
    expect(
      opcoesDeCursoAdmin([
        { id: "a", nome: "Sistemas de Informação", ativo: true, universidadeSigla: "UFU" },
        { id: "b", nome: "Curso antigo", ativo: false, universidadeSigla: "FICT" },
      ]),
    ).toEqual([
      { valor: "a", rotulo: "UFU · Sistemas de Informação" },
      { valor: "b", rotulo: "FICT · Curso antigo (inativo)" },
    ]);
  });
});

describe("carga exigida", () => {
  it("o total do PPC vence a soma do catálogo, e o que falta na grade aparece à parte", () => {
    expect(cargaExigida({ chExigida: 3150, chOptativas: 120, chComplementares: 100 }, 2930)).toEqual({
      total: 3150,
      obrigatorias: 2930,
      optativas: 120,
      complementares: 100,
      foraDaGrade: 0,
    });
    expect(cargaExigida({ chExigida: 3250, chOptativas: 120, chComplementares: 65 }, 2745).foraDaGrade).toBe(320);
    expect(cargaExigida({ chExigida: 3000, chOptativas: 120, chComplementares: 100 }, 2930).foraDaGrade).toBe(0);
  });

  it("sem o total, soma as partes; sem nada, só as obrigatórias", () => {
    expect(cargaExigida({ chExigida: null, chOptativas: 120, chComplementares: 100 }, 2930).total).toBe(3150);
    expect(cargaExigida({ chExigida: null, chOptativas: null, chComplementares: null }, 2490)).toEqual({
      total: 2490,
      obrigatorias: 2490,
      optativas: null,
      complementares: null,
      foraDaGrade: 0,
    });
  });

  it("contagem por tipo", () => {
    expect(contagemPorTipo(41, 51)).toBe("41 obrigatórias e 51 optativas");
    expect(contagemPorTipo(1, 0)).toBe("1 obrigatória");
    expect(contagemPorTipo(0, 2)).toBe("2 optativas");
    expect(contagemPorTipo(0, 0)).toBe("0 obrigatórias");
  });
});

describe("grupos por período na coordenação", () => {
  const d = (id: string, periodo: number, optativa = false): DisciplinaMatriz => ({
    id,
    codigo: id.toUpperCase(),
    nome: id,
    periodo,
    cargaHoraria: 60,
    chTeorica: 60,
    chPratica: 0,
    optativa,
    cor: "teal",
  });

  it("até a quantidade de períodos, inclusive os vazios, e as optativas no fim", () => {
    const grupos = agruparPorPeriodo([d("a", 1), d("b", 3), d("c", 9, true)], { ate: 4 });
    expect(grupos.map((g) => [g.chave, g.disciplinas.length, g.horas])).toEqual([
      ["periodo-1", 1, 60],
      ["periodo-2", 0, 0],
      ["periodo-3", 1, 60],
      ["periodo-4", 0, 0],
      ["optativas", 1, 60],
    ]);
  });

  it("sem a opção, período vazio não vira grupo (a visão do aluno)", () => {
    expect(agruparPorPeriodo([d("a", 1), d("b", 3)]).map((g) => g.chave)).toEqual(["periodo-1", "periodo-3"]);
  });
});
