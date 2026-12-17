import { Role } from "@prisma/client";
import { describe, expect, it } from "vitest";

import { nomesCitados, problemasDoManual, rotaExiste, sumarioDoManual } from "./regras";
import type { Manual, SecaoDoManual } from "./tipos";

const secao = (extra: Partial<SecaoDoManual> = {}): SecaoDoManual => ({
  id: "montar-a-oferta",
  titulo: "Montar a oferta",
  resumo: "Reúne as turmas do semestre.",
  passos: ['Clique em "Nova turma".'],
  ...extra,
});

const manual = (secoes: SecaoDoManual[], segundoGrupo: SecaoDoManual[] = []): Manual => ({
  perfil: Role.COORDENACAO,
  titulo: "Manual",
  introducao: "Para a coordenação.",
  grupos: [{ titulo: "Horários", secoes }, ...(segundoGrupo.length ? [{ titulo: "Matriz", secoes: segundoGrupo }] : [])],
});

describe("sumarioDoManual", () => {
  it("devolve os grupos e as seções na ordem", () => {
    const m = manual([secao(), secao({ id: "publicar", titulo: "Publicar" })], [secao({ id: "editar", titulo: "Editar" })]);
    expect(sumarioDoManual(m)).toEqual([
      {
        titulo: "Horários",
        secoes: [
          { id: "montar-a-oferta", titulo: "Montar a oferta" },
          { id: "publicar", titulo: "Publicar" },
        ],
      },
      { titulo: "Matriz", secoes: [{ id: "editar", titulo: "Editar" }] },
    ]);
  });
});

describe("problemasDoManual", () => {
  const P = "/coordenacao";

  it("é vazio quando está tudo certo", () => {
    expect(problemasDoManual(manual([secao({ tela: { rotulo: "Ofertas", href: "/coordenacao/horarios" } })]), P)).toEqual([]);
  });

  it("acusa id repetido, mesmo entre grupos", () => {
    const m = manual([secao()], [secao({ titulo: "Outra" })]);
    expect(problemasDoManual(m, P)).toEqual([expect.stringContaining("id repetido")]);
  });

  it("acusa id fora de kebab-case", () => {
    for (const id of ["Montar", "montar_a_oferta", "montar a oferta", "-montar", "montar-", "montar--oferta", ""]) {
      expect(problemasDoManual(manual([secao({ id })]), P), id).toEqual([expect.stringContaining("kebab-case")]);
    }
    expect(problemasDoManual(manual([secao({ id: "passo-2" })]), P)).toEqual([]);
  });

  it("acusa seção sem passo", () => {
    expect(problemasDoManual(manual([secao({ passos: [] })]), P)).toEqual([expect.stringContaining("sem passo")]);
  });

  it("acusa travessão em qualquer texto", () => {
    const t = "—";
    expect(problemasDoManual(manual([secao({ resumo: `Serve ${t} para tudo.` })]), P)).toHaveLength(1);
    expect(problemasDoManual(manual([secao({ passos: [`Clique ${t} agora.`] })]), P)).toHaveLength(1);
    expect(problemasDoManual(manual([secao({ avisos: [`Cuidado ${t} isso.`] })]), P)).toHaveLength(1);
    expect(problemasDoManual(manual([secao({ titulo: `A ${t} B` })]), P)).toHaveLength(1);
    expect(problemasDoManual({ ...manual([secao()]), introducao: `A ${t} B` }, P)).toHaveLength(1);
  });

  it("aceita meia-risca só em intervalo numérico", () => {
    const m = "–";
    expect(problemasDoManual(manual([secao({ resumo: `Aulas das 20:50${m}22:30.` })]), P)).toEqual([]);
    expect(problemasDoManual(manual([secao({ resumo: `Aulas ${m} noite.` })]), P)).toHaveLength(1);
    expect(problemasDoManual(manual([secao({ resumo: `Turma A${m}B.` })]), P)).toHaveLength(1);
  });

  it("acusa href fora do prefixo do perfil", () => {
    const fora = secao({ tela: { rotulo: "Matriz", href: "/aluno/matriz" } });
    expect(problemasDoManual(manual([fora]), P)).toEqual([expect.stringContaining("prefixo")]);
    const parecido = secao({ tela: { rotulo: "X", href: "/coordenacaox" } });
    expect(problemasDoManual(manual([parecido]), P)).toHaveLength(1);
    const raiz = secao({ tela: { rotulo: "Início", href: "/coordenacao" } });
    expect(problemasDoManual(manual([raiz]), P)).toEqual([]);
  });

  it("acusa href com segmento dinâmico", () => {
    for (const href of ["/coordenacao/horarios/[id]", "/coordenacao/[x]/ofertas", "/coordenacao/a]"]) {
      const m = manual([secao({ tela: { rotulo: "X", href } })]);
      expect(problemasDoManual(m, P), href).toEqual([expect.stringContaining("segmento dinâmico")]);
    }
  });

  it("acusa título de grupo repetido e grupo sem seção", () => {
    const repetido: Manual = {
      ...manual([secao()]),
      grupos: [
        { titulo: "A", secoes: [secao()] },
        { titulo: "A", secoes: [secao({ id: "b", titulo: "B" })] },
      ],
    };
    expect(problemasDoManual(repetido, P)).toEqual([expect.stringContaining("grupo repetido")]);
    const vazio: Manual = { ...manual([secao()]), grupos: [{ titulo: "Vazio", secoes: [] }] };
    expect(problemasDoManual(vazio, P)).toEqual([expect.stringContaining("sem seção")]);
  });

  it("acusa título de seção repetido", () => {
    const m = manual([secao(), secao({ id: "outra" })]);
    expect(problemasDoManual(m, P)).toEqual([expect.stringContaining("título repetido")]);
  });
});

