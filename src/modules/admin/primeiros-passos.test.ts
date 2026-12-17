import { describe, expect, it } from "vitest";

import { fechoDoCaminho } from "@/modules/primeiros-passos/caminho";

import { passosAdmin, type FatosPassosAdmin } from "./primeiros-passos";

const vazio: FatosPassosAdmin = { universidades: { ativas: 0, inativas: 0 }, cursosAtivos: 0, semCoordenacao: [] };

describe("primeiros passos da administração", () => {
  it("banco vazio: só a universidade está livre, com o motivo nos outros", () => {
    const passos = passosAdmin(vazio);
    expect(passos.map((p) => [p.chave, p.estado, p.motivo])).toEqual([
      ["universidade", "atual", undefined],
      ["cursos", "bloqueado", "Disponível depois de cadastrar uma universidade ativa."],
      ["coordenacoes", "bloqueado", "Disponível depois de cadastrar um curso ativo."],
    ]);
    expect(passos[0]!.acoes).toEqual([{ rotulo: "Cadastrar universidade", href: "/admin/universidades/nova" }]);
    expect(fechoDoCaminho(passos)).toBe("pular");
  });

  it("só universidade inativa: oferece ver as inativas", () => {
    const [universidade] = passosAdmin({ ...vazio, universidades: { ativas: 0, inativas: 1 } });
    expect(universidade!.detalhe).toBe("1 universidade cadastrada está inativa.");
    expect(universidade!.acoes.map((a) => a.href)).toContain("/admin/universidades?status=inativas");
  });

  it("curso sem coordenação: o passo 3 leva ao vínculo já com o curso", () => {
    const passos = passosAdmin({
      universidades: { ativas: 1, inativas: 0 },
      cursosAtivos: 3,
      semCoordenacao: [{ id: "c2", nome: "Sistemas de Informação" }],
    });
    expect(passos.map((p) => p.estado)).toEqual(["feito", "feito", "atual"]);
    expect(passos[2]!.detalhe).toBe("2 de 3 cursos com coordenação. Próximo: Sistemas de Informação.");
    expect(passos[2]!.acoes).toEqual([{ rotulo: "Vincular coordenação", href: "/admin/coordenacoes/nova?curso=c2" }]);
  });

  it("tudo feito: concluir", () => {
    const passos = passosAdmin({ universidades: { ativas: 1, inativas: 0 }, cursosAtivos: 1, semCoordenacao: [] });
    expect(passos.every((p) => p.estado === "feito")).toBe(true);
    expect(passos[2]!.detalhe).toBe("1 de 1 curso com coordenação.");
    expect(fechoDoCaminho(passos)).toBe("concluir");
  });
});
