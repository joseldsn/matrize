/**
 * Tira caracteres de controle e troca CRLF por LF. O PDF às vezes traz NUL (0x00), que o Postgres
 * recusa em colunas TEXT.
 */
export function limparTextoControle(s: string): string {
  let saida = "";
  for (const c of s) {
    const k = c.charCodeAt(0);
    if (k === 13) continue;
    if ((k < 32 && k !== 9 && k !== 10) || k === 127) continue;
    saida += c;
  }
  return saida;
}
