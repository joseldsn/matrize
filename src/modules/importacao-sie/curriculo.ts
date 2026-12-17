import { TipoDisciplina } from "@prisma/client";

import { detectarCiclo, type Aresta } from "@/lib/grafo";
import { disciplinaSchema } from "@/modules/disciplinas/schemas";
import { PERIODO_MAX } from "@/modules/grade-importacao/revisao";

import type { ComponenteCurriculo, LinhaRequisito, RelatorioCurriculo, Secao } from "./parser-curriculo";

export const SIGLA_POR_UNIDADE: Record<string, string> = {
  "Faculdade de Computação": "FACOM",
  "Faculdade de Matemática": "FAMAT",
  "Instituto de Matemática e Estatística": "IME",
  "Faculdade de Ciências Contábeis": "FACIC",
  "Faculdade de Gestão e Negócios": "FAGEN",
  "Faculdade de Educação": "FACED",
  "Faculdade de Direito": "FADIR",
  "Instituto de Economia e Relações Internacionais": "IERI",
  "Instituto de Física": "INFIS",
  "Instituto de Química": "IQUFU",
  "Faculdade de Engenharia Elétrica": "FEELT",
  "Faculdade de Engenharia Mecânica": "FEMEC",
  "Instituto de Letras e Linguística": "ILEEL",
  "Instituto de Biologia": "INBIO",
  "Instituto de Psicologia": "IPUFU",
  "Instituto de Ciências Agrárias": "ICIAG",
  "Instituto de Geografia": "IGUFU",
  "Instituto de Ciências Exatas e Naturais do Pontal": "ICENP",
};

export const SECOES_IMPORTAVEIS: ReadonlySet<Secao> = new Set<Secao>(["OBRIGATORIAS", "OPTATIVAS", "ACE", "PROJETO_GRADUACAO", "ESTAGIO"]);

export type NaturezaDisciplina = "OBRIGATORIA" | "OPTATIVA" | "ACE" | "PROJETO" | "ESTAGIO";

const NATUREZA_DA_SECAO: Partial<Record<Secao, NaturezaDisciplina>> = {
  OBRIGATORIAS: "OBRIGATORIA",
  OPTATIVAS: "OPTATIVA",
  ACE: "ACE",
  PROJETO_GRADUACAO: "PROJETO",
  ESTAGIO: "ESTAGIO",
};

export interface DisciplinaDoCurriculo {
  codigo: string;
  nome: string;
  periodo: number | null;
  tipo: TipoDisciplina;
  natureza: NaturezaDisciplina;
  cargaHoraria: number;
  chTeorica: number | null;
  chPratica: number | null;
  unidade: string | null;
  preRequisitos: string[];
  requisitoTexto: string | null;
  chVencidaMinima: number | null;
  periodosVencidosMinimo: number | null;
}

export interface EquivalenciaDoCurriculo {
  origem: string;
  bloco: string;
  equivalentes: string[];
  nomes: Record<string, string>;
}

export interface CursoDoCurriculo {
  codigo: string | null;
  nomeCompleto: string | null;
  nome: string | null;
  grau: string | null;
  turno: string | null;
}

export interface MatrizDoCurriculo {
  curso: CursoDoCurriculo;
  versao: string | null;
  anoInicio: number | null;
  situacaoVersao: string | null;
  qtdePeriodos: number;
  carga: { total: number | null; optativas: number | null; complementares: number | null };
  chMaximaSemestre: number | null;
  disciplinas: DisciplinaDoCurriculo[];
  equivalencias: EquivalenciaDoCurriculo[];
  avisos: string[];
  impedimentos: string[];
}

const RE_NOME_CURSO =
  /^(?:Gradua[çc][ãa]o\s+em\s+)?(.+?)(?:(?::\s*|\s+-\s+)(Bacharelado|Licenciatura|Tecn[óo]logo)(?:\s+-\s+(Integral|Matutino|Vespertino|Noturno))?)?$/i;

const capitular = (s: string | undefined) => (s ? s[0]!.toUpperCase() + s.slice(1).toLowerCase() : null);

export function cursoDoCabecalho(cursoCodigo: string | null, cursoNome: string | null): CursoDoCurriculo {
  const m = cursoNome?.match(RE_NOME_CURSO);
  const grau = capitular(m?.[2]);
  return {
    codigo: cursoCodigo?.toUpperCase() ?? null,
    nomeCompleto: cursoNome,
    nome: m?.[1]?.trim() || cursoNome,
    grau: grau === "Tecnologo" ? "Tecnólogo" : grau,
    turno: capitular(m?.[3]),
  };
}

export function campusDoRelatorio(campus: string | null): string | null {
  const c = campus?.replace(/^Campus\s+/i, "").trim();
  return c ? c : null;
}

function alternativasPorExtenso(porBloco: Map<string, string[]>): string {
  return [...porBloco.values()].map((codigos) => codigos.join(" e ")).join(", ou ");
}

