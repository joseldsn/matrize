import { describe, expect, it } from "vitest";

import { comPontos } from "@/lib/contagem";

import type { DisciplinaDoCurriculo } from "./curriculo";
import {
  contarTurmas,
  detalheDaDisciplina,
  filtrarTurmas,
  gruposDaMatriz,
  motivoSemImportacao,
  resumoDaMatriz,
  resumoDoPlano,
  rotuloDoBotao,
  textoDaCarga,
  textoDasEquivalencias,
  textoDoResultado,
} from "./revisao";
import type { PlanoSie, TurmaPrevia } from "./service";

const plano = (p: Partial<PlanoSie>): PlanoSie => ({
  criarCurso: false,
  criarMatriz: false,
  periodo: null,
  turmasNovas: 0,
  turmasComMudanca: 0,
  atualizaEquivalencias: false,
  nadaAFazer: null,
  ...p,
});

const nomes = { curso: "Sistemas de Informação", matriz: "BSI 2022-2", periodo: "2026/2" };

function disc(codigo: string, periodo: number | null, extra: Partial<DisciplinaDoCurriculo> = {}): DisciplinaDoCurriculo {
  return {
    codigo,
    nome: `Disciplina ${codigo}`,
    periodo,
    tipo: periodo === null ? "OPTATIVA" : "OBRIGATORIA",
    natureza: periodo === null ? "OPTATIVA" : "OBRIGATORIA",
    cargaHoraria: 60,
    chTeorica: 60,
    chPratica: 0,
    unidade: "FACOM",
    preRequisitos: [],
    requisitoTexto: null,
    chVencidaMinima: null,
    periodosVencidosMinimo: null,
    ...extra,
  };
}

const turma = (chave: string, situacao: TurmaPrevia["situacao"]): TurmaPrevia => ({
  chave,
  codigo: chave,
  nome: chave,
  turma: "S",
  docentes: null,
  sala: null,
  vagas: null,
  vagasOcupadas: null,
  escopo: null,
  horarios: [],
  situacao,
  matriz: null,
  mudancas: [],
  alunosNaSemana: 0,
  avisos: [],
});

