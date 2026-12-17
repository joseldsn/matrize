// Deixa até `maximo` tarefas rodarem juntas no processo, e as outras esperam na ordem de chegada.
// Serve ao trabalho de CPU que roda na thread das requisições, como a leitura de PDF.
export type Limitador = <T>(tarefa: () => Promise<T>) => Promise<T>;

export function criarLimitador(maximo: number): Limitador {
  if (!Number.isInteger(maximo) || maximo < 1)
    throw new Error(`Limitador com máximo inválido: ${maximo}.`);
  let ativas = 0;
  const fila: Array<() => void> = [];

  return async function executar<T>(tarefa: () => Promise<T>): Promise<T> {
    if (ativas < maximo) ativas++;
    // A vaga passa direto de quem sai para quem espera, para que uma tarefa nova não a tome nesse meio
    // tempo e passe do máximo.
    else await new Promise<void>((vez) => fila.push(vez));
    try {
      return await tarefa();
    } finally {
      const proxima = fila.shift();
      if (proxima) proxima();
      else ativas--;
    }
  };
}

export function inteiroDoAmbiente(valor: string | undefined, padrao: number): number {
  const n = Number(valor?.trim() || padrao);
  return Number.isInteger(n) && n >= 1 ? n : padrao;
}
