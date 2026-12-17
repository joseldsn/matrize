import type { StatusHistorico } from "@prisma/client";

export interface LinhaHistoricoParseada {
  bruto: string;
  codigo: string;
  nome: string | null;
  cargaHoraria: number | null;
  status: StatusHistorico | null;
  statusBruto: string | null;
  nota: number | null;
  frequencia: number | null;
  periodoCursado: string | null;
}

const MAPA_STATUS: Record<string, StatusHistorico> = {
  APROVADO: "APROVADA",
  APROVADA: "APROVADA",
  APR: "APROVADA",
  REPROVADO: "REPROVADA",
  REPROVADA: "REPROVADA",
  REP: "REPROVADA",
  RPF: "REPROVADA",
  RMF: "REPROVADA",
  CURSANDO: "CURSANDO",
  MATRICULADO: "CURSANDO",
  MATRICULA: "CURSANDO",
  "MATRÍCULA": "CURSANDO",
  PENDENTE: "PENDENTE",
  "S/APROVEITAMENTO": "REPROVADA",
  "EQUIVALÊNCIA": "APROVADA",
  "EQUIVALENCIA": "APROVADA",
  EQUIVALENTE: "APROVADA",
  DISPENSADO: "APROVADA",
  DISPENSA: "APROVADA",
};

const REGEX_CODIGO_INTERNO = /\b([A-Z]{2,7}[0-9]{2,6})\b/;
const REGEX_CABECALHO_PERIODO =
  /\b([12])\s*[°º]\s*Semestre\s*(?:de|\/)?\s*(20\d{2})\b/i;
const REGEX_PERIODO_CURTO = /\b(20\d{2})\s*[/.\-]\s*([12])\b/;
const REGEX_FREQ = /\b(\d{1,3})\s*%/;
const REGEX_NOTA_DECIMAL = /\b(10[.,]0{1,2}|[0-9][.,][0-9]{1,2})\b/g;

interface LinhaContexto {
  periodoCursado: string | null;
}

function normalizarPeriodo(ano: string, semestre: string): string {
  return `${ano}/${semestre}`;
}

function ehLinhaIgnoravel(raw: string): boolean {
  const linha = raw.trim();
  if (!linha) return true;
  if (/^(Página|Total\s+Cr[eé]ditos|Este documento|Gerado em|Carga Hor)/i.test(linha))
    return true;
  if (/^MINISTÉRIO|UNIVERSIDADE|HISTÓRICO|Reitoria|Diretoria|B\.\s+Santa|Impresso/i.test(linha))
    return true;
  if (/^--\s+\d+\s+of\s+\d+\s+--$/.test(linha)) return true;
  return false;
}

function detectarStatus(linha: string): { bruto: string; status: StatusHistorico } | null {
  for (const chave of Object.keys(MAPA_STATUS)) {
    const re = new RegExp(`\\b${chave.replace(/\//g, "\\/")}\\b`, "i");
    if (re.test(linha)) {
      const m = linha.match(re);
      return {
        bruto: m?.[0]?.toUpperCase() ?? chave,
        status: MAPA_STATUS[chave]!,
      };
    }
  }
  return null;
}

function extrairCargaENotaUfu(
  linha: string,
  codigo: string,
): { cargaHoraria: number | null; nota: number | null; frequencia: number | null } {
  const idxCod = linha.indexOf(codigo);
  const antesDoCodigo = idxCod >= 0 ? linha.slice(0, idxCod) : linha;
  const m = antesDoCodigo.match(
    /\b(\d{1,3})\s+(\d{1,3}|\*{2,4})\s+(\d{1,3})\s+(\d{1,3})\s*$/,
  );
  if (m) {
    const ch = Number(m[1]);
    const notaStr = m[2]!;
    const faltas = Number(m[3]);
    const chMin = Number(m[4]);
    let nota: number | null = null;
    if (/^\d+$/.test(notaStr)) {
      const n = Number(notaStr);
      if (n >= 0 && n <= 100) nota = n;
    }
    let frequencia: number | null = null;
    if (chMin > 0 && faltas >= 0 && faltas <= chMin) {
      frequencia = Math.max(0, Math.min(100, Math.round(((chMin - faltas) / chMin) * 100)));
    }
    return { cargaHoraria: ch || null, nota, frequencia };
  }
  return { cargaHoraria: null, nota: null, frequencia: null };
}

