import { describe, expect, it } from "vitest";

import {
  contarComMudanca,
  contarFiltrosOfertas,
  contarSelecionadas,
  disciplinasDeFora,
  divergenciaDaDisciplina,
  entraNaImportacao,
  existenteDaTurma,
  existentesDe,
  filtrarRevisao,
  itensParaAplicar,
  marcacaoDaDisciplina,
  marcarDisciplina,
  modoDaImportacaoOfertas,
  montarRevisao,
  mudancasDaTurma,
  normalizarTurma,
  opcoesCorrespondencia,
  resumoDaSelecao,
  rotuloAplicarOfertas,
  rotuloRegistrarRelatorio,
  situacaoDaDisciplinaPdf,
  situacaoDaTurma,
  textoDoResultadoOfertas,
  trocarVinculo,
  turmasForaDoRelatorio,
} from "./revisao";
import { envioDeOfertasSchema } from "./schemas";
import type { DisciplinaRef, ItemOfertaPrevia, OfertaExistente, StatusMatch } from "./service";

const ref = (id: string, codigo: string, nome: string, gradeNome = "BCC 2023"): DisciplinaRef => ({
  id,
  codigo,
  nome,
  gradeNome,
  gradeAnoInicio: 2023,
});

const intro = ref("d-intro", "FACOM31102", "Introdução à Ciência da Computação");
const ed = ref("d-ed", "FACOM31201", "Estrutura de Dados");
const prog = ref("d-prog", "FACOM31103", "Programação Procedimental");

function item(codigoPdf: string, status: StatusMatch, extra: Partial<ItemOfertaPrevia> = {}): ItemOfertaPrevia {
  return {
    codigoPdf,
    nomePdf: `Nome ${codigoPdf}`,
    turma: "A",
    professor: null,
    sala: null,
    vagas: 40,
    vagasOcupadas: 35,
    escopo: null,
    chTotal: 60,
    estruturaCurricular: null,
    horarios: [{ diaSemana: "SEGUNDA", horaInicio: "08:00", horaFim: "10:00", sala: null }],
    semHorario: false,
    horariosMesclados: false,
    status,
    disciplina: null,
    sugestoes: [],
    multiplasGrades: false,
    jaExiste: false,
    avisos: [],
    ...extra,
  };
}

const itens = [
  item("COMPE30003", "NAO_ENCONTRADA", { turma: "COMP", horarios: [], semHorario: true, vagas: 0, vagasOcupadas: 0 }),
  item("FACOM31102", "ENCONTRADA", { disciplina: intro }),
  item("FACOM31102", "ENCONTRADA", { disciplina: intro, turma: "B" }),
  item("FACOM31201", "NOME_DIVERGENTE", { disciplina: ed }),
  item("FACOM99999", "CODIGO_DIVERGENTE", { sugestoes: [prog] }),
  item("GBC001", "POSSIVEL_EQUIVALENCIA", { sugestoes: [intro] }),
  item("FACOM31102", "ENCONTRADA", { disciplina: intro, turma: "C", jaExiste: true }),
];

