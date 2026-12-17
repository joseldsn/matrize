import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { MANUAL_ADMIN } from "./admin";
import { MANUAL_ALUNO } from "./aluno";
import { MANUAL_COORDENACAO } from "./coordenacao";
import { nomesCitados, problemasDoManual, rotaExiste } from "./regras";
import type { Manual } from "./tipos";

const RAIZ_APP = join(process.cwd(), "src", "app");

function rotasDoApp(dir = RAIZ_APP): string[] {
  const rotas: string[] = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) rotas.push(...rotasDoApp(caminho));
    else if (nome === "page.tsx") rotas.push("/" + relative(RAIZ_APP, dir).split(sep).join("/"));
  }
  return rotas;
}

const rotas = rotasDoApp();

function codigoDoApp(dir = join(process.cwd(), "src"), partes: string[] = []): string {
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) {
      if (relative(join(process.cwd(), "src"), caminho).split(sep).join("/") !== "modules/manual") codigoDoApp(caminho, partes);
    } else if (/\.tsx?$/.test(nome) && !/\.test\.tsx?$/.test(nome)) partes.push(readFileSync(caminho, "utf8"));
  }
  return partes.join("\n").replace(/\s+/g, " ");
}

const codigo = codigoDoApp();

const MANUAIS: Array<[string, Manual, string]> = [
  ["aluno", MANUAL_ALUNO, "/aluno"],
  ["coordenação", MANUAL_COORDENACAO, "/coordenacao"],
  ["administração", MANUAL_ADMIN, "/admin"],
];

describe("manuais por perfil", () => {
  it("acha as rotas do app", () => {
    expect(rotas).toContain("/aluno/primeiros-passos");
  });

  for (const [nome, manual, prefixo] of MANUAIS) {
    describe(nome, () => {
      it("não tem problema de estrutura nem de texto", () => {
        expect(problemasDoManual(manual, prefixo)).toEqual([]);
      });

      it("todo link aponta para uma tela que existe", () => {
        const hrefs = manual.grupos.flatMap((g) => g.secoes.flatMap((s) => (s.tela ? [s.tela.href] : [])));
        expect(hrefs.length).toBeGreaterThan(0);
        for (const href of hrefs) expect(rotaExiste(href, rotas), href).toBe(true);
      });

      it("todo nome citado entre aspas existe no código", () => {
        const faltam = nomesCitados(manual).filter((n) => !codigo.includes(n.nome.replace(/\s+/g, " ")));
        expect(faltam.map((n) => `${n.secao}: "${n.nome}"`)).toEqual([]);
      });
    });
  }
});