function requisitoNumerico(r: LinhaRequisito): string {
  if (r.tipo === "Carga Horária Vencida") return `Carga horária vencida: ${r.valor ?? r.textoBruto} h`;
  if (r.tipo === "Períodos Vencidos") return `Períodos vencidos: ${r.valor ?? r.textoBruto}`;
  return `${r.tipo}: ${r.textoBruto}`;
}

function preRequisitosDe(
  c: ComponenteCurriculo,
  codigos: ReadonlySet<string>,
  avisos: string[],
): { arestas: string[]; texto: string | null } {
  const textos: string[] = [];
  const porBloco = new Map<string, string[]>();
  for (const p of c.preRequisitos) {
    if (p.tipo !== "Disciplinas") {
      textos.push(requisitoNumerico(p));
      continue;
    }
    if (!p.codigo) {
      avisos.push(`${c.codigo}: pré-requisito sem código legível ("${p.textoBruto}"), fica de fora.`);
      continue;
    }
    const chave = p.bloco ?? "sem bloco";
    porBloco.set(chave, [...(porBloco.get(chave) ?? []), p.codigo]);
  }

  if (porBloco.size > 1) {
    textos.push(`Pré-requisito: ${alternativasPorExtenso(porBloco)}`);
    avisos.push(`${c.codigo}: pré-requisito com alternativas (${alternativasPorExtenso(porBloco)}) fica só no texto da disciplina.`);
    return { arestas: [], texto: textos.join(". ") || null };
  }

  const arestas: string[] = [];
  for (const codigo of [...porBloco.values()].flat()) {
    if (!codigos.has(codigo)) {
      avisos.push(`${c.codigo}: pré-requisito ${codigo} não é disciplina deste currículo, fica de fora.`);
      textos.push(`Pré-requisito: ${codigo}`);
    } else if (codigo !== c.codigo && !arestas.includes(codigo)) {
      arestas.push(codigo);
    }
  }
  return { arestas, texto: textos.join(". ") || null };
}

export function requisitoNumericoDe(c: ComponenteCurriculo, tipo: string): number | null {
  if (new Set(c.preRequisitos.map((p) => p.bloco)).size > 1) return null;
  return c.preRequisitos.find((p) => p.tipo === tipo)?.valor ?? null;
}

function equivalenciasDe(c: ComponenteCurriculo, avisos: string[]): EquivalenciaDoCurriculo[] {
  const porBloco = new Map<string, LinhaRequisito[]>();
  for (const e of c.equivalencias) {
    const chave = e.bloco ?? "sem bloco";
    porBloco.set(chave, [...(porBloco.get(chave) ?? []), e]);
  }
  const saida: EquivalenciaDoCurriculo[] = [];
  for (const [bloco, linhas] of porBloco) {
    // Um bloco com linha ilegível fica de fora inteiro, porque sem ela o conjunto exigido estaria errado.
    if (linhas.some((l) => !l.codigo)) {
      avisos.push(`${c.codigo}: o bloco de equivalência ${bloco} tem uma linha ilegível e fica de fora.`);
      continue;
    }
    const equivalentes = [...new Set(linhas.map((l) => l.codigo!))].filter((x) => x !== c.codigo);
    const nomes = Object.fromEntries(linhas.map((l) => [l.codigo!, l.nome ?? l.codigo!]));
    if (equivalentes.length > 0) saida.push({ origem: c.codigo, bloco, equivalentes, nomes });
  }
  return saida;
}

/** Corta as arestas que fechariam ciclo. O relatório não deveria ter ciclo, mas a matriz exige um DAG. */
function semCiclos(disciplinas: DisciplinaDoCurriculo[], avisos: string[]): void {
  const aceitas: Aresta[] = [];
  for (const d of disciplinas) {
    d.preRequisitos = d.preRequisitos.filter((origem) => {
      const nova: Aresta = { origem, destino: d.codigo, tipo: "OBRIGATORIO" };
      if (detectarCiclo([...aceitas, nova])) {
        avisos.push(`${d.codigo}: o pré-requisito ${origem} fecharia um ciclo e fica de fora.`);
        return false;
      }
      aceitas.push(nova);
      return true;
    });
  }
}