describe("o que a importação faz", () => {
  it("resume o plano numa frase e dá o rótulo do botão", () => {
    const tudo = plano({ criarCurso: true, criarMatriz: true, periodo: "criar", turmasNovas: 57 });
    expect(resumoDoPlano(tudo, nomes)).toBe("Cria o curso Sistemas de Informação, a matriz BSI 2022-2 e a oferta 2026/2 com 57 turmas.");
    expect(rotuloDoBotao(tudo)).toBe("Criar matriz e importar 57 turmas");

    const soTurmas = plano({ periodo: "complementar", turmasNovas: 1 });
    expect(resumoDoPlano(soTurmas, nomes)).toBe("Adiciona 1 turma à oferta 2026/2.");
    expect(rotuloDoBotao(soTurmas)).toBe("Importar 1 turma");

    const matrizEComplemento = plano({
      criarMatriz: true,
      periodo: "complementar",
      turmasNovas: 4,
    });
    expect(resumoDoPlano(matrizEComplemento, nomes)).toBe("Cria a matriz BSI 2022-2 e adiciona 4 turmas à oferta 2026/2.");
    expect(rotuloDoBotao(plano({ criarMatriz: true }))).toBe("Criar matriz");

    expect(resumoDoPlano(plano({ nadaAFazer: "A matriz já existe." }), nomes)).toBeNull();
  });

  it("turmas que já existem só entram com a caixa de atualizar marcada", () => {
    const soMudancas = plano({ periodo: "complementar", turmasComMudanca: 12 });
    expect(motivoSemImportacao(soMudancas, false)).toBe(
      "Todas as turmas do relatório já estão na oferta. Para gravar o que mudou, marque Atualizar as turmas que já existem.",
    );
    expect(resumoDoPlano(soMudancas, nomes, false)).toBeNull();
    expect(motivoSemImportacao(soMudancas, true)).toBeNull();
    expect(resumoDoPlano(soMudancas, nomes, true)).toBe("Atualiza 12 turmas da oferta 2026/2.");
    expect(rotuloDoBotao(soMudancas, true)).toBe("Atualizar 12 turmas");

    const tudo = plano({ criarMatriz: true, periodo: "complementar", turmasNovas: 1, turmasComMudanca: 12 });
    expect(resumoDoPlano(tudo, nomes, true)).toBe("Cria a matriz BSI 2022-2, adiciona 1 turma à oferta 2026/2 e atualiza 12 turmas.");
    expect(rotuloDoBotao(tudo, true)).toBe("Criar matriz, importar 1 turma e atualizar 12 turmas");
    expect(rotuloDoBotao(tudo, false)).toBe("Criar matriz e importar 1 turma");
    expect(motivoSemImportacao(plano({ periodo: "complementar", turmasNovas: 1, turmasComMudanca: 3 }), false)).toBeNull();
  });

  it("resume a matriz e a carga sem travessão", () => {
    const m = {
      qtdePeriodos: 8,
      disciplinas: Array.from({ length: 89 }, (_, i) => disc(`X${i}`, 1)),
      porNatureza: { OBRIGATORIA: 37, OPTATIVA: 46, ACE: 3, PROJETO: 2, ESTAGIO: 1 },
      preRequisitos: 27,
    };
    expect(resumoDaMatriz(m)).toBe(
      "8 períodos, 89 disciplinas (37 obrigatórias, 3 de extensão, 2 de projeto de graduação, 1 estágio e 46 optativas) e 27 pré-requisitos",
    );
    expect(
      resumoDaMatriz({
        ...m,
        porNatureza: { OBRIGATORIA: 89, OPTATIVA: 0, ACE: 0, PROJETO: 0, ESTAGIO: 0 },
        preRequisitos: 0,
      }),
    ).toBe("8 períodos, 89 disciplinas e nenhum pré-requisito");
    expect(textoDaCarga({ total: 3030, optativas: 120, complementares: 60 })).toBe(
      "3.030 h no total, 120 h em optativas e 60 h em atividades complementares",
    );
    expect(textoDaCarga({ total: null, optativas: null, complementares: null })).toBeNull();
  });
});

