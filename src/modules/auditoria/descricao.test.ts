import { describe, expect, it } from "vitest";

import { normalizarBusca } from "@/lib/busca";
import { listaPorExtenso } from "@/lib/contagem";

import { fraseDaAcao, opcoesDeTipo } from "./catalogo";
import {
  agruparPorDia,
  descreverRegistro,
  linkDoObjeto,
  mudancasDoRegistro,
  type RegistroAuditoria,
} from "./descricao";

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";

function registro(p: Partial<RegistroAuditoria>): RegistroAuditoria {
  return {
    id: "r1",
    usuarioId: "u1",
    acao: "curso.atualizar",
    entidade: "Curso",
    entidadeId: ID,
    cursoId: null,
    valorAnterior: null,
    valorNovo: null,
    criadoEm: new Date("2026-10-08T22:33:00Z"),
    usuario: { nome: "Administração MATRIZE", email: "admin@ufu.br" },
    ...p,
  };
}

describe("frases da linha do tempo", () => {
  it("vínculo de coordenação com pessoa e curso", () => {
    const item = descreverRegistro(
      registro({ acao: "coordenacao.desativar", entidade: "CoordenacaoCurso", valorAnterior: { ativa: true }, valorNovo: { ativa: false } }),
      { objeto: { nome: "fulano@ufu.br", dentro: "Sistemas de Informação" } },
    );
    expect(item.quem).toBe("Administração MATRIZE");
    expect(item.frase).toBe("desativou o vínculo de fulano@ufu.br com Sistemas de Informação");
    expect(item.hora).toBe("19:33");
    expect(item.dia).toBe("2026-10-08");
    expect(item.mudancas).toEqual([{ campo: "Status", antes: "Ativa", depois: "Inativa" }]);
  });

  it('"Você" quando quem fez é quem vê', () => {
    const item = descreverRegistro(registro({ acao: "universidade.desativar", entidade: "Universidade" }), {
      voce: "u1",
      objeto: { nome: "UFU" },
    });
    expect(`${item.quem} ${item.frase}`).toBe("Você desativou a universidade UFU");
  });

  it("objeto que já não existe usa o nome guardado no registro", () => {
    const item = descreverRegistro(registro({ acao: "curso.excluir", valorAnterior: { nome: "Engenharia de Computação", codigo: "BEC" } }));
    expect(item.frase).toBe("excluiu o curso Engenharia de Computação");
  });

  it("sem nome nenhum, a frase usa o artigo indefinido", () => {
    expect(fraseDaAcao("matriz.publicar", { antes: null, depois: null })).toBe("publicou uma matriz");
    expect(fraseDaAcao("matriz.atualizar", { antes: null, depois: null })).toBe("editou os dados de uma matriz");
    expect(fraseDaAcao("oferta.criar", { nome: "GBC013 turma A", antes: null, depois: null })).toBe("adicionou GBC013 turma A");
    expect(fraseDaAcao("oferta.criar", { antes: null, depois: null })).toBe("adicionou uma turma");
    expect(fraseDaAcao("matriz.atualizar", { nome: "SI 2024", antes: null, depois: null })).toBe("editou os dados da matriz SI 2024");
  });

  it("disciplina na matriz, nova versão e equivalência", () => {
    expect(fraseDaAcao("disciplina.atualizar", { nome: "GBC013", dentro: "SI 2026", antes: null, depois: null })).toBe(
      "alterou GBC013 na matriz SI 2026",
    );
    expect(fraseDaAcao("matriz.duplicar", { nome: "SI 2026", antes: { origemNome: "SI 2024 (demo)" }, depois: null })).toBe(
      "criou a nova versão SI 2026 a partir de SI 2024 (demo)",
    );
    const eq = descreverRegistro(
      registro({ acao: "equivalencia.criar", entidade: "Equivalencia", valorNovo: { escopo: "EXTERNA", origem: ["GBC013"], equivalente: ["MAT101", "MAT102"] } }),
    );
    expect(eq.frase).toBe("cadastrou a análise externa de GBC013 com MAT101 e MAT102");
  });

  it("pré-requisito pelos códigos e conferência da matriz", () => {
    const tipo = descreverRegistro(
      registro({
        acao: "pre_requisito.atualizar",
        entidade: "PreRequisitoDisciplina",
        valorAnterior: { origem: "GBC005", destino: "GBC013", tipo: "OBRIGATORIO" },
        valorNovo: { origem: "GBC005", destino: "GBC013", tipo: "RECOMENDADO" },
      }),
    );
    expect(tipo.frase).toBe("mudou GBC005 para pré-requisito recomendado de GBC013");
    expect(fraseDaAcao("pre_requisito.atualizar", { antes: null, depois: null })).toBe("mudou o tipo de um pré-requisito");
    expect(fraseDaAcao("matriz.conferir", { nome: "SI 2016", antes: null, depois: null })).toBe("marcou a matriz SI 2016 como conferida");
  });

  it("ações do aluno que a auditoria geral mostra: históricos da UFU e primeiros passos", () => {
    expect(fraseDaAcao("historico.importar_historicos", { antes: null, depois: { gravadas: 3 } })).toBe(
      "importou os históricos da UFU (3 disciplinas gravadas)",
    );
    expect(fraseDaAcao("historico.importar_historicos", { antes: null, depois: { gravadas: 1 } })).toBe(
      "importou os históricos da UFU (1 disciplina gravada)",
    );
    expect(fraseDaAcao("historico.importar_historicos", { antes: null, depois: null })).toBe("importou os históricos da UFU");
    expect(fraseDaAcao("primeiros_passos.concluir", { antes: null, depois: null })).toBe("concluiu os primeiros passos");
  });

  it("fila de espera: entrada, saída e saída ao excluir a conta, com a turma guardada quando ela some", () => {
    const aluno = { usuario: { nome: "Aluno A", email: "aluno.a@ufu.br" }, entidade: "FilaEspera" };
    const turma = { ofertaId: ID, codigo: "FCC102", turma: "A" };
    const entrou = descreverRegistro(registro({ ...aluno, acao: "fila.entrar", valorNovo: turma }), {
      objeto: { nome: "FCC102 turma A", periodoId: "periodo-1" },
    });
    expect(`${entrou.quem} ${entrou.frase}`).toBe("Aluno A entrou na fila de FCC102 turma A");
    expect(entrou.mudancas).toEqual([]);
    const saida = { ...turma, entrouEm: "2026-12-04T18:54:00.000Z" };
    const saiu = descreverRegistro(registro({ ...aluno, acao: "fila.sair", valorAnterior: saida }));
    expect(saiu.frase).toBe("saiu da fila de FCC102 turma A");
    const conta = descreverRegistro(registro({ ...aluno, acao: "fila.sair_conta_desativada", valorAnterior: turma }));
    expect(conta.frase).toBe("saiu da fila de FCC102 turma A ao excluir a conta");
    expect(fraseDaAcao("fila.entrar", { antes: null, depois: null })).toBe("entrou na fila de uma turma");
    const semTurma = descreverRegistro(registro({ ...aluno, acao: "fila.sair", valorAnterior: { codigo: "FCC102" } }));
    expect(semTurma.frase).toBe("saiu da fila de uma turma");
  });

  it("código desconhecido nunca aparece na tela", () => {
    expect(descreverRegistro(registro({ acao: "algo.novo" })).frase).toBe("fez uma alteração");
  });
});

