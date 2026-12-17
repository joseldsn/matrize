import { describe, expect, it } from "vitest";

import { MOTIVOS_RECUSA_FILA } from "./regras";
import {
  AVISO_FILA_TURMA_DESATIVADA,
  avisoDaListaDaCoordenacao,
  avisoDePrivacidade,
  CONSEQUENCIA_SAIR,
  entrouNaFila,
  FILA_DA_OFERTA_VAZIA,
  filtrarFila,
  ninguemNaBusca,
  posicaoParaOAluno,
  quandoEntrou,
  quantidadeNaFila,
  textoDaRecusa,
} from "./visao";

const semTravessao = (t: string) => !t.includes("—") && !t.includes("–");

describe("textos da fila de espera", () => {
  it("posição para o aluno, sem supor o gênero de quem lê", () => {
    expect(posicaoParaOAluno({ posicao: 3, total: 7 })).toBe("Você está na posição 3 de 7.");
    expect(posicaoParaOAluno({ posicao: 1, total: 2 })).toBe("Você está na posição 1 de 2.");
    expect(posicaoParaOAluno({ posicao: 1, total: 1 })).toBe("Só você está na fila.");
    expect(posicaoParaOAluno({ posicao: 1200, total: 1500 })).toBe("Você está na posição 1.200 de 1.500.");
  });

  it("quantidade para a coordenação e o admin", () => {
    expect(quantidadeNaFila(0)).toBe("Ninguém na fila");
    expect(quantidadeNaFila(1)).toBe("1 na fila");
    expect(quantidadeNaFila(3)).toBe("3 na fila");
    expect(quantidadeNaFila(1000)).toBe("1.000 na fila");
  });

  it("aviso de privacidade antes de entrar", () => {
    expect(avisoDePrivacidade("Ciência da Computação")).toBe("A coordenação de Ciência da Computação verá o seu nome e o seu email.");
    expect(avisoDePrivacidade()).toBe("A coordenação do curso da turma verá o seu nome e o seu email.");
  });

  it("cada motivo de recusa tem uma frase curta, sem travessão", () => {
    for (const motivo of MOTIVOS_RECUSA_FILA) {
      const texto = textoDaRecusa(motivo);
      expect(texto, motivo).toMatch(/^[A-ZÀ-Ú].*\.$/);
      expect(texto.split(". ").length, motivo).toBe(1);
      expect(semTravessao(texto), motivo).toBe(true);
    }
    expect(new Set(MOTIVOS_RECUSA_FILA.map((m) => textoDaRecusa(m))).size).toBe(MOTIVOS_RECUSA_FILA.length);
  });

  it("os motivos que o aluno mais vê", () => {
    expect(textoDaRecusa("TURMA_COM_VAGAS")).toBe("Esta turma ainda tem vagas.");
    expect(textoDaRecusa("OUTRA_UNIVERSIDADE")).toBe("Esta turma é de outra universidade.");
    expect(textoDaRecusa("VAGAS_SEM_DATA")).toBe("As vagas desta oferta ainda não foram divulgadas.");
    expect(textoDaRecusa("JA_NA_FILA")).toBe("Você já está na fila desta turma.");
    expect(textoDaRecusa("SO_ALUNOS_DO_CURSO")).toBe("Esta turma aceita só alunos do curso dela.");
    expect(textoDaRecusa("SO_ALUNOS_DO_CURSO", "Sistemas de Informação")).toBe("Esta turma aceita só alunos de Sistemas de Informação.");
    expect(textoDaRecusa("TURMA_COM_VAGAS", "Sistemas de Informação")).toBe("Esta turma ainda tem vagas.");
    expect(textoDaRecusa("SEM_CURSO_NO_PERFIL", "Sistemas de Informação")).toBe("Informe o seu curso no perfil para entrar nesta fila.");
  });

  it("aba da coordenação: linha de cada aluno, aviso, lista vazia e turma desativada", () => {
    expect(entrouNaFila(new Date("2026-12-04T18:54:00Z"))).toBe("Entrou em 04/12/2026 às 15:54");
    expect(avisoDaListaDaCoordenacao("Ciência da Computação")).toBe(
      "Ao entrar, o aluno lê: “A coordenação de Ciência da Computação verá o seu nome e o seu email.”",
    );
    expect(FILA_DA_OFERTA_VAZIA).toBe("Ninguém na fila de espera desta oferta.");
    expect(AVISO_FILA_TURMA_DESATIVADA).toBe("Turma desativada: a fila fica como está, e ninguém novo entra.");
    for (const t of [avisoDaListaDaCoordenacao("X"), FILA_DA_OFERTA_VAZIA, AVISO_FILA_TURMA_DESATIVADA]) {
      expect(semTravessao(t), t).toBe(true);
    }
  });

  it("busca na fila da gaveta: nome ou email, sem acento nem maiúscula, com a posição da fila inteira", () => {
    const fila = [
      { posicao: 1, nome: "Ana Teste", email: "ana.teste@ufu.br" },
      { posicao: 2, nome: "Henrique Teste", email: "henrique.teste@ufu.br" },
      { posicao: 3, nome: "João Simulação", email: "js@ufu.br" },
    ];
    expect(filtrarFila(fila, "")).toEqual(fila);
    expect(filtrarFila(fila, "   ")).toEqual(fila);
    expect(filtrarFila(fila, "HENRIQUE").map((e) => e.posicao)).toEqual([2]);
    expect(filtrarFila(fila, "joao simulacao").map((e) => e.posicao)).toEqual([3]);
    expect(filtrarFila(fila, "ana.teste@").map((e) => e.posicao)).toEqual([1]);
    expect(filtrarFila(fila, "teste@ufu").map((e) => e.posicao)).toEqual([1, 2]);
    expect(filtrarFila(fila, "zzz")).toEqual([]);
    expect(ninguemNaBusca(" zzz ")).toBe('Ninguém na fila com "zzz".');
    expect(semTravessao(ninguemNaBusca("x"))).toBe(true);
  });

  it("data e hora da entrada na hora de Brasília, para a lista da coordenação", () => {
    expect(quandoEntrou(new Date("2026-12-04T18:54:00Z"))).toBe("04/12/2026 às 15:54");
    expect(quandoEntrou(new Date("2026-12-05T02:10:00Z"))).toBe("04/12/2026 às 23:10");
  });

  it("sair avisa que o lugar se perde", () => {
    expect(CONSEQUENCIA_SAIR).toBe("Você perde o seu lugar. Se entrar de novo, vai para o fim da fila.");
    expect(semTravessao(CONSEQUENCIA_SAIR)).toBe(true);
  });
});
