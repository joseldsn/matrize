import type { ItemPdf, PaginaPdf } from "@/lib/pdf/extrair-itens";
import { RegraDeNegocio } from "@/lib/erros";

import { centro, dataBr, juntar, linhasDaPagina, numeroBr, pareceValidavel, pareceVisual, REGEX_CODIGO, type LinhaPdf } from "./leitura";
import type { HistoricoValidavel, IndicesPeriodo, SituacaoTentativa, Tentativa } from "./tipos";

type Coluna = "creditos" | "cargaHoraria" | "nota" | "faltas" | "aulas" | "situacao" | "origem";

const CABECALHOS: [Coluna, RegExp][] = [
  ["creditos", /^Créditos$/],
  ["cargaHoraria", /^CH$/],
  ["nota", /^Nota$/],
  ["faltas", /^Faltas$/],
  ["aulas", /^Aulas$/],
  ["situacao", /^Situação$/],
  ["origem", /^I\.E\.S\./],
];

const LIMITE_CODIGO = 72;
/** A continuação de um nome ou de uma situação quebrados fica 8 pontos abaixo, e a próxima disciplina, 10. */
const CONTINUACAO = { min: 4, max: 12 };

const SEMESTRE = /^([12])\s*[°º]\s*Semestre de (\d{4})$/;
const TOTAL = /^Total Créditos\/Carga Horária no Período/;

interface Colunas {
  centros: Map<Coluna, number>;
  fimDoNome: number;
}

function colunasDaPagina(itens: readonly ItemPdf[]): Colunas | null {
  const centros = new Map<Coluna, number>();
  for (const item of itens) {
    const s = item.str.trim();
    for (const [coluna, regex] of CABECALHOS) {
      if (!centros.has(coluna) && regex.test(s)) centros.set(coluna, centro(item));
    }
  }
  if (!centros.has("cargaHoraria") || !centros.has("nota") || !centros.has("situacao")) return null;
  const creditos = itens.find((i) => /^Créditos$/.test(i.str.trim()));
  return { centros, fimDoNome: creditos ? creditos.x : centros.get("cargaHoraria")! - 30 };
}

