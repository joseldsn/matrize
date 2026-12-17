// O Histórico Visual é lido pelo texto corrido, porque a página é girada e as posições não seguem a
// ordem de leitura. A situação de cada disciplina só aparece pela cor, então do texto servem o
// cabeçalho e o "Cálculo do CRA", usados para conferir o Validável.
import { RegraDeNegocio } from "@/lib/erros";

import { dataBr, numeroBr, pareceValidavel, pareceVisual, REGEX_CODIGO } from "./leitura";
import type { HistoricoVisual, SemestreVisual } from "./tipos";

const SEMESTRE = /^(\d{4})\s+([12])\s*[°º]\s*Semestre\b\s*(.*)$/;
const NUMERO = /^\d{1,3}(\.\d{3})*,\d+$/;

function lerCalculoDoCra(texto: string): SemestreVisual[] {
  const inicio = texto.search(/Cálculo do CRA/);
  if (inicio < 0) return [];
  const semestres: SemestreVisual[] = [];
  for (const bruta of texto.slice(inicio).split(/\r?\n/).slice(1)) {
    const linha = bruta.trim();
    if (!linha || /^Ano\s+Período/.test(linha)) continue;
    if (/^CRA Geral/.test(linha)) break;
    const m = linha.match(SEMESTRE);
    const tokens = (m ? m[3]! : linha).split(/\s+/).filter(Boolean);
    if (!m && !tokens.every((t) => REGEX_CODIGO.test(t) || NUMERO.test(t))) continue;
    if (m) semestres.push({ periodo: `${m[1]}/${m[2]}`, codigos: [], cra: null, mga: null });
    const atual = semestres[semestres.length - 1];
    if (!atual) continue;
    const numeros: number[] = [];
    for (const t of tokens) {
      if (REGEX_CODIGO.test(t)) atual.codigos.push(t);
      else if (NUMERO.test(t)) numeros.push(numeroBr(t)!);
    }
    if (numeros.length >= 2) [atual.cra, atual.mga] = [numeros[0]!, numeros[1]!];
  }
  return semestres;
}

export function lerHistoricoVisual(texto: string): HistoricoVisual {
  if (!pareceVisual(texto)) {
    throw new RegraDeNegocio(
      pareceValidavel(texto)
        ? "Este é o Histórico Validável. Envie-o no outro campo."
        : "Este arquivo não é o Histórico Visual da UFU.",
      "visual",
    );
  }
  const semestres = lerCalculoDoCra(texto);
  if (semestres.length === 0) {
    throw new RegraDeNegocio("Não achamos o Cálculo do CRA neste Histórico Visual.", "visual");
  }
  const aluno = texto.match(/Aluno:\s*(\S+)\s+-\s+(.+?)(?:\s+CPF:|\s*$)/m);
  const curso = texto.match(/^Curso:\s*([0-9A-Z]+)\s+-\s+(.+)$/m);
  const ingresso = texto.match(/Ano de Ingresso:\s*(\d{4})\s*\/\s*([12])\s*[°º]?\s*Semestre/);
  const geral = texto.match(/CRA Geral\s+MGA Geral\s+([\d.,]+)\s+([\d.,]+)/);
  const impressao =
    texto.match(/(\d{2}\/\d{2}\/\d{4})\s+Data Impressão/) ?? texto.match(/Data Impressão:\s*(\d{2}\/\d{2}\/\d{4})/);
  return {
    tipo: "visual",
    matricula: aluno?.[1] ?? null,
    nome: aluno?.[2]?.trim() ?? null,
    curso: curso ? { codigo: curso[1]!, nome: curso[2]!.trim() } : null,
    curriculo: texto.match(/Versão do Currículo:\s*(\d{4}-\d)/)?.[1] ?? null,
    ingresso: ingresso ? { ano: Number(ingresso[1]), semestre: Number(ingresso[2]) } : null,
    emitidoEm: dataBr(impressao?.[1]),
    cra: numeroBr(geral?.[1]),
    mga: numeroBr(geral?.[2]),
    semestres,
  };
}
