import { describe, expect, it } from "vitest";

import { escopoVazio, whereDoEscopo } from "./escopo";
import { filtrosAplicados, rotuloDoIntervalo } from "./filtros";

const HOJE = "2026-10-07";

describe("escopo da auditoria", () => {
  it("a coordenação não alcança o que os alunos fazem, nem com curso no registro (00:24:45)", () => {
    expect(whereDoEscopo({ tipo: "cursos", cursoIds: ["c1"] })).toEqual({ cursoId: { in: ["c1"] }, role: { not: "ALUNO" } });
  });

  it("o admin continua vendo tudo", () => {
    expect(whereDoEscopo({ tipo: "tudo" })).toEqual({});
  });

  it("o histórico de um objeto não depende de perfil", () => {
    const where = whereDoEscopo({
      tipo: "objetos",
      objetos: [
        { entidade: "Instituicao", ids: ["i1"] },
        { entidade: "Curso", ids: [] },
      ],
    });
    expect(where).toEqual({ OR: [{ entidade: "Instituicao", entidadeId: { in: ["i1"] } }] });
  });

  it("conta sem curso não consulta", () => {
    expect(escopoVazio({ tipo: "cursos", cursoIds: [] })).toBe(true);
    expect(escopoVazio({ tipo: "cursos", cursoIds: ["c1"] })).toBe(false);
    expect(escopoVazio({ tipo: "objetos", objetos: [{ entidade: "Curso", ids: [] }] })).toBe(true);
    expect(escopoVazio({ tipo: "tudo" })).toBe(false);
  });
});

describe("filtros aplicados da auditoria", () => {
  it("intervalo de datas em um rótulo", () => {
    expect(rotuloDoIntervalo(HOJE, HOJE, HOJE)).toBe("Hoje");
    expect(rotuloDoIntervalo("2026-10-05", "2026-10-05", HOJE)).toBe("Em 05/10/2026");
    expect(rotuloDoIntervalo("2026-09-01", HOJE, HOJE)).toBe("01/09/2026 a 07/10/2026");
    expect(rotuloDoIntervalo("2026-09-01", undefined, HOJE)).toBe("Desde 01/09/2026");
    expect(rotuloDoIntervalo(undefined, "2026-09-30", HOJE)).toBe("Até 30/09/2026");
    expect(rotuloDoIntervalo(undefined, undefined, HOJE)).toBeNull();
  });

  it("um chip por filtro, com o que o ✕ tira", () => {
    const chips = filtrosAplicados(
      { tipo: "periodo.publicar", de: HOJE, ate: HOJE, pessoa: "u1", curso: "c1" },
      {
        tipos: [{ grupo: "Oferta", opcoes: [{ valor: "periodo.publicar", rotulo: "Publicação" }] }],
        pessoas: [{ valor: "u1", rotulo: "Ana (ana@ufu.br)", curto: "Ana" }],
        cursos: [{ valor: "c1", rotulo: "Sistemas de Informação" }],
      },
      HOJE,
    );
    expect(chips).toEqual([
      { chave: "tipo", rotulo: "Oferta: Publicação", remover: ["tipo"] },
      { chave: "datas", rotulo: "Hoje", remover: ["de", "ate"] },
      { chave: "pessoa", rotulo: "Ana", remover: ["pessoa"] },
      { chave: "curso", rotulo: "Sistemas de Informação", remover: ["curso"] },
    ]);
    expect(filtrosAplicados({}, { tipos: [] }, HOJE)).toEqual([]);
  });
});