describe("destino da importação de ofertas", () => {
  it("cria, complementa ou bloqueia pelo período existente", () => {
    expect(modoDaImportacaoOfertas(null)).toBe("criar");
    expect(modoDaImportacaoOfertas({ status: "PUBLICADO" })).toBe("complementar");
    expect(modoDaImportacaoOfertas({ status: "RASCUNHO" })).toBe("complementar");
    expect(modoDaImportacaoOfertas({ status: "ARQUIVADO" })).toBe("arquivado");
  });

  it("o botão diz o modo e a contagem", () => {
    expect(rotuloAplicarOfertas("criar", 56)).toBe("Criar oferta e importar 56");
    expect(rotuloAplicarOfertas("criar", 0)).toBe("Criar oferta e importar");
    expect(rotuloAplicarOfertas("complementar", 12)).toBe("Complementar oferta com 12");
    expect(rotuloAplicarOfertas("complementar", 0)).toBe("Complementar oferta");
    expect(rotuloAplicarOfertas("complementar", 0, 5)).toBe("Atualizar 5 turmas");
    expect(rotuloRegistrarRelatorio("23/10/2026")).toBe("Registrar relatório de 23/10/2026");
    expect(rotuloRegistrarRelatorio(null)).toBe("Registrar relatório");
  });

  it("a barra diz quantas entram e quantas mudam", () => {
    expect(resumoDaSelecao(3, 0, true)).toBe("3 turmas selecionadas");
    expect(resumoDaSelecao(3, 12, true)).toBe("3 turmas selecionadas e 12 turmas a atualizar");
    expect(resumoDaSelecao(0, 1, true)).toBe("1 turma a atualizar");
    expect(resumoDaSelecao(3, 12, false)).toBe("3 selecionadas e 12 a atualizar");
  });
});