export function matrizDoCurriculo(r: RelatorioCurriculo): MatrizDoCurriculo {
  const cab = r.cabecalho;
  const avisos = [...r.avisos];
  const impedimentos: string[] = [];

  const importaveis = r.componentes.filter((c) => SECOES_IMPORTAVEIS.has(c.secao) && c.codigo);
  const codigos = new Set(importaveis.map((c) => c.codigo));
  const periodoMaior = Math.max(0, ...importaveis.map((c) => (c.tipo === "Optativa" ? 0 : (c.periodo ?? 0))));
  const qtdePeriodos = Math.min(PERIODO_MAX, Math.max(cab.qtdePeriodos ?? 0, periodoMaior, 1));

  const disciplinas: DisciplinaDoCurriculo[] = [];
  const vistos = new Set<string>();
  for (const c of importaveis) {
    if (vistos.has(c.codigo)) {
      avisos.push(`${c.codigo}: aparece mais de uma vez no relatório; vale a primeira.`);
      continue;
    }
    vistos.add(c.codigo);
    const optativa = c.tipo === "Optativa";
    const periodo = optativa ? null : c.periodo;
    if (!optativa && periodo === null) {
      avisos.push(`${c.codigo}: ${c.tipo.toLowerCase() || "componente"} sem período no relatório; entra como optativa.`);
    }
    const valido = disciplinaSchema.safeParse({
      codigo: c.codigo,
      nome: c.nome,
      cargaHoraria: c.chTotal ?? 0,
      periodoRecomendado: periodo ?? qtdePeriodos,
      tipo: optativa || periodo === null ? TipoDisciplina.OPTATIVA : TipoDisciplina.OBRIGATORIA,
    });
    if (!valido.success) {
      avisos.push(`${c.codigo}: ${valido.error.issues[0]?.message ?? "dados inválidos"} A disciplina fica de fora.`);
      continue;
    }
    const sigla = c.unidadeNome ? (SIGLA_POR_UNIDADE[c.unidadeNome] ?? null) : null;
    const { arestas, texto } = preRequisitosDe(c, codigos, avisos);
    disciplinas.push({
      codigo: valido.data.codigo,
      nome: valido.data.nome,
      periodo,
      tipo: valido.data.tipo,
      natureza: periodo === null ? "OPTATIVA" : c.tipo === "Estágio Curricular" ? "ESTAGIO" : (NATUREZA_DA_SECAO[c.secao] ?? "OBRIGATORIA"),
      cargaHoraria: valido.data.cargaHoraria,
      chTeorica: c.chTeorica,
      chPratica: c.chPratica,
      unidade: sigla,
      preRequisitos: arestas,
      requisitoTexto: texto,
      chVencidaMinima: requisitoNumericoDe(c, "Carga Horária Vencida"),
      periodosVencidosMinimo: requisitoNumericoDe(c, "Períodos Vencidos"),
    });
  }
  const aceitas = new Set(disciplinas.map((d) => d.codigo));
  for (const d of disciplinas) d.preRequisitos = d.preRequisitos.filter((p) => aceitas.has(p));
  semCiclos(disciplinas, avisos);

  if (cab.anoInicio === null) impedimentos.push("O relatório não traz a versão do currículo (ano e semestre).");
  if (disciplinas.length === 0) impedimentos.push("Nenhuma disciplina reconhecida no relatório.");
  if (cab.revisaoVersao && cab.anoInicio !== null) {
    avisos.push(`O relatório chama a versão de ${cab.versao}; a matriz usa ${cab.anoInicio}-${cab.semestreVersao}.`);
  }
  const primeiroNivel = cab.estrutura.filter((e) => e.primeiroNivel);
  const soma = primeiroNivel.reduce((s, e) => s + (e.chMinima ?? 0), 0);
  if (cab.cargaHorariaTotal !== null && primeiroNivel.length > 0 && soma !== cab.cargaHorariaTotal) {
    avisos.push(`A carga horária total do cabeçalho (${cab.cargaHorariaTotal} h) difere da soma da estrutura curricular (${soma} h).`);
  }

  const daSecao = (s: Secao) => cab.estrutura.find((e) => e.secao === s)?.chMinima ?? null;
  return {
    curso: cursoDoCabecalho(cab.cursoCodigo, cab.cursoNome),
    versao: cab.versao,
    anoInicio: cab.anoInicio,
    situacaoVersao: cab.situacaoVersao,
    qtdePeriodos,
    carga: {
      total: cab.cargaHorariaTotal,
      optativas: daSecao("OPTATIVAS"),
      complementares: daSecao("ATIVIDADES_COMPLEMENTARES"),
    },
    chMaximaSemestre: cab.limites.chMaxima,
    disciplinas,
    equivalencias: importaveis.filter((c) => aceitas.has(c.codigo)).flatMap((c) => equivalenciasDe(c, avisos)),
    avisos,
    impedimentos,
  };
}

export function colunaDasOptativas(qtdePeriodos: number): number {
  return Math.min(PERIODO_MAX, qtdePeriodos + 1);
}

export function nomeSugeridoDaMatriz(versao: string | null, anoInicio: number | null, nomesDoCurso: readonly string[]): string {
  const rotulo = versao?.replace(/^(\d{4}-\d)[A-Z]$/, "$1") ?? (anoInicio !== null ? String(anoInicio) : "");
  for (const nome of nomesDoCurso) {
    const m = nome.match(/^(.*\S)\s+\d{4}-\d$/);
    if (m && !/[—–]/.test(m[1]!)) return `${m[1]} ${rotulo}`.trim();
  }
  return `Currículo ${rotulo}`.trim();
}

export function contarPorNatureza(disciplinas: readonly DisciplinaDoCurriculo[]): Record<NaturezaDisciplina, number> {
  const n: Record<NaturezaDisciplina, number> = { OBRIGATORIA: 0, OPTATIVA: 0, ACE: 0, PROJETO: 0, ESTAGIO: 0 };
  for (const d of disciplinas) n[d.natureza]++;
  return n;
}