describe("rotaExiste", () => {
  const rotas = ["/coordenacao", "/coordenacao/horarios", "/coordenacao/horarios/[id]/ofertas", "/aluno/matriz"];

  it("casa a rota exata", () => {
    expect(rotaExiste("/coordenacao/horarios", rotas)).toBe(true);
    expect(rotaExiste("/coordenacao", rotas)).toBe(true);
  });

  it("segmento dinâmico casa qualquer segmento", () => {
    expect(rotaExiste("/coordenacao/horarios/abc/ofertas", rotas)).toBe(true);
    expect(rotaExiste("/coordenacao/horarios/abc", rotas)).toBe(false);
  });

  it("ignora query e âncora", () => {
    expect(rotaExiste("/coordenacao/horarios?aba=1", rotas)).toBe(true);
    expect(rotaExiste("/coordenacao/horarios#publicar", rotas)).toBe(true);
    expect(rotaExiste("/coordenacao/horarios/?a=1#b", rotas)).toBe(true);
  });

  it("grupo de rota não conta como segmento", () => {
    expect(rotaExiste("/aluno/matriz", ["/(app)/aluno/(painel)/matriz"])).toBe(true);
  });

  it("rota que não existe", () => {
    expect(rotaExiste("/coordenacao/nada", rotas)).toBe(false);
    expect(rotaExiste("/coordenacao/horarios/a/b/c", rotas)).toBe(false);
  });
});

describe("nomesCitados", () => {
  it("devolve os trechos entre aspas retas do resumo, dos passos e dos avisos, com o id da seção", () => {
    const m = manual([
      secao({
        resumo: 'Use "Nova turma" aqui.',
        passos: ['Clique em "Salvar".', "Sem nome citado.", 'Abra "Mais" e "Conta".'],
        avisos: ['O botão "Publicar" fecha.'],
      }),
      secao({ id: "outra", titulo: "Outra", resumo: "Nada.", passos: ['Digite "A".'] }),
    ]);
    expect(nomesCitados(m)).toEqual([
      { secao: "montar-a-oferta", nome: "Nova turma" },
      { secao: "montar-a-oferta", nome: "Salvar" },
      { secao: "montar-a-oferta", nome: "Mais" },
      { secao: "montar-a-oferta", nome: "Conta" },
      { secao: "montar-a-oferta", nome: "Publicar" },
      { secao: "outra", nome: "A" },
    ]);
  });

  it("passo sem aspas não gera nome", () => {
    expect(nomesCitados(manual([secao({ passos: ["Sem aspas."] })]))).toEqual([]);
  });
});

describe("aspas curvas", () => {
  it("viram problema, no resumo, nos passos e nos avisos", () => {
    for (const q of [String.fromCharCode(0x201c), String.fromCharCode(0x201d)]) {
      for (const s of [
        secao({ resumo: `Use ${q}X${q}.` }),
        secao({ passos: [`Clique em ${q}X${q}.`] }),
        secao({ avisos: [`${q}X${q}`] }),
      ]) {
        expect(problemasDoManual(manual([s]), "/coordenacao")).toEqual([expect.stringContaining("use aspas retas nos nomes da tela")]);
      }
    }
  });
});