describe("revisão das ofertas lidas", () => {
  const ds = montarRevisao(itens);
  const nenhuma = existentesDe([]);

  it("agrupa as turmas por código e marca só as vinculadas por código que ainda não existem", () => {
    expect(ds.map((d) => [d.codigo, d.vinculo, d.turmas.map((t) => `${t.turma}:${t.incluir ? "x" : "-"}`)])).toEqual([
      ["COMPE30003", "", ["COMP:-"]],
      ["FACOM31102", "d-intro", ["A:x", "B:x", "C:-"]],
      ["FACOM31201", "d-ed", ["A:x"]],
      ["FACOM99999", "d-prog", ["A:-"]],
      ["GBC001", "d-intro", ["A:-"]],
    ]);
  });

  it("situação da turma pelo vínculo atual e pelo que o período já tem", () => {
    const existentes = existentesDe([{ disciplinaId: "d-intro", turma: "c" }]);
    const [fora, introD] = ds;
    expect(situacaoDaTurma(fora!, fora!.turmas[0]!, existentes)).toBe("sem-vinculo");
    expect(introD!.turmas.map((t) => situacaoDaTurma(introD!, t, existentes))).toEqual(["nova", "nova", "ja-existe"]);
    expect(entraNaImportacao(introD!, { ...introD!.turmas[0]!, turma: "  " }, existentes)).toBe(false);
    expect(contarSelecionadas(ds, existentes)).toBe(3);
  });

  it("contagens do relatório por turma, e filtro que mantém só as turmas que passam", () => {
    expect(contarFiltrosOfertas(ds)).toEqual({
      todas: 7,
      encontradas: 3,
      divergentes: 2,
      fora: 1,
      equivalencia: 1,
      "sem-horario": 1,
      mudancas: 0,
    });
    expect(filtrarRevisao(ds, "sem-horario").map((d) => d.codigo)).toEqual(["COMPE30003"]);
    expect(filtrarRevisao(ds, "divergentes").map((d) => d.codigo)).toEqual(["FACOM31201", "FACOM99999"]);
  });

  const turmaC = (extra: Partial<OfertaExistente> = {}): OfertaExistente => ({
    disciplinaId: "d-intro",
    codigo: "FACOM31102",
    turma: "C",
    ativa: true,
    professor: null,
    sala: null,
    vagas: 40,
    vagasOcupadas: 30,
    escopoMatricula: null,
    horarios: [{ diaSemana: "SEGUNDA", horaInicio: "08:00", horaFim: "10:00", sala: null }],
    alunosNaSemana: 4,
    ...extra,
  });

  it("vai para o servidor só o que entra; com atualizar, também as que já existem e mudam", () => {
    const existentes = existentesDe([turmaC()]);
    expect(itensParaAplicar(ds, existentes, false).map((i) => `${i.disciplinaId}:${i.turma}`)).toEqual([
      "d-intro:A",
      "d-intro:B",
      "d-ed:A",
    ]);
    expect(itensParaAplicar(ds, existentes, true).map((i) => `${i.disciplinaId}:${i.turma}`)).toEqual([
      "d-intro:A",
      "d-intro:B",
      "d-intro:C",
      "d-ed:A",
    ]);
    const igual = existentesDe([turmaC({ vagasOcupadas: 35 })]);
    expect(itensParaAplicar(ds, igual, true).map((i) => i.turma)).not.toContain("C");
    expect(disciplinasDeFora(ds, existentes)).toBe(3);
    expect(disciplinasDeFora(ds, nenhuma)).toBe(3);
  });

  it("o que muda na turma que já existe, e as do período que o relatório não traz", () => {
    const existentes = existentesDe([turmaC(), turmaC({ turma: "D", alunosNaSemana: 2 }), turmaC({ turma: "E", ativa: false })]);
    const introD = ds[1]!;
    expect(mudancasDaTurma(introD, introD.turmas[2]!, existentes)).toEqual([{ campo: "vagasOcupadas", antes: "30", depois: "35" }]);
    expect(mudancasDaTurma(introD, introD.turmas[0]!, existentes)).toEqual([]);
    expect(existenteDaTurma(introD, introD.turmas[2]!, existentes)?.alunosNaSemana).toBe(4);
    expect(contarComMudanca(ds, existentes)).toBe(1);
    expect(contarFiltrosOfertas(ds, existentes).mudancas).toBe(1);
    expect(filtrarRevisao(ds, "mudancas", existentes).map((d) => [d.codigo, d.turmas.map((t) => t.turma)])).toEqual([
      ["FACOM31102", ["C"]],
    ]);
    expect(turmasForaDoRelatorio(ds, [...existentes.values()])).toEqual([{ codigo: "FACOM31102", turma: "D", alunosNaSemana: 2 }]);
  });

  it("caixa da disciplina: todas, algumas, nenhuma; marca só as novas com nome", () => {
    const existentes = existentesDe([{ disciplinaId: "d-intro", turma: "C" }]);
    const introD = ds[1]!;
    expect(marcacaoDaDisciplina(introD, existentes)).toBe("todas");
    const umaDesmarcada = { ...introD, turmas: introD.turmas.map((t, i) => (i === 0 ? { ...t, incluir: false } : t)) };
    expect(marcacaoDaDisciplina(umaDesmarcada, existentes)).toBe("algumas");
    const nenhumaMarcada = marcarDisciplina(introD, existentes, false);
    expect(marcacaoDaDisciplina(nenhumaMarcada, existentes)).toBe("nenhuma");
    expect(marcarDisciplina(nenhumaMarcada, existentes, true).turmas.map((t) => t.incluir)).toEqual([true, true, false]);
    expect(marcacaoDaDisciplina(ds[0]!, existentes)).toBe("indisponivel");
  });

  it("escolher a correspondência de uma disciplina sem vínculo marca as turmas novas", () => {
    const fora = ds[0]!;
    const vinculada = trocarVinculo(fora, "d-prog", nenhuma);
    expect(vinculada.vinculo).toBe("d-prog");
    expect(vinculada.turmas.map((t) => t.incluir)).toEqual([true]);
    const equivalencia = ds[4]!;
    expect(trocarVinculo(equivalencia, "d-ed", nenhuma).turmas.map((t) => t.incluir)).toEqual([false]);
    expect(entraNaImportacao(trocarVinculo(vinculada, "", nenhuma), vinculada.turmas[0]!, nenhuma)).toBe(false);
  });

  it("os avisos da leitura ficam na turma", () => {
    const [d] = montarRevisao([item("FACOM31102", "ENCONTRADA", { disciplina: intro, avisos: ["Horário inválido no PDF (10:00–09:00)."] })]);
    expect(d!.turmas[0]!.avisos).toEqual(["Horário inválido no PDF (10:00–09:00)."]);
  });

  it("nome da turma em maiúsculas e até 20 caracteres", () => {
    expect(normalizarTurma("t01-noturno-extra-longa")).toBe("T01-NOTURNO-EXTRA-LO");
  });

  it("selo e linha de divergência de cada disciplina", () => {
    expect(ds.map((d) => situacaoDaDisciplinaPdf(d.status))).toEqual([
      "fora-da-matriz",
      "encontrada",
      "divergente",
      "divergente",
      "com-equivalencia",
    ]);
    expect(ds.map(divergenciaDaDisciplina)).toEqual([
      null,
      null,
      "Na matriz o nome é Estrutura de Dados.",
      "Código diferente: na matriz, o mesmo nome é FACOM31103.",
      "Equivale a FACOM31102 por uma equivalência aprovada.",
    ]);
  });

  it("Corresponde a: não importar, a sugestão no topo e as matrizes sem repetir", () => {
    const pool = [intro, ed, prog, ref("d-si", "GSI001", "Lógica", "SI 2024")];
    const r = opcoesCorrespondencia(ds[4]!, pool);
    expect(r.opcoes).toEqual([{ valor: "", rotulo: "Não importar" }]);
    expect(r.grupos).toEqual([
      { rotulo: "Sugestão do sistema", opcoes: [{ valor: "d-intro", rotulo: "FACOM31102 Introdução à Ciência da Computação (BCC 2023)" }] },
      {
        rotulo: "Matriz BCC 2023",
        opcoes: [
          { valor: "d-ed", rotulo: "FACOM31201 Estrutura de Dados" },
          { valor: "d-prog", rotulo: "FACOM31103 Programação Procedimental" },
        ],
      },
      { rotulo: "Matriz SI 2024", opcoes: [{ valor: "d-si", rotulo: "GSI001 Lógica" }] },
    ]);
  });

  it("texto do resultado ao criar e ao complementar", () => {
    expect(textoDoResultadoOfertas({ modo: "criar", nome: "2026/1", criadas: 56, deFora: 4, turmasAtualizadas: 0 })).toEqual({
      titulo: "Oferta 2026/1 criada em rascunho com 56 turmas; 4 disciplinas ficaram de fora.",
    });
    expect(textoDoResultadoOfertas({ modo: "complementar", nome: "2026/1", criadas: 12, deFora: 0, turmasAtualizadas: 30 })).toEqual({
      titulo: "12 turmas adicionadas à oferta 2026/1.",
      texto: "30 turmas que já existiam foram atualizadas.",
    });
    expect(textoDoResultadoOfertas({ modo: "complementar", nome: "2026/1", criadas: 0, deFora: 1, turmasAtualizadas: 0 })).toEqual({
      titulo: "Nenhuma turma nova na oferta 2026/1.",
      texto: "1 disciplina ficou de fora.",
    });
    expect(
      textoDoResultadoOfertas({ modo: "complementar", nome: "2026/1", criadas: 0, deFora: 0, turmasAtualizadas: 0, vagasDe: "23/10/2026" }),
    ).toEqual({
      titulo: "Nenhuma turma nova na oferta 2026/1.",
      texto: "Vagas de 23/10/2026 registradas.",
    });
  });

  it("envio sem turma nenhuma só vale ao atualizar um período que já existe", () => {
    const envio = { cursoId: "6f1d2c3e-1a2b-4c3d-8e9f-0a1b2c3d4e5f", ano: 2026, semestre: 2, nome: "2026/2", itens: [] };
    expect(envioDeOfertasSchema.safeParse({ ...envio, modo: "complementar", atualizarExistentes: true }).success).toBe(true);
    for (const resto of [
      { modo: "complementar", atualizarExistentes: false },
      { modo: "criar", atualizarExistentes: false },
      { modo: "criar", atualizarExistentes: true },
    ]) {
      const r = envioDeOfertasSchema.safeParse({ ...envio, ...resto });
      expect(r.error?.issues[0]?.message).toBe("Nenhuma turma selecionada para importar.");
    }
  });
});
