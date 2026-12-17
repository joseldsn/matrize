export const SEM_CODIGO = "(sem código)";

export function codigoDaExterna(codigo: string | null | undefined): string {
  return codigo?.trim() || SEM_CODIGO;
}

export function rotuloDaExterna(d: { codigo: string | null; nome: string }): string {
  return d.codigo?.trim() || `${d.nome} ${SEM_CODIGO}`;
}

export function codigosDoLadoExterno(ds: readonly { codigo: string | null; nome: string }[]): string {
  return ds.map(rotuloDaExterna).join(" + ");
}
