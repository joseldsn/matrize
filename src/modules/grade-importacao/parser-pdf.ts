import type { TipoDisciplina } from "@prisma/client";

import type { PaginaPdf } from "@/lib/pdf/extrair-itens";

export interface DisciplinaParseada {
  codigo: string;
  nome: string;
  cargaHoraria: number;
  chTeorica: number | null;
  chPratica: number | null;
  tipo: TipoDisciplina;
  periodoRecomendado: number | null;
  secao: "OBRIG" | "OPT";
  pagina: number;
  chSuspeita: boolean;
}

export interface CabecalhoGrade {
  cursoCodigo: string | null;
  cursoNome: string | null;
  anoInicio: number | null;
}

const RE_CODIGO = /^[A-Z]{2,7}\d{2,6}[A-Z]?$/;
const RE_EXCLUIR_CODIGO = /^(ATCOM?|ATCO|TRT|MOB|VINC)/;
const RE_PERIODO_HEADER = /^(\d{1,2})\s*º\s*Per[íi]odo$/i;

const SECTION_MAX_Y = 32;
const CELL_X_BACK = 3;
const CELL_X_FWD = 60;
const CELL_Y = 30;
const SECTION_X_TOL = 20;

type Classif = "OBRIG" | "OPT" | "EXCL";

function classificarSecao(texto: string): Classif | null {
  const t = texto.trim();
  if (/Disciplinas\s+Obrigat/i.test(t)) return "OBRIG";
  if (/^Optativas/i.test(t)) return "OPT";
  if (/Outro\(s\)?\s+Curr|Outro\s+Curr|Outro\(s\)?\s+Curso|Outro\s+Curso/i.test(t))
    return "EXCL";
  if (/Atividades\s+Complementares/i.test(t)) return "EXCL";
  if (/Situa[çc][ãa]o\s+Acad/i.test(t)) return "EXCL";
  if (/Complementa[çc][ãa]o\s+de\s+Estudos/i.test(t)) return "EXCL";
  return null;
}

function ehMinuscula(ch: string): boolean {
  return (ch >= "a" && ch <= "z") || /[áàâãéêíóôõúüçñ]/.test(ch);
}

/**
 * Junta os pedaços do nome sem espaço quando um termina e o seguinte começa em minúscula, como em
 * "Empreendedorism" + "o", ou quando o anterior termina em "-". Nos outros casos, separa com espaço.
 */
function juntarNome(frags: string[]): string {
  let nome = "";
  for (const raw of frags) {
    const f = raw
      .replace(/\bR[NFA]:\s*\d+\b/g, "")
      .replace(/\b(RF|RN|TG)\b/g, "")
      .trim();
    if (!f) continue;
    if (nome === "") {
      nome = f;
      continue;
    }
    const prev = nome[nome.length - 1]!;
    const next = f[0]!;
    const cola = prev === "-" || (ehMinuscula(prev) && ehMinuscula(next));
    nome += cola ? f : ` ${f}`;
  }
  return nome.replace(/\s+/g, " ").trim().slice(0, 255);
}

export function parseCarga(s: string): { carga: number; teorica: number | null; pratica: number | null; suspeita: boolean } {
  const t = s.match(/T:\s*(\d+)/);
  const p = s.match(/P:\s*(\d+)/);
  const tv = t ? Number(t[1]) : 0;
  const pv = p ? Number(p[1]) : 0;
  const lida = Boolean(t || p);
  return { carga: tv + pv, teorica: lida ? tv : null, pratica: lida ? pv : null, suspeita: tv > 200 || pv > 200 };
}

export function ehHistoricoVisualGrade(paginas: PaginaPdf[]): boolean {
  const itens = paginas[0]?.itens ?? [];
  const temVersao = itens.some((i) => /Vers[ãa]o do Curr[íi]culo/i.test(i.str));
  const headersPeriodo = itens.filter((i) =>
    RE_PERIODO_HEADER.test(i.str.trim()),
  ).length;
  return temVersao || headersPeriodo >= 3;
}