describe("revisão", () => {
  it("diz o que as equivalências do relatório vão virar", () => {
    const equivalencias = {
      novas: 3,
      matrizes: ["BSI 2016-1", "BSI 2024-1"],
      emRascunho: 0,
      semMatriz: 2,
      outroCampus: 0,
      matrizesDiferentes: 0,
      decididas: 0,
    };
    expect(textoDasEquivalencias({ equivalencias })).toBe(
      "3 equivalências novas com as matrizes BSI 2016-1 e BSI 2024-1, aprovadas como o relatório registra. 2 ficam só como informação para o aluno: 2 sem matriz cadastrada.",
    );
  });

  it("matriz que já existe entra na importação quando as equivalências mudam", () => {
    const atualiza = plano({ atualizaEquivalencias: true });
    expect(motivoSemImportacao(atualiza, false)).toBeNull();
    expect(resumoDoPlano(atualiza, nomes)).toBe("Atualiza as equivalências da matriz.");
    expect(rotuloDoBotao(atualiza)).toBe("Atualizar equivalências");
  });

  it("agrupa por período com as optativas por último", () => {
    const g = gruposDaMatriz([disc("B", 2), disc("O", null), disc("A", 1), disc("C", 2, { cargaHoraria: 30 })]);
    expect(g.map((x) => [x.titulo, x.disciplinas.map((d) => d.codigo), x.totais])).toEqual([
      ["1º período", ["A"], comPontos(["1 disciplina", "60 h"])],
      ["2º período", ["B", "C"], comPontos(["2 disciplinas", "90 h"])],
      ["Optativas", ["O"], comPontos(["1 disciplina", "60 h"])],
    ]);
    expect(
      detalheDaDisciplina(
        disc("D", 3, {
          preRequisitos: ["A", "B"],
          requisitoTexto: "Carga horária vencida: 1695 h",
        }),
      ),
    ).toBe(comPontos(["60 h", "FACOM", "Pré-requisitos: A, B", "Carga horária vencida: 1695 h"]));
  });

  it("conta e filtra as turmas pela situação", () => {
    const turmas = [turma("a", "nova"), turma("b", "nova"), turma("c", "ja-existe"), turma("d", "sem-disciplina"), turma("e", "sem-turma")];
    expect(contarTurmas(turmas)).toEqual({ todas: 5, novas: 2, "ja-existe": 1, mudancas: 0, fora: 2 });
    expect(filtrarTurmas(turmas, "fora").map((t) => t.chave)).toEqual(["d", "e"]);
  });

  it("filtra as turmas que já existem e mudam no relatório", () => {
    const c = { ...turma("c", "ja-existe"), mudancas: [{ campo: "professor" as const, antes: "Ana", depois: "Ana Maria" }] };
    expect(contarTurmas([turma("a", "nova"), c, turma("d", "ja-existe")]).mudancas).toBe(1);
    expect(filtrarTurmas([c, turma("d", "ja-existe")], "mudancas").map((t) => t.chave)).toEqual(["c"]);
  });

  it("diz o que foi criado e quantas turmas entraram", () => {
    expect(
      textoDoResultado({
        cursoId: "c",
        cursoNome: "Sistemas de Informação",
        cursoCriado: false,
        matriz: {
          id: "m",
          nome: "BSI 2022-2",
          disciplinas: 89,
          preRequisitos: 27,
        },
        equivalencias: { novas: 0, informativas: 49 },
        periodo: { id: "p", nome: "2026/2", criado: true, turmas: 57, horarios: 112, turmasAtualizadas: 0 },
      }).texto,
    ).toBe(
      "Criou a matriz BSI 2022-2, com 89 disciplinas e 27 pré-requisitos. Registrou 49 linhas informativas do currículo. Criou a oferta 2026/2, com 57 turmas e 112 horários de aula.",
    );
    expect(
      textoDoResultado({
        cursoId: "c",
        cursoNome: "Sistemas de Informação",
        cursoCriado: false,
        matriz: null,
        equivalencias: null,
        periodo: { id: "p", nome: "2026/2", criado: false, turmas: 3, horarios: 6, turmasAtualizadas: 0 },
      }).texto,
    ).toBe("Adicionou 3 turmas e 6 horários de aula à oferta 2026/2.");
    const periodo = { id: "p", nome: "2026/2", criado: false, turmas: 0, horarios: 0, turmasAtualizadas: 12 };
    const base = { cursoId: "c", cursoNome: "Sistemas de Informação", cursoCriado: false, matriz: null, equivalencias: null };
    expect(textoDoResultado({ ...base, periodo }).texto).toBe("Atualizou 12 turmas da oferta 2026/2.");
    expect(textoDoResultado({ ...base, periodo: null, equivalencias: { novas: 43, informativas: 146 } }).texto).toBe(
      "Registrou 43 equivalências novas e 146 linhas informativas do currículo.",
    );
    expect(textoDoResultado({ ...base, periodo: null, equivalencias: { novas: 0, informativas: 0 } }).texto).toBe(
      "Atualizou as equivalências do currículo.",
    );
    expect(textoDoResultado({ ...base, periodo: { ...periodo, turmas: 1, horarios: 2, turmasAtualizadas: 1 } }).texto).toBe(
      "Adicionou 1 turma e 2 horários de aula à oferta 2026/2. Atualizou 1 turma que já existia.",
    );
  });
});