describe("O que mudou", () => {
  it("só campos que mudaram e que os dois lados registraram, sem id nem data de controle", () => {
    const antes = { id: ID, nome: "Universidade A", sigla: "UA", cidade: null, ativa: true, atualizadoEm: "2026-01-01T00:00:00Z" };
    const depois = { id: ID, nome: "Universidade B", sigla: "UA", cidade: "Uberlândia", ativa: true, atualizadoEm: "2026-10-08T00:00:00Z" };
    expect(mudancasDoRegistro(antes, depois)).toEqual([
      { campo: "Nome", antes: "Universidade A", depois: "Universidade B" },
      { campo: "Cidade", antes: "Vazio", depois: "Uberlândia" },
    ]);
  });

  it("valores por extenso: enum, carga, período, texto longo e identificador fora", () => {
    const longo = "x".repeat(120);
    const m = mudancasDoRegistro(
      { status: "RASCUNHO", cargaHoraria: 60, periodoRecomendado: 3, ementa: "curta", disciplinaId: ID, horarios: 1 },
      { status: "PUBLICADA", cargaHoraria: 75, periodoRecomendado: 4, ementa: longo, disciplinaId: "b".repeat(8) + ID.slice(8), horarios: 2 },
    );
    expect(m.map((x) => x.campo)).toEqual(["Status", "Carga horária", "Período", "Ementa", "Horários"]);
    expect(m[0]).toEqual({ campo: "Status", antes: "Rascunho", depois: "Publicada" });
    expect(m[1]!.depois).toBe("75 h");
    expect(m[2]!.depois).toBe("4º");
    expect(m[3]!.depois.endsWith("…")).toBe(true);
    expect(m[3]!.depois.length).toBeLessThanOrEqual(80);
    expect(m[4]).toEqual({ campo: "Horários", antes: "1 horário", depois: "2 horários" });
  });

  it("cor pelo nome, com a automática, e conferência por extenso", () => {
    expect(mudancasDoRegistro({ cor: null, statusValidacao: "PENDENTE_CONFERENCIA" }, { cor: "TEAL", statusValidacao: "OFICIAL_CONFERIDO" })).toEqual([
      { campo: "Cor", antes: "Automática", depois: "Petróleo" },
      { campo: "Conferência", antes: "Pendente de conferência", depois: "Conferida" },
    ]);
  });

  it("semestre de ingresso do perfil, com o ordinal", () => {
    expect(mudancasDoRegistro({ anoIngresso: 2024, semestreIngresso: 1 }, { anoIngresso: 2024, semestreIngresso: 2 })).toEqual([
      { campo: "Semestre de ingresso", antes: "1º", depois: "2º" },
    ]);
    expect(mudancasDoRegistro({ semestreIngresso: null }, { semestreIngresso: 1 })).toEqual([
      { campo: "Semestre de ingresso", antes: "Vazio", depois: "1º" },
    ]);
  });

  it("criação e exclusão não têm antes e depois", () => {
    expect(mudancasDoRegistro(null, { nome: "X" })).toEqual([]);
    expect(mudancasDoRegistro({ nome: "X" }, null)).toEqual([]);
  });
});

