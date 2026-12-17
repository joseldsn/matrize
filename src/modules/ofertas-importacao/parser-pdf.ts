/**
 * Parser do relatório 11.02.03.99.02 (Oferta de Disciplinas UFU, por Curso), o "Matriculados AAAA-S".
 *
 * O PDF chega girado 90° no pdfjs, então `x` é a linha impressa e `y` é a coluna. Cada página tem de 1
 * a 5 cartões, um por turma, com código e nome, docentes, unidade, cargas, turma e vagas e, por fim,
 * de 0 a N linhas de horário. "Téorica" é erro do próprio relatório, e as regexes toleram. Quando o
 * último cartão não cabe, os horários dele continuam no topo da página seguinte, antes da primeira
 * âncora. "Vagas Ocupadas" é o número de matriculados, e o relatório não lista os alunos.
 */
import { DiaSemana } from "@prisma/client";

import type { ItemPdf, PaginaPdf } from "@/lib/pdf/extrair-itens";

export interface HorarioParseado {
  diaSemana: DiaSemana;
  horaInicio: string;
  horaFim: string;
  tipo: "TEORICA" | "PRATICA" | null;
  sala: string | null;
}

export interface OfertaParseada {
  codigo: string;
  nome: string;
  docentes: string | null;
  unidade: string | null;
  chTotal: number | null;
  chTeorica: number | null;
  chPratica: number | null;
  periodoIdeal: number | null;
  estruturaCurricular: string | null;
  turma: string | null;
  ano: number | null;
  semestre: number | null;
  vagas: number | null;
  vagasOcupadas: number | null;
  situacao: string | null;
  escopo: string | null;
  horarios: HorarioParseado[];
  horariosMesclados: boolean;
  pagina: number;
  avisos: string[];
}

export interface CabecalhoOfertas {
  cursoCodigo: string | null;
  cursoNome: string | null;
  campus: string | null;
  dataRelatorio: string | null;
  ano: number | null;
  semestre: number | null;
}

export interface ResultadoParseOfertas {
  ofertas: OfertaParseada[];
  avisos: string[];
}

const RE_ANCORA = /^([A-Z]{2,7}\d{2,6}[A-Z]?)\s*-\s*(.+)$/;

const RE_LABEL = new RegExp(
  "^(Unidade Acad[êe]mica|CH Total|CH T[eé][oó]rica|CH Pr[áa]tica|" +
    "Per[íi]odo Ideal|Estrutura Curricular|Turma|Per[íi]odo|Vagas Ocupadas|" +
    "Vagas|Situa[çc][ãa]o|Escopo|Docentes|Hor[áa]rios|CH Ofertada|Sala|" +
    "Capacidade|Curso|Data|Hora|N[íi]vel|Modalidade|Campus)\\s*:\\.?\\s*(.*)$",
);

const RE_HORA_TIPO =
  /(\d{1,2}):(\d{2}):\d{2}\s*às\s*(\d{1,2}):(\d{2}):\d{2}(?:\s*-\s*(T[eé][oó]rica|Pr[áa]tica))?/i;

const RE_DIA = /^(segunda|terca|quarta|quinta|sexta|sabado|domingo)/;

const RE_PERIODO_LETIVO = /([12])\s*[°º]?\s*Semestre\s*(?:de|-)?\s*(\d{4})/i;

const RE_META_PREFIXO = /^(UNIVERSIDADE|P[áa]gina\s+\d+|\d{2}\.\d{2}\.\d{2})/i;
const META_LABELS = new Set(["curso", "data", "hora", "nivel", "modalidade", "campus"]);

const TOL_LINHA_X = 2.5;

const DIA_POR_NOME: Record<string, DiaSemana> = {
  segunda: DiaSemana.SEGUNDA,
  terca: DiaSemana.TERCA,
  quarta: DiaSemana.QUARTA,
  quinta: DiaSemana.QUINTA,
  sexta: DiaSemana.SEXTA,
  sabado: DiaSemana.SABADO,
};