function colunaMaisProxima(colunas: Colunas, item: ItemPdf): Coluna {
  let melhor: Coluna = "situacao";
  let distancia = Infinity;
  for (const [coluna, c] of colunas.centros) {
    const d = Math.abs(c - centro(item));
    if (d < distancia) [melhor, distancia] = [coluna, d];
  }
  return melhor;
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function situacaoDaTentativa(lida: string): SituacaoTentativa {
  const s = semAcento(lida).replace(/\s+/g, " ").trim();
  if (/^(s\/ ?aproveitamento|sem aproveitamento|reprovad)/.test(s)) return "REPROVADA";
  if (/^(aprovad|equivalencia|aproveitamento|dispensad|isen(cao|t[oa]))/.test(s)) return "APROVADA";
  if (/^(matricula|cursando|em curso|matriculad)/.test(s)) return "CURSANDO";
  return "OUTRA";
}

const inteiro = (texto: string | undefined) => {
  const n = numeroBr(texto);
  return n === null ? null : Math.round(n);
};

function ehLinhaDeDisciplina(linha: LinhaPdf): boolean {
  const primeiro = linha.itens[0];
  return Boolean(primeiro && primeiro.x < LIMITE_CODIGO && REGEX_CODIGO.test(primeiro.str.trim()));
}

function lerTentativa(
  linha: LinhaPdf,
  continuacao: LinhaPdf | null,
  colunas: Colunas,
  periodo: string,
): Tentativa {
  const [codigoItem, ...resto] = linha.itens;
  const nome: ItemPdf[] = [];
  const valores = new Map<Coluna, ItemPdf[]>();
  const guardar = (coluna: Coluna, item: ItemPdf) => valores.set(coluna, [...(valores.get(coluna) ?? []), item]);
  for (const item of resto) {
    if (item.x >= LIMITE_CODIGO && centro(item) < colunas.fimDoNome) nome.push(item);
    else guardar(colunaMaisProxima(colunas, item), item);
  }
  const nomeContinua: ItemPdf[] = [];
  const situacaoContinua: ItemPdf[] = [];
  for (const item of continuacao?.itens ?? []) {
    if (item.x >= LIMITE_CODIGO && centro(item) < colunas.fimDoNome) nomeContinua.push(item);
    else if (colunaMaisProxima(colunas, item) === "situacao") situacaoContinua.push(item);
  }
  const texto = (coluna: Coluna) => juntar(valores.get(coluna) ?? []) || undefined;
  const situacaoLida = [texto("situacao"), juntar(situacaoContinua)].filter(Boolean).join(" ");
  return {
    periodo,
    codigo: codigoItem!.str.trim(),
    nome: [juntar(nome), juntar(nomeContinua)].filter(Boolean).join(" "),
    situacaoLida,
    situacao: situacaoDaTentativa(situacaoLida),
    cargaHoraria: inteiro(texto("cargaHoraria")),
    nota: numeroBr(texto("nota")),
    faltas: inteiro(texto("faltas")),
    aulas: inteiro(texto("aulas")),
    origem: texto("origem") ?? null,
  };
}

function lerTotal(linha: LinhaPdf, periodo: string): IndicesPeriodo {
  const m = linha.texto.match(/Período:\s*((?:[\d.]+\s*)*)MGA:\s*([\d.,]+)?\s*CRA:\s*([\d.,]+)?/);
  return {
    periodo,
    cargaHoraria: inteiro(m?.[1]?.trim().split(/\s+/).pop()),
    mga: numeroBr(m?.[2]),
    cra: numeroBr(m?.[3]),
  };
}

export function textoDasPaginas(paginas: readonly PaginaPdf[]): string {
  return paginas.map((p) => linhasDaPagina(p.itens).map((l) => l.texto).join("\n")).join("\n");
}

export function lerHistoricoValidavel(paginas: readonly PaginaPdf[]): HistoricoValidavel {
  const texto = textoDasPaginas(paginas);
  if (!pareceValidavel(texto)) {
    throw new RegraDeNegocio(
      pareceVisual(texto)
        ? "Este é o Histórico Visual. Envie-o no outro campo."
        : "Este arquivo não é o Histórico Validável da UFU.",
      "validavel",
    );
  }

  const tentativas: Tentativa[] = [];
  const periodos: IndicesPeriodo[] = [];
  let colunas: Colunas | null = null;
  let periodo: string | null = null;
  for (const pagina of paginas) {
    colunas = colunasDaPagina(pagina.itens) ?? colunas;
    const linhas = linhasDaPagina(pagina.itens);
    for (let i = 0; i < linhas.length; i++) {
      const linha = linhas[i]!;
      const semestre = linha.texto.match(SEMESTRE);
      if (semestre) {
        periodo = `${semestre[2]}/${semestre[1]}`;
        continue;
      }
      if (TOTAL.test(linha.texto)) {
        if (periodo) periodos.push(lerTotal(linha, periodo));
        continue;
      }
      if (!ehLinhaDeDisciplina(linha) || !colunas || !periodo) continue;
      const proxima = linhas[i + 1];
      const distancia = proxima ? linha.y - proxima.y : Infinity;
      const continua =
        proxima &&
        distancia >= CONTINUACAO.min &&
        distancia <= CONTINUACAO.max &&
        !ehLinhaDeDisciplina(proxima) &&
        !SEMESTRE.test(proxima.texto) &&
        !TOTAL.test(proxima.texto)
          ? proxima
          : null;
      tentativas.push(lerTentativa(linha, continua, colunas, periodo));
      if (continua) i++;
    }
  }
  if (tentativas.length === 0) {
    throw new RegraDeNegocio("Não achamos disciplinas neste Histórico Validável.", "validavel");
  }

  const nomeLinha = texto.match(/^Nome:\s*(\S+)\s+-\s+(.+)$/m);
  const matricula = nomeLinha?.[1] ?? texto.match(/^Matrícula\s*:\s*(\S+)/m)?.[1] ?? null;
  const nome = nomeLinha?.[2] ?? texto.match(/^Nome\s*:\s*(.+)$/m)?.[1] ?? null;
  const curso = texto.match(/^Curso:\s*([0-9A-Z]+)\s+-\s+(.+)$/m);
  const ingresso = texto.match(/Ano:\s*(\d{4})\s*-?\s*([12])\s*[°º]?\s*Semestre/);
  const emissao = texto.match(/Gerado em:\s*(\d{2}\/\d{2}\/\d{4})(?:\s*-\s*Válido até:\s*(\d{2}\/\d{2}\/\d{4}))?/);
  const geral = texto.match(/MGA Geral:\s*([\d.,]+)\s*CRA Geral:\s*([\d.,]+)/);
  const total = texto.match(/Carga Horária Total\s*:\s*([\d.]+)\s+([\d.]+|-)/);
  return {
    tipo: "validavel",
    matricula,
    nome: nome?.trim() ?? null,
    curso: curso ? { codigo: curso[1]!, nome: curso[2]!.trim() } : null,
    curriculo: texto.match(/Versão\s+(\d{4}-\d)/)?.[1] ?? null,
    ingresso: ingresso ? { ano: Number(ingresso[1]), semestre: Number(ingresso[2]) } : null,
    emitidoEm: dataBr(emissao?.[1]),
    validoAte: dataBr(emissao?.[2]),
    cra: numeroBr(geral?.[2]),
    mga: numeroBr(geral?.[1]),
    situacaoAluno: texto.match(/Situação do Aluno:\s*(.+)$/m)?.[1]?.trim() ?? null,
    cargaHoraria: total ? { exigida: inteiro(total[1]), integralizada: inteiro(total[2]) } : null,
    periodos,
    tentativas,
  };
}
