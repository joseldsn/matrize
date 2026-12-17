import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  carregarQuadro,
  decidirAcao,
  ErroQuadro,
  lerQuadro,
  NOME_DATASET,
  ofertaDesejada,
  PASTA_QUADROS,
  type OfertaExistente,
  type Quadro,
} from "./dados";

const ARQUIVO_BSI = path.join(PASTA_QUADROS, "ofertas-bsi-2026-2.json");
const ARQUIVO_MC = path.join(PASTA_QUADROS, "ofertas-bsi-mc-2026-2.json");
const { quadro: bsi } = carregarQuadro(ARQUIVO_BSI);
const { quadro: mc } = carregarQuadro(ARQUIVO_MC);

const AULAS = [
  ["07:10", "08:00"], ["08:00", "08:50"], ["08:50", "09:40"], ["09:50", "10:40"], ["10:40", "11:30"], ["11:30", "12:20"],
  ["13:10", "14:00"], ["14:00", "14:50"], ["14:50", "15:40"], ["16:00", "16:50"], ["16:50", "17:40"], ["17:40", "18:30"],
  ["19:00", "19:50"], ["19:50", "20:40"], ["20:50", "21:40"], ["21:40", "22:30"],
];
const INICIOS = new Set(AULAS.map(([i]) => i));
const FINS = new Set(AULAS.map(([, f]) => f));

interface Grade {
  curso: string;
  anoInicio: number;
  itens: Array<{ codigoFicha: string; periodo?: number; tipo: string }>;
}
const grade = (nome: string) => JSON.parse(readFileSync(path.join("dados", "ufu", "facom", "grades", `${nome}.json`), "utf8")) as Grade;
const codigos = (g: Grade) => new Set(g.itens.map((i) => i.codigoFicha.split("@")[0]));

function choques(q: Quadro, g: Grade): string[] {
  const periodo = new Map(g.itens.filter((i) => i.tipo === "OBRIGATORIA").map((i) => [i.codigoFicha.split("@")[0], i.periodo]));
  const turmas = q.ofertas.filter((o) => o.turma === "S" && periodo.has(o.codigo));
  const achados: string[] = [];
  turmas.forEach((a, i) => {
    for (const b of turmas.slice(i + 1)) {
      if (periodo.get(a.codigo) !== periodo.get(b.codigo)) continue;
      for (const ha of a.horarios) {
        for (const hb of b.horarios) {
          if (ha.dia === hb.dia && ha.inicio < hb.fim && hb.inicio < ha.fim) achados.push(`${a.codigo} x ${b.codigo} ${ha.dia}`);
        }
      }
    }
  });
  return achados;
}

describe("arquivo do BSI Santa Mônica 2026/2", () => {
  it("passa no esquema estrito com as 57 turmas da planilha do SIE", () => {
    expect(bsi.ofertas).toHaveLength(57);
    expect(bsi.curso).toBe("bsi-udi");
    expect(bsi.periodo).toEqual({ ano: 2026, semestre: 2 });
    expect(bsi.statusValidacao).toBe("PENDENTE_CONFERENCIA");
    expect(bsi.fontes.map((f) => f.sha256.slice(0, 12))).toEqual(["9f82b532592b", "9d0bc449b0a1", "be14309253f1"]);
  });

  it("todo código está numa grade do BSI do dataset", () => {
    const doCurso = new Set([...codigos(grade("bsi-2022-2")), ...codigos(grade("bsi-2016-1"))]);
    expect(bsi.ofertas.filter((o) => !doCurso.has(o.codigo)).map((o) => o.codigo)).toEqual([]);
  });

  it("toda aula começa e termina numa aula da UFU, fora o sábado da FACOM32501", () => {
    const fora = bsi.ofertas.flatMap((o) =>
      o.horarios.filter((h) => !INICIOS.has(h.inicio) || !FINS.has(h.fim)).map((h) => `${o.codigo} ${h.dia} ${h.inicio}-${h.fim}`),
    );
    expect(fora).toEqual(["FACOM32501 SABADO 14:50-16:30"]);
  });

  it("obrigatórias do mesmo período não dividem horário, nas duas grades", () => {
    expect(choques(bsi, grade("bsi-2022-2"))).toEqual([]);
    expect(choques(bsi, grade("bsi-2016-1"))).toEqual([]);
  });

  it("as divergências decididas ficam como a maioria das leituras", () => {
    const de = (codigo: string, turma: string) => bsi.ofertas.find((o) => o.codigo === codigo && o.turma === turma)!.horarios;
    expect(de("FACOM32101", "S")).toEqual([{ dia: "SEXTA", inicio: "20:50", fim: "22:30" }]);
    expect(de("FACOM32105", "S")).toEqual([
      { dia: "QUARTA", inicio: "20:50", fim: "22:30" },
      { dia: "SEXTA", inicio: "19:00", fim: "20:40" },
    ]);
    expect(de("FACOM32705", "S").map((h) => h.dia)).toEqual(["SEGUNDA", "QUINTA"]);
  });
});