function semAcentos(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function chaveLabel(label: string): string {
  const k = semAcentos(label).toLowerCase();
  if (k === "ch teorica") return "ch teorica";
  return k;
}

interface LinhaImpressa {
  x: number;
  itens: ItemPdf[];
}

export function agruparLinhas(itens: ItemPdf[]): LinhaImpressa[] {
  const ordenados = [...itens]
    .filter((i) => i.str.trim().length > 0)
    .sort((a, b) => a.x - b.x || a.y - b.y);
  const linhas: LinhaImpressa[] = [];
  for (const item of ordenados) {
    const atual = linhas[linhas.length - 1];
    if (atual && item.x - atual.x <= TOL_LINHA_X) {
      atual.itens.push(item);
    } else {
      linhas.push({ x: item.x, itens: [item] });
    }
  }
  for (const l of linhas) l.itens.sort((a, b) => a.y - b.y);
  return linhas;
}

interface ParLabelValor {
  chave: string;
  valor: string;
}

interface LinhaParseada {
  prefixo: string;
  pares: ParLabelValor[];
}

function parsearLinha(linha: LinhaImpressa): LinhaParseada {
  const prefixoFrags: string[] = [];
  const pares: ParLabelValor[] = [];
  let atual: ParLabelValor | null = null;

  for (const item of linha.itens) {
    const s = item.str.trim();
    if (!s) continue;
    const m = s.match(RE_LABEL);
    if (m) {
      atual = { chave: chaveLabel(m[1]!), valor: m[2]?.trim() ?? "" };
      pares.push(atual);
    } else if (atual) {
      atual.valor = atual.valor ? `${atual.valor} ${s}` : s;
    } else {
      prefixoFrags.push(s);
    }
  }
  return { prefixo: prefixoFrags.join(" ").replace(/\s+/g, " ").trim(), pares };
}

function valorDe(pares: ParLabelValor[], chave: string): string | null {
  const p = pares.find((par) => par.chave === chave);
  const v = p?.valor.trim();
  return v ? v : null;
}

function numeroDe(pares: ParLabelValor[], chave: string): number | null {
  const v = valorDe(pares, chave);
  const m = v?.match(/\d+/);
  return m ? Number(m[0]) : null;
}

export function ehRelatorioOfertasUfu(paginas: PaginaPdf[]): boolean {
  const itens = paginas[0]?.itens ?? [];
  const temTitulo = itens.some((i) =>
    /Oferta de Disciplinas UFU\s*\(por Curso\)/i.test(i.str),
  );
  const temVagasOcupadas = itens.some((i) => /^Vagas Ocupadas:/.test(i.str.trim()));
  const temTurma = itens.some((i) => /^Turma:/.test(i.str.trim()));
  return temTitulo || (temVagasOcupadas && temTurma);
}

export function ehRelatorioOfertasTabular(paginas: PaginaPdf[]): boolean {
  const itens = paginas[0]?.itens ?? [];
  return itens.some((i) =>
    /Oferta de Disciplinas UFU com nomes de professores/i.test(i.str),
  );
}

export function parsearCabecalhoOfertas(paginas: PaginaPdf[]): CabecalhoOfertas {
  let cursoCodigo: string | null = null;
  let cursoNome: string | null = null;
  let campus: string | null = null;
  let dataRelatorio: string | null = null;

  for (const pagina of paginas) {
    for (const linha of agruparLinhas(pagina.itens)) {
      const { pares } = parsearLinha(linha);
      const curso = valorDe(pares, "curso");
      if (curso && !cursoCodigo) {
        const m = curso.match(/^([0-9A-Za-z]+)\s*-\s*(.+)$/);
        if (m) {
          cursoCodigo = m[1]!.toUpperCase();
          cursoNome = m[2]!.trim();
        }
      }
      const data = valorDe(pares, "data");
      if (data && !dataRelatorio) {
        const m = data.match(/\d{2}\/\d{2}\/\d{4}/);
        if (m) dataRelatorio = m[0];
      }
      const c = valorDe(pares, "campus");
      if (c && !campus) campus = c;
    }
    if (cursoCodigo && dataRelatorio && campus) break;
  }

  return { cursoCodigo, cursoNome, campus, dataRelatorio, ano: null, semestre: null };
}

interface CardBruto {
  codigo: string;
  nomeFrags: string[];
  docentes: string | null;
  unidade: string | null;
  chTotal: number | null;
  chTeorica: number | null;
  chPratica: number | null;
  periodoIdeal: number | null;
  estruturaCurricular: string | null;
  turma: string | null;
  ano: number | null;
  semestre: number | null;
  vagas: number | null;
  vagasOcupadas: number | null;
  situacao: string | null;
  escopo: string | null;
  horarios: HorarioParseado[];
  pagina: number;
  avisos: string[];
}

function novoCard(codigo: string, nome: string, pagina: number): CardBruto {
  return {
    codigo,
    nomeFrags: nome ? [nome] : [],
    docentes: null,
    unidade: null,
    chTotal: null,
    chTeorica: null,
    chPratica: null,
    periodoIdeal: null,
    estruturaCurricular: null,
    turma: null,
    ano: null,
    semestre: null,
    vagas: null,
    vagasOcupadas: null,
    situacao: null,
    escopo: null,
    horarios: [],
    pagina,
    avisos: [],
  };
}

function ehLinhaMeta(parseada: LinhaParseada): boolean {
  if (RE_META_PREFIXO.test(parseada.prefixo)) return true;
  const primeira = parseada.pares[0];
  if (!primeira) return false;
  return parseada.prefixo === "" && META_LABELS.has(primeira.chave);
}

function ehLinhaHorario(parseada: LinhaParseada): boolean {
  return parseada.pares.some(
    (p) => p.chave === "horarios" || p.chave === "ch ofertada" || p.chave === "capacidade",
  );
}

function parsearHorario(parseada: LinhaParseada, card: CardBruto): void {
  const diaTexto = valorDe(parseada.pares, "horarios");
  const sala = valorDe(parseada.pares, "sala");
  const textoCompleto = [
    parseada.prefixo,
    ...parseada.pares.map((p) => p.valor),
  ].join(" ");
  const mHora = textoCompleto.match(RE_HORA_TIPO);

  if (!diaTexto && !mHora) return;

  if (!diaTexto || !mHora) {
    card.avisos.push("Linha de horário incompleta no PDF; confira no relatório.");
    return;
  }

  const mDia = semAcentos(diaTexto).toLowerCase().match(RE_DIA);
  const dia = mDia ? DIA_POR_NOME[mDia[1]!] : undefined;
  if (!dia) {
    card.avisos.push(`Dia da semana não reconhecido: "${diaTexto.slice(0, 40)}".`);
    return;
  }

  const hi = `${mHora[1]!.padStart(2, "0")}:${mHora[2]}`;
  const hf = `${mHora[3]!.padStart(2, "0")}:${mHora[4]}`;
  if (hi >= hf) {
    card.avisos.push(`Horário inválido no PDF (${hi}–${hf}).`);
    return;
  }
  card.horarios.push({
    diaSemana: dia,
    horaInicio: hi,
    horaFim: hf,
    tipo: mHora[5] ? (/^pr/i.test(semAcentos(mHora[5])) ? "PRATICA" : "TEORICA") : null,
    sala,
  });
}

function aplicarAtributos(parseada: LinhaParseada, card: CardBruto): void {
  const { pares } = parseada;
  card.unidade = valorDe(pares, "unidade academica") ?? card.unidade;
  card.docentes = valorDe(pares, "docentes") ?? card.docentes;
  card.chTotal = numeroDe(pares, "ch total") ?? card.chTotal;
  card.chTeorica = numeroDe(pares, "ch teorica") ?? card.chTeorica;
  card.chPratica = numeroDe(pares, "ch pratica") ?? card.chPratica;
  card.periodoIdeal = numeroDe(pares, "periodo ideal") ?? card.periodoIdeal;
  card.estruturaCurricular =
    valorDe(pares, "estrutura curricular") ?? card.estruturaCurricular;
  card.turma = valorDe(pares, "turma") ?? card.turma;
  card.vagas = numeroDe(pares, "vagas") ?? card.vagas;
  card.vagasOcupadas = numeroDe(pares, "vagas ocupadas") ?? card.vagasOcupadas;
  card.situacao = valorDe(pares, "situacao") ?? card.situacao;
  card.escopo = valorDe(pares, "escopo") ?? card.escopo;

  const periodo = valorDe(pares, "periodo");
  if (periodo) {
    const m = periodo.match(RE_PERIODO_LETIVO);
    if (m) {
      card.semestre = Number(m[1]);
      card.ano = Number(m[2]);
    }
  }
}

/**
 * Janelas iguais (dia, início e fim) viram uma só, porque teórica e prática na mesma janela são a
 * mesma aula. Uma sobreposição parcial no mesmo dia é unida para não violar o conflito interno da
 * oferta, e janelas vizinhas (19:00–20:40 e 20:50–22:30) ficam como estão.
 */
export function dedupeMesclarHorarios(horarios: HorarioParseado[]): {
  horarios: HorarioParseado[];
  mesclado: boolean;
} {
  const porChave = new Map<string, HorarioParseado>();
  for (const h of horarios) {
    const chave = `${h.diaSemana}|${h.horaInicio}|${h.horaFim}`;
    if (!porChave.has(chave)) porChave.set(chave, { ...h });
  }
  const unicos = [...porChave.values()];

  let mesclado = false;
  let houveUniao = true;
  while (houveUniao) {
    houveUniao = false;
    for (let i = 0; i < unicos.length && !houveUniao; i++) {
      for (let j = i + 1; j < unicos.length && !houveUniao; j++) {
        const a = unicos[i]!;
        const b = unicos[j]!;
        const sobrepoe =
          a.diaSemana === b.diaSemana && a.horaFim > b.horaInicio && b.horaFim > a.horaInicio;
        if (sobrepoe) {
          a.horaInicio = a.horaInicio < b.horaInicio ? a.horaInicio : b.horaInicio;
          a.horaFim = a.horaFim > b.horaFim ? a.horaFim : b.horaFim;
          a.sala = a.sala ?? b.sala;
          unicos.splice(j, 1);
          mesclado = true;
          houveUniao = true;
        }
      }
    }
  }
  const dedupou = unicos.length !== horarios.length;
  return { horarios: unicos, mesclado: mesclado || dedupou };
}

function finalizarCard(card: CardBruto): OfertaParseada {
  const nome = card.nomeFrags.join(" ").replace(/\s+/g, " ").trim().slice(0, 255);
  const { horarios, mesclado } = dedupeMesclarHorarios(card.horarios);
  const avisos = [...card.avisos];
  if (!card.turma) avisos.push("Turma não identificada no card.");
  if (!nome) avisos.push("Nome da disciplina não identificado.");
  return {
    codigo: card.codigo,
    nome,
    docentes: card.docentes,
    unidade: card.unidade,
    chTotal: card.chTotal,
    chTeorica: card.chTeorica,
    chPratica: card.chPratica,
    periodoIdeal: card.periodoIdeal,
    estruturaCurricular: card.estruturaCurricular,
    turma: card.turma ? card.turma.toUpperCase() : null,
    ano: card.ano,
    semestre: card.semestre,
    vagas: card.vagas,
    vagasOcupadas: card.vagasOcupadas,
    situacao: card.situacao,
    escopo: card.escopo,
    horarios,
    horariosMesclados: mesclado,
    pagina: card.pagina,
    avisos,
  };
}

/** Um cartão ilegível volta com `avisos` e campos null para o revisor decidir, sem interromper a leitura. */
export function parsePdfOfertas(paginas: PaginaPdf[]): ResultadoParseOfertas {
  const cards: CardBruto[] = [];
  const avisosGlobais: string[] = [];
  let cardAberto: CardBruto | null = null;

  for (const { pagina, itens } of paginas) {
    for (const linha of agruparLinhas(itens)) {
      const parseada = parsearLinha(linha);
      if (ehLinhaMeta(parseada)) continue;

      const mAncora = parseada.prefixo.match(RE_ANCORA);
      if (mAncora && parseada.pares.some((p) => p.chave === "docentes")) {
        cardAberto = novoCard(mAncora[1]!.toUpperCase(), mAncora[2]!.trim(), pagina);
        cardAberto.docentes = valorDe(parseada.pares, "docentes");
        cards.push(cardAberto);
        continue;
      }
      if (mAncora) {
        cardAberto = novoCard(mAncora[1]!.toUpperCase(), mAncora[2]!.trim(), pagina);
        cardAberto.avisos.push("Cabeçalho do card em formato inesperado.");
        cards.push(cardAberto);
        continue;
      }

      if (!cardAberto) {
        if (parseada.prefixo || parseada.pares.length > 0) {
          avisosGlobais.push(
            `Conteúdo fora de card ignorado na página ${pagina}: "${(
              parseada.prefixo || parseada.pares[0]?.chave || ""
            ).slice(0, 60)}".`,
          );
        }
        continue;
      }

      if (ehLinhaHorario(parseada)) {
        parsearHorario(parseada, cardAberto);
      } else if (parseada.pares.length > 0) {
        aplicarAtributos(parseada, cardAberto);
      } else if (parseada.prefixo && !cardAberto.unidade) {
        cardAberto.nomeFrags.push(parseada.prefixo);
      }
    }
  }

  const porChave = new Map<string, CardBruto>();
  const deMatricula = (c: CardBruto) => /^matr[íi]cula$/i.test(c.situacao ?? "");
  for (const c of cards) {
    const chave = `${c.codigo}|${(c.turma ?? "").toUpperCase()}`;
    const anterior = porChave.get(chave);
    if (!anterior) {
      porChave.set(chave, c);
      continue;
    }
    const descartado = !deMatricula(anterior) && deMatricula(c) ? anterior : c;
    if (descartado === anterior) porChave.set(chave, c);
    const situacao = descartado.situacao ? `, situação ${descartado.situacao}` : "";
    avisosGlobais.push(
      `Card duplicado descartado: ${c.codigo} turma ${c.turma ?? "?"}${situacao}.`,
    );
  }

  const ofertas = [...porChave.values()].map(finalizarCard);

  const periodos = new Set(
    ofertas.filter((o) => o.ano && o.semestre).map((o) => `${o.ano}/${o.semestre}`),
  );
  if (periodos.size > 1) {
    avisosGlobais.push(
      `O PDF menciona mais de um semestre (${[...periodos].join(", ")}). Confira o ano/semestre antes de importar.`,
    );
  }

  return { ofertas, avisos: avisosGlobais };
}

export function detectarPeriodoDocumento(
  ofertas: OfertaParseada[],
): { ano: number; semestre: number } | null {
  const contagem = new Map<string, { ano: number; semestre: number; n: number }>();
  for (const o of ofertas) {
    if (!o.ano || !o.semestre) continue;
    const chave = `${o.ano}/${o.semestre}`;
    const atual = contagem.get(chave) ?? { ano: o.ano, semestre: o.semestre, n: 0 };
    atual.n++;
    contagem.set(chave, atual);
  }
  let melhor: { ano: number; semestre: number; n: number } | null = null;
  for (const c of contagem.values()) {
    if (!melhor || c.n > melhor.n) melhor = c;
  }
  return melhor ? { ano: melhor.ano, semestre: melhor.semestre } : null;
}
