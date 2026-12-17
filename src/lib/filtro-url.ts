export type FiltrosUrl = Record<string, string | null>;

export function valoresDaBusca<T extends FiltrosUrl>(busca: URLSearchParams, padrao: T): T {
  const valores: FiltrosUrl = { ...padrao };
  for (const chave of Object.keys(padrao)) {
    const valor = busca.get(chave);
    if (valor !== null) valores[chave] = valor;
  }
  return valores as T;
}

export function buscaCom(base: string, troca: Partial<FiltrosUrl>, padrao: FiltrosUrl = {}): string {
  const params = new URLSearchParams(base);
  for (const [chave, valor] of Object.entries(troca)) {
    if (!valor || valor === padrao[chave]) params.delete(chave);
    else params.set(chave, valor);
  }
  return params.toString();
}

const destinos = new Map<string, string>();
let pendentes = 0;

export function destinoPendente(caminho: string): string | undefined {
  return pendentes > 0 ? destinos.get(caminho) : undefined;
}

export function guardarDestino(caminho: string, busca: string) {
  destinos.set(caminho, busca);
}

export function segurarDestinos(): () => void {
  pendentes++;
  return () => {
    pendentes--;
    if (pendentes === 0) destinos.clear();
  };
}