describe("arquivo do BSI Monte Carmelo 2026/2", () => {
  it("passa no esquema estrito com 45 turmas S presenciais", () => {
    expect(mc.ofertas).toHaveLength(45);
    expect(mc.curso).toBe("bsi-mc");
    expect(mc.modalidade).toBe("PRESENCIAL");
    expect(new Set(mc.ofertas.map((o) => o.turma))).toEqual(new Set(["S"]));
    expect(mc.fontes[0].sha256.slice(0, 12)).toBe("1101715de2e9");
  });

  it("todo código está numa grade do BSI de Monte Carmelo e toda aula é uma aula da UFU", () => {
    const doCurso = new Set([...codigos(grade("bsi-mc-2022-2")), ...codigos(grade("bsi-mc-2016-1"))]);
    expect(mc.ofertas.filter((o) => !doCurso.has(o.codigo)).map((o) => o.codigo)).toEqual([]);
    expect(mc.ofertas.flatMap((o) => o.horarios).filter((h) => !INICIOS.has(h.inicio) || !FINS.has(h.fim))).toEqual([]);
  });

  it("obrigatórias do mesmo período do PPC 2022 não dividem horário", () => {
    expect(choques(mc, grade("bsi-mc-2022-2"))).toEqual([]);
  });
});

describe("esquema", () => {
  const bruto = () => JSON.parse(readFileSync(ARQUIVO_MC, "utf8"));

  it("rejeita campo a mais", () => {
    const q = bruto();
    q.ofertas[0].extra = true;
    expect(() => lerQuadro(JSON.stringify(q))).toThrow(ErroQuadro);
  });

  it("rejeita turma repetida, fonte desconhecida e horários sobrepostos", () => {
    const repetida = bruto();
    repetida.ofertas.push(repetida.ofertas[0]);
    expect(() => lerQuadro(JSON.stringify(repetida))).toThrow(/Turma repetida/);

    const semFonte = bruto();
    semFonte.ofertas[0].fonte = "outra";
    expect(() => lerQuadro(JSON.stringify(semFonte))).toThrow(/Fonte desconhecida/);

    const sobreposta = bruto();
    sobreposta.ofertas[0].horarios = [
      { dia: "TERCA", inicio: "08:50", fim: "10:40" },
      { dia: "TERCA", inicio: "09:50", fim: "11:30" },
    ];
    expect(() => lerQuadro(JSON.stringify(sobreposta))).toThrow(/sobrepostos/);
  });

  it("rejeita travessão em texto visível e turma em minúsculas", () => {
    const comTravessao = bruto();
    comTravessao.ofertas[0].observacoes = "Turma nova — confirmar";
    expect(() => lerQuadro(JSON.stringify(comTravessao))).toThrow(/travessão/);

    const minuscula = bruto();
    minuscula.ofertas[0].turma = "Alexsandro";
    expect(() => lerQuadro(JSON.stringify(minuscula))).toThrow(ErroQuadro);
  });
});

describe("ofertaDesejada e decidirAcao", () => {
  const oferta = bsi.ofertas.find((o) => o.codigo === "FACOM32102" && o.turma === "SA")!;
  const desejada = ofertaDesejada(oferta, bsi);
  const existente = (mudar: Partial<OfertaExistente> = {}): OfertaExistente => ({
    professor: desejada.professor,
    sala: desejada.sala,
    campus: desejada.campus,
    modalidade: desejada.modalidade,
    observacoes: desejada.observacoes,
    fonteUrl: desejada.fonteUrl,
    fonteDocumento: desejada.fonteDocumento,
    coletadoEm: new Date(desejada.coletadoEm),
    datasetDoLote: NOME_DATASET,
    horarios: [...desejada.horarios].reverse(),
    ...mudar,
  });

  it("grava a fonte do horário com a página e a coleta ao meio-dia de Brasília", () => {
    expect(desejada.fonteDocumento).toBe("Horários 2026/2 do BSI, currículo novo (FACOM/UFU, v1.1, 11/08/2026), p. 1");
    expect(desejada.coletadoEm.toISOString()).toBe("2026-10-09T15:00:00.000Z");
    expect(desejada.campus).toBe("Campus Santa Mônica");
    expect(desejada.horarios).toEqual([
      { diaSemana: "TERCA", horaInicio: "19:00", horaFim: "20:40" },
      { diaSemana: "QUINTA", horaInicio: "19:00", horaFim: "20:40" },
    ]);
  });

  it("cria o que falta e mantém o que já está igual, em qualquer ordem de horário", () => {
    expect(decidirAcao(null, desejada).acao).toBe("criar");
    expect(decidirAcao(existente(), desejada)).toEqual({ acao: "manter", diferencas: [], horariosMudam: false });
  });

  it("atualiza o que este script gravou e mudou", () => {
    expect(decidirAcao(existente({ professor: "Outro" }), desejada)).toEqual({
      acao: "atualizar",
      diferencas: ["professor"],
      horariosMudam: false,
    });
    const outroHorario = existente({ horarios: [{ diaSemana: "TERCA", horaInicio: "19:00", horaFim: "20:40" }] });
    expect(decidirAcao(outroHorario, desejada)).toEqual({ acao: "atualizar", diferencas: ["horarios"], horariosMudam: true });
  });

  it("não mexe em turma que veio da importação de PDF ou da tela", () => {
    expect(decidirAcao(existente({ datasetDoLote: "pdf-oferta-disciplinas" }), desejada)).toMatchObject({ acao: "conflito" });
    expect(decidirAcao(existente({ datasetDoLote: null }), desejada).diferencas).toEqual(["a turma já existe e foi cadastrada na tela"]);
  });
});
