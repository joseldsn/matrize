const LETRAS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITOS = "23456789";
const TODOS = LETRAS + DIGITOS;
export const TAMANHO_SENHA_GERADA = 12;

type Aleatorio = (quantos: number) => Uint32Array;

const aleatorioPadrao: Aleatorio = (quantos) => crypto.getRandomValues(new Uint32Array(quantos));

export function gerarSenha(aleatorio: Aleatorio = aleatorioPadrao): string {
  const n = aleatorio(TAMANHO_SENHA_GERADA + 2);
  const escolher = (fonte: string, i: number) => fonte[n[i]! % fonte.length]!;
  const caracteres = Array.from({ length: TAMANHO_SENHA_GERADA }, (_, i) => escolher(TODOS, i));
  const posLetra = n[TAMANHO_SENHA_GERADA]! % TAMANHO_SENHA_GERADA;
  let posDigito = n[TAMANHO_SENHA_GERADA + 1]! % TAMANHO_SENHA_GERADA;
  if (posDigito === posLetra) posDigito = (posDigito + 1) % TAMANHO_SENHA_GERADA;
  if (!/[a-zA-Z]/.test(caracteres.join(""))) caracteres[posLetra] = escolher(LETRAS, posLetra);
  if (!/\d/.test(caracteres.join(""))) caracteres[posDigito] = escolher(DIGITOS, posDigito);
  return caracteres.join("");
}
