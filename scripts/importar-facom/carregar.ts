import { execSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { ZodError, type ZodTypeAny, type z } from "zod";
import {
  chaveFicha,
  codigoDaChave,
  cursosArquivoSchema,
  equivalenciasArquivoSchema,
  fichaSchema,
  gradeSchema,
  UNIDADES_CONHECIDAS,
  type CursoDataset,
  type EquivalenciasArquivo,
  type FichaDataset,
  type GradeDataset,
} from "./schema";

export const NOME_DATASET = "ufu-facom";

export interface GradeComSlug extends GradeDataset {
  slug: string;
}

export interface EquivalenciasComOrigem extends EquivalenciasArquivo {
  arquivo: string;
}

export interface DatasetFacom {
  raiz: string;
  versao: string;
  cursos: CursoDataset[];
  fichas: Map<string, FichaDataset>;
  grades: GradeComSlug[];
  equivalencias: EquivalenciasComOrigem[];
  avisos: string[];
}

export class ErroDataset extends Error {
  constructor(public detalhes: string[]) {
    super(
      `Dataset inválido (${detalhes.length} erro(s)):\n` +
        detalhes.map((d) => `  - ${d}`).join("\n"),
    );
    this.name = "ErroDataset";
  }
}

function lerJson<S extends ZodTypeAny>(
  arquivo: string,
  schema: S,
  erros: string[],
): z.infer<S> | null {
  let bruto: unknown;
  try {
    bruto = JSON.parse(readFileSync(arquivo, "utf-8"));
  } catch (e) {
    erros.push(`${arquivo}: JSON inválido (${(e as Error).message}).`);
    return null;
  }
  try {
    return schema.parse(bruto);
  } catch (e) {
    if (e instanceof ZodError) {
      for (const issue of e.issues) {
        const caminho = issue.path.length > 0 ? ` em "${issue.path.join(".")}"` : "";
        erros.push(`${arquivo}${caminho}: ${issue.message}`);
      }
    } else {
      erros.push(`${arquivo}: ${(e as Error).message}`);
    }
    return null;
  }
}

function listarJsons(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: "utf-8" })
    .filter((f) => f.toLowerCase().endsWith(".json"))
    .map((f) => path.join(dir, f))
    .sort();
}