function extrairFormatoGenerico(linha: string): {
  cargaHoraria: number | null;
  nota: number | null;
  frequencia: number | null;
} {
  const matchCarga = linha.match(/\b(\d{1,3})\s*h\b/i);
  const cargaHoraria = matchCarga ? Number(matchCarga[1]) : null;

  const matchFreq = linha.match(REGEX_FREQ);
  const frequencia = matchFreq
    ? Math.min(100, Math.max(0, Number(matchFreq[1])))
    : null;

  let lida: number | null = null;
  const candidatos = [...linha.matchAll(REGEX_NOTA_DECIMAL)];
  for (const m of candidatos) {
    const val = Number(m[1]!.replace(",", "."));
    if (val >= 0 && val <= 10) {
      lida = val;
      break;
    }
  }
  if (
    (cargaHoraria !== null && lida === cargaHoraria) ||
    (frequencia !== null && lida === frequencia)
  ) {
    lida = null;
  }
  const nota = lida === null ? null : Math.round(lida * 1000) / 100;
  return { cargaHoraria, nota, frequencia };
}

function extrairNomeUfu(linha: string, codigo: string, statusBruto: string | null): string | null {
  let nome = linha;
  if (statusBruto) {
    const idx = nome.toUpperCase().indexOf(statusBruto.toUpperCase());
    if (idx > 0) nome = nome.slice(0, idx);
  }
  nome = nome.replace(/\s+/g, " ").trim();
  nome = nome.replace(codigo, "").trim();
  return nome || null;
}

function extrairNomeGenerico(linha: string, codigo: string, statusBruto: string | null): string | null {
  const tokens = linha.split(/\s+/);
  const idxCodigo = tokens.findIndex((t) => t.toUpperCase() === codigo);
  if (idxCodigo === -1) return null;
  const idxsMetrico: number[] = [];
  tokens.forEach((t, i) => {
    if (i <= idxCodigo) return;
    if (/^\d{1,3}h$/i.test(t)) idxsMetrico.push(i);
    else if (REGEX_FREQ.test(t)) idxsMetrico.push(i);
    else if (REGEX_PERIODO_CURTO.test(t)) idxsMetrico.push(i);
    else if (statusBruto && t.toUpperCase().replace(/[.,;]/g, "") === statusBruto) {
      idxsMetrico.push(i);
    }
  });
  const fim = idxsMetrico.length ? Math.min(...idxsMetrico) : tokens.length;
  const nome = tokens.slice(idxCodigo + 1, fim).join(" ").trim();
  return nome || null;
}

export function parseLinhaHistorico(
  raw: string,
  ctx: LinhaContexto = { periodoCursado: null },
): LinhaHistoricoParseada | null {
  if (ehLinhaIgnoravel(raw)) return null;
  const linha = raw.replace(/\t+/g, " ").trim();

  const matchCod = linha.match(REGEX_CODIGO_INTERNO);
  if (!matchCod) return null;
  const codigo = matchCod[1]!.toUpperCase();

  const idxCod = linha.indexOf(codigo);
  const ehUfu = idxCod > linha.length * 0.5;

  const det = detectarStatus(linha);
  const statusBruto = det?.bruto ?? null;
  const status = det?.status ?? null;

  let periodoCursado: string | null = ctx.periodoCursado;
  const matchPeriodo = linha.match(REGEX_PERIODO_CURTO);
  if (matchPeriodo) {
    periodoCursado = normalizarPeriodo(matchPeriodo[1]!, matchPeriodo[2]!);
  }

  if (ehUfu) {
    const m = extrairCargaENotaUfu(linha, codigo);
    const nome = extrairNomeUfu(linha, codigo, statusBruto);
    return {
      bruto: linha,
      codigo,
      nome,
      cargaHoraria: m.cargaHoraria,
      status,
      statusBruto,
      nota: m.nota,
      frequencia: m.frequencia,
      periodoCursado,
    };
  }

  const m = extrairFormatoGenerico(linha);
  const nome = extrairNomeGenerico(linha, codigo, statusBruto);
  return {
    bruto: linha,
    codigo,
    nome,
    cargaHoraria: m.cargaHoraria,
    status,
    statusBruto,
    nota: m.nota,
    frequencia: m.frequencia,
    periodoCursado,
  };
}

function juntarLinhasQuebradas(linhas: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i]!;
    const m = linha.trim().match(/^([A-Z]{2,7}[0-9]{2,6})$/);
    if (m && out.length > 0) {
      out[out.length - 1] = `${out[out.length - 1]} ${linha.trim()}`;
    } else {
      out.push(linha);
    }
  }
  return out;
}

