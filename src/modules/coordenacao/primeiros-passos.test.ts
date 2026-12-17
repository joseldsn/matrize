import { describe, expect, it } from "vitest";

import { fechoDoCaminho } from "@/modules/primeiros-passos/caminho";

import { MOTIVO_SENHA, passosCoordenacao, type FatosPassosCoordenacao } from "./primeiros-passos";

type Matriz = FatosPassosCoordenacao["matrizes"][number];
type Periodo = FatosPassosCoordenacao["periodos"][number];

const matriz = (p: Partial<Matriz> & Pick<Matriz, "id">): Matriz => ({
  nome: "SI 2026",
  cursoId: "si",
  status: "RASCUNHO",
  disciplinasAtivas: 0,
  preRequisitos: 0,
  ...p,
});
const periodo = (p: Partial<Periodo> & Pick<Periodo, "id">): Periodo => ({
  nome: "2026/1",
  cursoId: "si",
  status: "RASCUNHO",
  ofertasAtivas: 0,
  ...p,
});

const novo: FatosPassosCoordenacao = {
  senhaProvisoria: true,
  caminhoAberto: true,
  cursos: [{ id: "si", nome: "Sistemas de Informação" }],
  matrizes: [],
  periodos: [],
};
const comSenha: FatosPassosCoordenacao = { ...novo, senhaProvisoria: false };

const resumo = (f: FatosPassosCoordenacao) => passosCoordenacao(f).map((p) => `${p.chave}:${p.estado}`);

describe("primeiros passos da coordenação", () => {
  it("conta nova: a senha vem antes de tudo e não há como pular", () => {
    const passos = passosCoordenacao(novo);
    expect(passos.map((p) => p.chave)).toEqual(["senha", "matriz", "disciplinas", "publicar-matriz", "periodo", "publicar-periodo"]);
    expect(passos[0]).toMatchObject({ estado: "atual", obrigatorio: true });
    expect(passos.slice(1).every((p) => p.estado === "bloqueado" && p.motivo === MOTIVO_SENHA)).toBe(true);
    expect(fechoDoCaminho(passos)).toBe("obrigatorio");
  });

  it("senha definida: criar a matriz no curso", () => {
    const passos = passosCoordenacao(comSenha);
    expect(resumo(comSenha)).toEqual([
      "senha:feito",
      "matriz:atual",
      "disciplinas:bloqueado",
      "publicar-matriz:bloqueado",
      "periodo:bloqueado",
      "publicar-periodo:bloqueado",
    ]);
    expect(passos[1]!.acoes).toEqual([
      { rotulo: "Começar do zero", href: "/coordenacao/matriz/nova?curso=si" },
      { rotulo: "Importar de PDF", href: "/coordenacao/matriz/importar" },
    ]);
    expect(passos[2]!.motivo).toBe("Disponível depois de criar a matriz.");
    expect(passos[4]!.motivo).toBe("Disponível depois de publicar a matriz, porque só disciplinas publicadas podem ser ofertadas.");
    expect(fechoDoCaminho(passos)).toBe("pular");
  });

  it("rascunho vazio: abrir a matriz ou completar pelo PDF, com as contagens", () => {
    const f = { ...comSenha, matrizes: [matriz({ id: "m1" })] };
    const passos = passosCoordenacao(f);
    expect(resumo(f).slice(1, 4)).toEqual(["matriz:feito", "disciplinas:atual", "publicar-matriz:bloqueado"]);
    expect(passos[2]!.detalhe).toBe("SI 2026: 0 disciplinas, 0 pré-requisitos.");
    expect(passos[2]!.acoes.map((a) => a.href)).toEqual(["/coordenacao/matriz/m1", "/coordenacao/matriz/importar?matriz=m1"]);
    expect(passos[3]!.motivo).toBe("Disponível quando a matriz tiver ao menos uma disciplina.");
  });

  it("rascunho com disciplinas: publicar abre o diálogo da matriz", () => {
    const f = { ...comSenha, matrizes: [matriz({ id: "m1", disciplinasAtivas: 32, preRequisitos: 1 })] };
    const passos = passosCoordenacao(f);
    expect(passos[2]!.detalhe).toBe("SI 2026: 32 disciplinas, 1 pré-requisito.");
    expect(passos[3]).toMatchObject({ estado: "atual", acoes: [{ rotulo: "Publicar matriz", href: "/coordenacao/matriz/m1?acao=publicar" }] });
    expect(passos[3]!.consequencia).toContain("nova versão");
  });

  it("matriz publicada: a oferta se cria no curso dela, e publicar espera a primeira turma", () => {
    const f = { ...comSenha, matrizes: [matriz({ id: "m1", status: "PUBLICADA" as const, disciplinasAtivas: 32 })] };
    const passos = passosCoordenacao(f);
    expect(resumo(f).slice(3)).toEqual(["publicar-matriz:feito", "periodo:atual", "publicar-periodo:bloqueado"]);
    expect(passos[4]!.acoes[0]).toEqual({ rotulo: "Criar oferta", href: "/coordenacao/horarios/novo?curso=si" });
    expect(passos[5]!.motivo).toBe("Disponível quando a oferta tiver ao menos uma turma.");
  });

  it("oferta em rascunho: abrir a oferta e, com turmas, publicá-la", () => {
    const publicada = matriz({ id: "m1", status: "PUBLICADA", disciplinasAtivas: 32 });
    const semOfertas = passosCoordenacao({ ...comSenha, matrizes: [publicada], periodos: [periodo({ id: "p1" })] });
    expect(semOfertas[4]!.acoes).toEqual([{ rotulo: "Abrir a oferta", href: "/coordenacao/horarios/p1" }]);
    const comOfertas = passosCoordenacao({ ...comSenha, matrizes: [publicada], periodos: [periodo({ id: "p1", ofertasAtivas: 12 })] });
    expect(comOfertas.map((p) => p.estado).slice(4)).toEqual(["feito", "atual"]);
    expect(comOfertas[5]!.acoes).toEqual([{ rotulo: "Publicar oferta", href: "/coordenacao/horarios/p1?acao=publicar" }]);
  });

  it("tudo publicado: concluir, e o que falta em outro curso aparece no detalhe", () => {
    const f: FatosPassosCoordenacao = {
      ...comSenha,
      cursos: [
        { id: "bcc", nome: "Ciência da Computação" },
        { id: "si", nome: "Sistemas de Informação" },
      ],
      matrizes: [matriz({ id: "m1", status: "PUBLICADA", disciplinasAtivas: 32 })],
      periodos: [periodo({ id: "p1", status: "PUBLICADO", ofertasAtivas: 12 })],
    };
    const passos = passosCoordenacao(f);
    expect(passos.every((p) => p.estado === "feito")).toBe(true);
    expect(passos[1]!.detalhe).toBe("SI 2026. Falta em Ciência da Computação.");
    expect(fechoDoCaminho(passos)).toBe("concluir");
  });

  it("caminho fechado sem senha provisória: o passo da senha não aparece", () => {
    expect(passosCoordenacao({ ...comSenha, caminhoAberto: false }).map((p) => p.chave)).not.toContain("senha");
  });

  it("só matriz arquivada: publicar pede uma nova versão em rascunho", () => {
    const passos = passosCoordenacao({ ...comSenha, matrizes: [matriz({ id: "m1", status: "ARQUIVADA", disciplinasAtivas: 30 })] });
    expect(passos[3]!.motivo).toBe("Disponível quando houver uma matriz em rascunho com disciplinas.");
  });
});