describe("agrupamento, busca e filtro de tipo", () => {
  it("agrupa por dia local, na ordem recebida", () => {
    const hoje = descreverRegistro(registro({ id: "a", criadoEm: new Date("2026-10-08T15:00:00Z") }));
    const tarde = descreverRegistro(registro({ id: "b", criadoEm: new Date("2026-10-08T12:00:00Z") }));
    const ontem = descreverRegistro(registro({ id: "c", criadoEm: new Date("2026-10-08T02:00:00Z") }));
    const grupos = agruparPorDia([hoje, tarde, ontem], "2026-10-08");
    expect(grupos.map((g) => [g.rotulo, g.itens.length])).toEqual([
      ["Hoje", 2],
      ["Ontem", 1],
    ]);
  });

  it("busca sem acento e sem caixa", () => {
    expect(normalizarBusca("  Coordenação ÚNICA ")).toBe("coordenacao unica");
  });

  it("lista por extenso", () => {
    expect(listaPorExtenso(["A"])).toBe("A");
    expect(listaPorExtenso(["A", "B", "C"])).toBe("A, B e C");
  });

  it("tipos agrupados por objeto, só os presentes e sem código desconhecido", () => {
    const g = opcoesDeTipo(["periodo.publicar", "matriz.publicar", "matriz.criar", "x.y", "matriz.criar"]);
    expect(g).toEqual([
      { grupo: "Matriz", opcoes: [{ valor: "matriz.criar", rotulo: "Criação" }, { valor: "matriz.publicar", rotulo: "Publicação" }] },
      { grupo: "Oferta", opcoes: [{ valor: "periodo.publicar", rotulo: "Publicação" }] },
    ]);
  });

  it("fila de espera no filtro de tipo, depois do planejamento", () => {
    const g = opcoesDeTipo(["perfil.atualizar", "fila.sair_conta_desativada", "fila.entrar", "planejamento.limpar", "fila.sair"]);
    expect(g.map((x) => x.grupo)).toEqual(["Planejamento", "Fila de espera", "Perfil"]);
    expect(g[1]!.opcoes).toEqual([
      { valor: "fila.entrar", rotulo: "Entrada" },
      { valor: "fila.sair", rotulo: "Saída" },
      { valor: "fila.sair_conta_desativada", rotulo: "Saída ao excluir a conta" },
    ]);
  });

  it("link só para quem abre a tela do objeto", () => {
    expect(linkDoObjeto("ADMIN_GERAL", "Curso", ID, true)?.href).toBe(`/admin/cursos/${ID}`);
    expect(linkDoObjeto("ADMIN_GERAL", "Curso", ID, false)).toBeUndefined();
    expect(linkDoObjeto("ADMIN_GERAL", "PeriodoLetivo", ID, true)).toBeUndefined();
    expect(linkDoObjeto("ALUNO", "PlanejamentoAlunoOferta", ID, true)).toBeUndefined();
    expect(linkDoObjeto("COORDENACAO", "MatrizCurricular", ID, true)?.href).toBe(`/coordenacao/matriz/${ID}`);
    expect(linkDoObjeto("COORDENACAO", "MatrizCurricular", ID, false)).toBeUndefined();
  });

  it("auditoria do curso leva ao período, à oferta, à disciplina, à análise e ao catálogo", () => {
    const P = "periodo-1";
    const M = "matriz-1";
    const I = "instituicao-1";
    expect(linkDoObjeto("COORDENACAO", "PeriodoLetivo", ID, true)).toEqual({ rotulo: "Ver oferta", href: `/coordenacao/horarios/${ID}` });
    expect(linkDoObjeto("COORDENACAO", "OfertaDisciplina", ID, true, { nome: "GBC013 turma A", periodoId: P })).toEqual({
      rotulo: "Ver turma",
      href: `/coordenacao/horarios/${P}?oferta=${ID}`,
    });
    expect(linkDoObjeto("COORDENACAO", "OfertaDisciplina", ID, true)).toBeUndefined();
    expect(linkDoObjeto("COORDENACAO", "Disciplina", ID, true, { nome: "GBC013", matrizId: M })?.href).toBe(`/coordenacao/matriz/${M}?disciplina=${ID}`);
    expect(linkDoObjeto("COORDENACAO", "Equivalencia", ID, true, { nome: "x", externa: true })?.href).toBe(`/coordenacao/equivalencias/externas/${ID}`);
    expect(linkDoObjeto("COORDENACAO", "Equivalencia", ID, true)?.rotulo).toBe("Ver equivalência");
    expect(linkDoObjeto("COORDENACAO", "InstituicaoExterna", ID, true)?.href).toBe(`/coordenacao/equivalencias/instituicoes/${ID}`);
    expect(linkDoObjeto("COORDENACAO", "DisciplinaExterna", ID, true, { nome: "FAMO101", instituicaoId: I })?.href).toBe(
      `/coordenacao/equivalencias/instituicoes/${I}?disciplina=${ID}`,
    );
    expect(linkDoObjeto("COORDENACAO", "PeriodoLetivo", ID, false)).toBeUndefined();
    expect(linkDoObjeto("ADMIN_GERAL", "MatrizCurricular", ID, true)).toBeUndefined();
  });
});
