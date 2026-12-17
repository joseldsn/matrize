import { z } from "zod";

export interface CursoOpcao {
  id: string;
  rotulo: string;
}

export interface MatrizOpcao {
  id: string;
  nome: string;
  anoInicio: number;
}

const ANO_FORMATO = "Use o ano com 4 dígitos, como 2024.";

export const anoIngressoSchema = z
  .number({ invalid_type_error: ANO_FORMATO })
  .int(ANO_FORMATO)
  .min(1990, "Ano de ingresso inválido.")
  .max(2100, "Ano de ingresso inválido.")
  .nullable();

const SEMESTRE_FORMATO = "Escolha o 1º ou o 2º semestre.";

export const semestreIngressoSchema = z
  .number({ invalid_type_error: SEMESTRE_FORMATO })
  .int(SEMESTRE_FORMATO)
  .min(1, SEMESTRE_FORMATO)
  .max(2, SEMESTRE_FORMATO)
  .nullable();

export const OPCOES_SEMESTRE_INGRESSO = [
  { valor: "1", rotulo: "1º semestre" },
  { valor: "2", rotulo: "2º semestre" },
];

export function lerAno(texto: string): number | null {
  const t = texto.trim();
  return t ? Number(t) : null;
}

export function sugerirMatriz(
  matrizes: readonly { id: string; anoInicio: number }[],
  ano: number | null,
): string | null {
  if (matrizes.length === 0 || ano === null || !Number.isFinite(ano)) return null;
  const ordenadas = [...matrizes].sort((a, b) => a.anoInicio - b.anoInicio);
  let escolhida = ordenadas[0]!;
  for (const m of ordenadas) if (m.anoInicio <= ano) escolhida = m;
  return escolhida.id;
}

export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? nome;
}
