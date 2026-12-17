// O currículo vem do ano-semestre no nome da matriz ("BCC 2023-1"), e sem ele vale o nome da matriz.
// O travessão que às vezes vem do banco vira vírgula, porque a tela não usa travessão.

// Ano de quatro dígitos e semestre 1 ou 2, sem dígito colado dos dois lados ("2023-12" não serve).
const PADRAO_CURRICULO = /(?<!\d)(\d{4})-([12])(?!\d)/;

export function curriculoDaMatriz(nomeMatriz: string): string | null {
  const m = PADRAO_CURRICULO.exec(nomeMatriz);
  return m ? `${m[1]}-${m[2]}` : null;
}

function semTravessao(texto: string): string {
  return texto
    .replace(/\s*—\s*/g, ", ")
    .replace(/\s+–\s+/g, ", ")
    .trim();
}

export function rotuloCursoCurriculo(curso: string, nomeMatriz: string): string {
  const curriculo = curriculoDaMatriz(nomeMatriz);
  return `${semTravessao(curso)}, ${curriculo ? `currículo ${curriculo}` : semTravessao(nomeMatriz)}`;
}
