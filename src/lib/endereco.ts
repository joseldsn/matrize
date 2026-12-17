export function enderecoCom(
  caminho: string,
  atuais: Record<string, string | undefined>,
  troca: Record<string, string | null | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [chave, valor] of Object.entries(atuais)) if (valor) params.set(chave, valor);
  for (const [chave, valor] of Object.entries(troca)) {
    if (valor) params.set(chave, valor);
    else params.delete(chave);
  }
  const qs = params.toString();
  return qs ? `${caminho}?${qs}` : caminho;
}