export function parsearCabecalhoGrade(paginas: PaginaPdf[]): CabecalhoGrade {
  const itens = paginas.flatMap((p) => p.itens);
  let cursoCodigo: string | null = null;
  let cursoNome: string | null = null;
  let anoInicio: number | null = null;

  for (const it of itens) {
    const mc = it.str.match(/Curso:\s*([0-9A-Za-z]+)\s*-\s*(.+)$/);
    if (mc && !cursoCodigo) {
      cursoCodigo = mc[1]!.toUpperCase();
      cursoNome = mc[2]!.trim();
    }
    // O ano vem de "Versão do Currículo: 2016-1", e não do "Ano de Ingresso".
    const mv = it.str.match(/Vers[ãa]o do Curr[íi]culo:\s*(\d{4})\s*-\s*\d/i);
    if (mv && anoInicio === null) anoInicio = Number(mv[1]);
  }

  return { cursoCodigo, cursoNome, anoInicio };
}

export function parsePdfGrade(paginas: PaginaPdf[]): DisciplinaParseada[] {
  const bruto: DisciplinaParseada[] = [];
  let continuacao: Classif = "OBRIG";

  for (const { pagina, itens } of paginas) {
    const ancoras: { x: number; classif: Classif }[] = [];
    for (const it of itens) {
      if (it.y > SECTION_MAX_Y) continue;
      const c = classificarSecao(it.str);
      if (c) ancoras.push({ x: it.x, classif: c });
    }
    ancoras.sort((a, b) => a.x - b.x);

    const headersPeriodo: { periodo: number; y: number }[] = [];
    for (const it of itens) {
      const m = it.str.trim().match(RE_PERIODO_HEADER);
      if (m) headersPeriodo.push({ periodo: Number(m[1]), y: it.y });
    }
    headersPeriodo.sort((a, b) => a.y - b.y);

    const codigos = itens.filter((it) => RE_CODIGO.test(it.str.trim()));

    for (const cod of codigos) {
      const codigo = cod.str.trim().toUpperCase();

      const cands = ancoras.filter((a) => a.x <= cod.x + SECTION_X_TOL);
      const classif: Classif = cands.length
        ? cands[cands.length - 1]!.classif
        : continuacao;
      if (classif === "EXCL" || RE_EXCLUIR_CODIGO.test(codigo)) continue;

      let periodo: number | null = null;
      for (const h of headersPeriodo) {
        if (h.y <= cod.y) periodo = h.periodo;
        else break;
      }

      const cell = itens.filter(
        (i) =>
          i !== cod &&
          i.x >= cod.x - CELL_X_BACK &&
          i.x < cod.x + CELL_X_FWD &&
          Math.abs(i.y - cod.y) < CELL_Y,
      );
      const chItem = cell.find((i) => /T:\s*\d|P:\s*\d/.test(i.str));
      const { carga, teorica, pratica, suspeita } = parseCarga(chItem?.str ?? "");
      const nomeFrags = cell
        .filter((i) => i !== chItem && !RE_CODIGO.test(i.str.trim()))
        .sort((a, b) => a.x - b.x || a.y - b.y);
      const nome = juntarNome(nomeFrags.map((i) => i.str));

      const ehObrig = classif === "OBRIG" && periodo !== null;
      bruto.push({
        codigo,
        nome,
        cargaHoraria: carga,
        chTeorica: teorica,
        chPratica: pratica,
        tipo: ehObrig ? "OBRIGATORIA" : "OPTATIVA",
        periodoRecomendado: ehObrig ? periodo : null,
        secao: ehObrig ? "OBRIG" : "OPT",
        pagina,
        chSuspeita: suspeita,
      });
    }

    if (ancoras.length) continuacao = ancoras[ancoras.length - 1]!.classif;
  }

  const porCodigo = new Map<string, DisciplinaParseada>();
  for (const d of bruto) {
    const prev = porCodigo.get(d.codigo);
    if (!prev) {
      porCodigo.set(d.codigo, d);
    } else if (prev.periodoRecomendado === null && d.periodoRecomendado !== null) {
      porCodigo.set(d.codigo, d);
    }
  }
  return [...porCodigo.values()];
}