function versaoDataset(raiz: string): string {
  try {
    const hash = execSync("git rev-parse --short HEAD", {
      cwd: raiz,
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
    if (hash) return hash;
  } catch {
  }
  return new Date().toISOString().slice(0, 10);
}

export function carregarDataset(raiz: string): DatasetFacom {
  const erros: string[] = [];
  const avisos: string[] = [];

  if (!existsSync(raiz)) {
    throw new ErroDataset([`Raiz do dataset não existe: ${raiz}`]);
  }

  const arquivoCursos = path.join(raiz, "cursos.json");
  let cursos: CursoDataset[] = [];
  if (existsSync(arquivoCursos)) {
    cursos = lerJson(arquivoCursos, cursosArquivoSchema, erros) ?? [];
  } else {
    erros.push(`${arquivoCursos}: arquivo obrigatório não encontrado.`);
  }
  {
    const slugs = new Set<string>();
    const nomes = new Set<string>();
    for (const c of cursos) {
      if (slugs.has(c.slug)) erros.push(`cursos.json: slug duplicado "${c.slug}".`);
      if (nomes.has(c.nome)) {
        erros.push(
          `cursos.json: nome duplicado "${c.nome}"; o Curso tem UNIQUE (universidadeId, nome); desambigue o nome.`,
        );
      }
      slugs.add(c.slug);
      nomes.add(c.nome);
    }
  }

  const fichas = new Map<string, FichaDataset>();
  for (const arquivo of listarJsons(path.join(raiz, "fichas"))) {
    const ficha = lerJson(arquivo, fichaSchema, erros);
    if (!ficha) continue;

    const chave = chaveFicha(ficha);
    const existente = fichas.get(chave);
    if (existente) {
      if (JSON.stringify(existente) === JSON.stringify(ficha)) {
        avisos.push(`Ficha ${chave} duplicada com conteúdo idêntico (${arquivo}): deduplicada.`);
      } else {
        erros.push(
          `Ficha ${chave} declarada mais de uma vez com conteúdo DIVERGENTE (${arquivo}). ` +
            `Use o campo "versao" para diferenciá-las.`,
        );
      }
      continue;
    }
    fichas.set(chave, ficha);

    if (ficha.unidadeOfertante && !UNIDADES_CONHECIDAS.has(ficha.unidadeOfertante)) {
      avisos.push(
        `Ficha ${chave}: unidade "${ficha.unidadeOfertante}" fora da lista conhecida; confira se não é typo.`,
      );
    }
    if (ficha.chTeorica !== null && ficha.chPratica !== null && ficha.chTotal !== null) {
      if (ficha.chTeorica + ficha.chPratica !== ficha.chTotal) {
        avisos.push(
          `Ficha ${chave}: CH teórica (${ficha.chTeorica}) + prática (${ficha.chPratica}) ≠ total (${ficha.chTotal}); registre em observacoesColeta se for divergência oficial.`,
        );
      }
    }
    if (ficha.chTotal === null) {
      avisos.push(`Ficha ${chave}: sem chTotal; NÃO será importada como disciplina (estrutura incompleta).`);
    }
    const statusConteudo = ficha.statusValidacaoConteudo ?? ficha.statusValidacao;
    if (statusConteudo === "OFICIAL_CONFERIDO" && ficha.ementa === null) {
      avisos.push(`Ficha ${chave}: conteúdo marcado OFICIAL_CONFERIDO mas sem ementa.`);
    }
  }

  const grades: GradeComSlug[] = [];
  const porCursoAno = new Map<string, string>();
  for (const arquivo of listarJsons(path.join(raiz, "grades"))) {
    const grade = lerJson(arquivo, gradeSchema, erros);
    if (!grade) continue;
    const slug = path.basename(arquivo, ".json");

    if (!cursos.some((c) => c.slug === grade.curso)) {
      erros.push(`${arquivo}: curso "${grade.curso}" não existe em cursos.json.`);
    }
    const chaveCursoAno = `${grade.curso}:${grade.anoInicio}`;
    const outro = porCursoAno.get(chaveCursoAno);
    if (outro) {
      erros.push(
        `${arquivo}: (curso, anoInicio) = (${grade.curso}, ${grade.anoInicio}) já usado em ${outro}; a Matriz tem UNIQUE (cursoId, anoInicio).`,
      );
    }
    porCursoAno.set(chaveCursoAno, arquivo);

    for (const item of grade.itens) {
      if (!fichas.has(item.codigoFicha)) {
        erros.push(`${arquivo}: item ${item.codigoFicha} sem ficha correspondente em fichas/**.`);
      }
    }
    grades.push({ ...grade, slug });
  }

  const equivalencias: EquivalenciasComOrigem[] = [];
  const gradesPorSlug = new Map(grades.map((g) => [g.slug, g]));
  for (const arquivo of listarJsons(path.join(raiz, "equivalencias"))) {
    const eq = lerJson(arquivo, equivalenciasArquivoSchema, erros);
    if (!eq) continue;

    if (!cursos.some((c) => c.slug === eq.cursoOrigem)) {
      erros.push(`${arquivo}: cursoOrigem "${eq.cursoOrigem}" não existe em cursos.json.`);
    }
    for (const [i, item] of eq.itens.entries()) {
      for (const ref of [...item.origem, ...item.equivalentes]) {
        const grade = gradesPorSlug.get(ref.grade);
        if (!grade) {
          erros.push(`${arquivo} item ${i}: grade "${ref.grade}" não existe em grades/.`);
          continue;
        }
        if (!grade.itens.some((it) => codigoDaChave(it.codigoFicha) === ref.codigo)) {
          erros.push(`${arquivo} item ${i}: ${ref.codigo} não é item da grade ${ref.grade}.`);
        }
      }
    }
    if (eq.itens.length === 0) {
      avisos.push(`${arquivo}: nenhuma equivalência declarada (fonte procurada, nada encontrado).`);
    }
    equivalencias.push({ ...eq, arquivo: path.basename(arquivo) });
  }

  const usadas = new Set(grades.flatMap((g) => g.itens.map((i) => i.codigoFicha)));
  for (const chave of fichas.keys()) {
    if (!usadas.has(chave)) {
      avisos.push(`Ficha ${chave} não é referenciada por nenhuma grade (coleta em andamento?).`);
    }
  }

  if (erros.length > 0) throw new ErroDataset(erros);

  return {
    raiz,
    versao: versaoDataset(raiz),
    cursos,
    fichas,
    grades,
    equivalencias,
    avisos,
  };
}
