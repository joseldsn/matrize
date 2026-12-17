import { describe, expect, it } from "vitest";

import {
  destinoDoEndereco,
  itensLaterais,
  localizar,
  NAVEGACAO,
  NAVEGACAO_SEM_VINCULO,
  perfilDoEndereco,
} from "./destinos";

const aluno = NAVEGACAO.ALUNO;
const coordenacao = NAVEGACAO.COORDENACAO;
const admin = NAVEGACAO.ADMIN_GERAL;

describe("localizar", () => {
  it("a página inicial só vale com o endereço exato", () => {
    expect(localizar(aluno, "/aluno").ativoBarra).toBe("inicio");
    expect(localizar(aluno, "/aluno/xyz").ativoBarra).toBeUndefined();
  });

  it("telas absorvidas ficam no destino que as absorveu", () => {
    expect(localizar(aluno, "/aluno/historico").destino?.id).toBe("matriz");
    expect(localizar(aluno, "/aluno/planejador").destino?.id).toBe("horarios");
    expect(localizar(aluno, "/aluno/matriz/importar").destino?.id).toBe("matriz");
  });

  it("itens da folha Mais marcam Mais na barra inferior", () => {
    expect(localizar(aluno, "/aluno/perfil")).toMatchObject({ ativoBarra: "mais" });
    expect(localizar(aluno, "/aluno/perfil").destino?.id).toBe("perfil");
    expect(localizar(admin, "/admin/auditoria").ativoBarra).toBe("mais");
  });

  it("a matriz e o período da consulta do admin ficam nos itens deles", () => {
    expect(localizar(admin, "/admin/matrizes/abc")).toMatchObject({ ativoBarra: "mais", destino: { id: "matrizes" } });
    expect(localizar(admin, "/admin/periodos/abc")).toMatchObject({ ativoBarra: "mais", destino: { id: "periodos" } });
    expect(destinoDoEndereco("/admin/periodos/abc")).toBe("Ofertas");
  });

  it("o subitem mais específico vence", () => {
    expect(localizar(coordenacao, "/coordenacao/equivalencias").subativo).toBe("internas");
    expect(localizar(coordenacao, "/coordenacao/equivalencias/abc").subativo).toBe("internas");
    expect(localizar(coordenacao, "/coordenacao/equivalencias/externas/1").subativo).toBe("externas");
    expect(localizar(coordenacao, "/coordenacao/equivalencias/instituicoes").subativo).toBe("instituicoes");
    expect(localizar(coordenacao, "/coordenacao/equivalencias/externas").ativoBarra).toBe("equivalencias");
  });

  it("a tela de rever os primeiros passos fica no Início", () => {
    for (const nav of Object.values(NAVEGACAO)) {
      expect(nav.primeirosPassos).toBe(`${nav.inicio}/primeiros-passos`);
      expect(localizar(nav, nav.primeirosPassos!).ativoBarra).toBe("inicio");
    }
    expect(destinoDoEndereco("/coordenacao/primeiros-passos")).toBe("Início");
    expect(NAVEGACAO_SEM_VINCULO.primeirosPassos).toBeUndefined();
  });

  it("o manual do perfil fica no Início e só existe com vínculo", () => {
    for (const nav of Object.values(NAVEGACAO)) {
      expect(nav.manual).toBe(`${nav.inicio}/manual`);
      expect(localizar(nav, nav.manual!).ativoBarra).toBe("inicio");
    }
    expect(destinoDoEndereco("/admin/manual")).toBe("Início");
    expect(NAVEGACAO_SEM_VINCULO.manual).toBeUndefined();
  });

  it("sem vínculo, só Instituições fica marcada", () => {
    expect(localizar(NAVEGACAO_SEM_VINCULO, "/coordenacao").ativoBarra).toBeUndefined();
    expect(localizar(NAVEGACAO_SEM_VINCULO, "/coordenacao/equivalencias/instituicoes/1").ativoBarra).toBe("instituicoes");
  });

  it("começo de palavra igual não confunde destinos", () => {
    expect(localizar(coordenacao, "/coordenacao/matrizes-antigas").destino).toBeUndefined();
    expect(localizar(coordenacao, "/coordenacao/matriz/1/publicar").destino?.id).toBe("matrizes");
  });
});

describe("NAVEGACAO", () => {
  it("cada perfil tem quatro destinos na barra e começa pelo início", () => {
    expect(NAVEGACAO_SEM_VINCULO.barra).toHaveLength(1);
    for (const nav of Object.values(NAVEGACAO)) {
      expect(nav.barra).toHaveLength(4);
      expect(nav.barra[0]!.href).toBe(nav.inicio);
    }
  });

  it("a barra lateral leva os destinos e os itens de Mais, sem repetir endereço", () => {
    for (const nav of Object.values(NAVEGACAO)) {
      const hrefs = itensLaterais(nav).map((d) => d.href);
      expect(new Set(hrefs).size).toBe(hrefs.length);
      expect(hrefs).toHaveLength(nav.barra.length + nav.mais.length);
    }
  });

  it("rótulos da barra só diferem pelo hífen opcional", () => {
    for (const nav of Object.values(NAVEGACAO)) {
      for (const d of nav.barra) {
        if (d.rotuloBarra) expect(d.rotuloBarra.replace(/­/g, "")).toBe(d.rotulo);
      }
    }
  });
});

describe("destinoDoEndereco", () => {
  it("dá o perfil pela primeira parte do caminho", () => {
    expect(perfilDoEndereco("/coordenacao/horarios/abc")).toBe("COORDENACAO");
    expect(perfilDoEndereco("/admin")).toBe("ADMIN_GERAL");
    expect(perfilDoEndereco("/administracao")).toBeNull();
    expect(perfilDoEndereco("/login")).toBeNull();
  });

  it("dá o nome do destino, também nas subrotas e telas absorvidas", () => {
    expect(destinoDoEndereco("/aluno")).toBe("Início");
    expect(destinoDoEndereco("/aluno/historico")).toBe("Matriz");
    expect(destinoDoEndereco("/coordenacao/horarios/abc/publicar")).toBe("Ofertas");
    expect(destinoDoEndereco("/aluno/perfil")).toBe("Perfil");
    expect(destinoDoEndereco("/aluno/auditoria")).toBeNull();
    expect(destinoDoEndereco("/403")).toBeNull();
  });
});