const REGEX_LINHA_CRA = /^(\d{4})\s+([12])\s*°?\s*Semestre\s+(.+)$/;
const REGEX_CRA_MGA_FINAL = /\s+\d{1,3},\d{3}\s+\d{1,3},\d{3}\s*$/;
const REGEX_CODIGO_CRA = /\b[A-Z]{2,7}\d{2,6}[A-Z]?\b/g;

function ehHistoricoVisualUfu(texto: string): boolean {
  const temCra = /C[áa]lculo do CRA/i.test(texto);
  const temLegendaCor =
    /Disciplinas\s*-\s*Matriculado/i.test(texto) &&
    /Disciplinas\s*-\s*Aprovado/i.test(texto);
  const temCargaTP = /T\s*-\s*Carga Hor[áa]ria Te[óo]rica/i.test(texto);
  return temCra && (temLegendaCor || temCargaTP);
}

interface OcorrenciaCra {
  ordem: number;
  periodo: string;
  concluido: boolean;
}

function parseCalculoCra(texto: string): LinhaHistoricoParseada[] {
  const linhas = texto.split(/\r?\n/);
  const inicio = linhas.findIndex((l) => /C[áa]lculo do CRA/i.test(l));
  const escopo = inicio >= 0 ? linhas.slice(inicio) : linhas;

  const porCodigo = new Map<string, OcorrenciaCra[]>();

  for (const raw of escopo) {
    const m = raw.trim().match(REGEX_LINHA_CRA);
    if (!m) continue;
    const ano = Number(m[1]);
    const semestre = Number(m[2]);
    // CRA e MGA no fim da linha indicam semestre concluído, e sem eles o semestre está em andamento.
    const concluido = REGEX_CRA_MGA_FINAL.test(m[3]!);
    const resto = m[3]!.replace(REGEX_CRA_MGA_FINAL, "");
    const periodo = `${ano}/${semestre}`;
    const ordem = ano * 2 + (semestre - 1);
    const codigos = resto.match(REGEX_CODIGO_CRA) ?? [];
    for (const bruto of codigos) {
      const codigo = bruto.toUpperCase();
      const arr = porCodigo.get(codigo) ?? [];
      arr.push({ ordem, periodo, concluido });
      porCodigo.set(codigo, arr);
    }
  }

  const itens: LinhaHistoricoParseada[] = [];
  for (const [codigo, ocs] of porCodigo) {
    ocs.sort((a, b) => a.ordem - b.ordem);
    const emAndamento = ocs.find((o) => !o.concluido);
    const referencia = emAndamento ?? ocs[ocs.length - 1]!;
    const status: StatusHistorico = emAndamento ? "CURSANDO" : "APROVADA";
    itens.push({
      bruto: `Cálculo do CRA · ${codigo} (${ocs.map((o) => o.periodo).join(", ")})`,
      codigo,
      nome: null,
      cargaHoraria: null,
      status,
      statusBruto: status === "CURSANDO" ? "MATRICULADO" : "APROVADO",
      nota: null,
      frequencia: null,
      periodoCursado: referencia.periodo,
    });
  }
  return itens;
}

export function parseTextoHistorico(texto: string): LinhaHistoricoParseada[] {
  if (ehHistoricoVisualUfu(texto)) {
    const viaCra = parseCalculoCra(texto);
    if (viaCra.length > 0) return viaCra;
  }

  const linhasRaw = texto.split(/\r?\n/);
  const linhas = juntarLinhasQuebradas(linhasRaw);
  const itens: LinhaHistoricoParseada[] = [];
  const codigosVistos = new Set<string>();
  const ctx: LinhaContexto = { periodoCursado: null };

  for (const raw of linhas) {
    const matchCab = raw.match(REGEX_CABECALHO_PERIODO);
    if (matchCab) {
      ctx.periodoCursado = normalizarPeriodo(matchCab[2]!, matchCab[1]!);
      continue;
    }
    const parsed = parseLinhaHistorico(raw, ctx);
    if (!parsed) continue;
    if (codigosVistos.has(parsed.codigo)) {
      const idx = itens.findIndex((i) => i.codigo === parsed.codigo);
      if (
        idx >= 0 &&
        itens[idx]!.status !== "APROVADA" &&
        parsed.status === "APROVADA"
      ) {
        itens[idx] = parsed;
      }
      continue;
    }
    codigosVistos.add(parsed.codigo);
    itens.push(parsed);
  }
  return itens;
}
