export const INTERVALO_MS = 100;
const ESPERA_SEM_RESPOSTA_MS = 2000;
const PASSO_MAXIMO = 16;

export type Resposta = readonly [inicio: number, fim: number];

export type Navegacao = { readonly inicio: number; readonly desde: number };

const FOLGA_DO_LINK_MS = 500;

export function navegacaoVigiada(marcada: number, ligou: number): Navegacao {
  return marcada ? { inicio: marcada, desde: marcada - 1 } : { inicio: ligou, desde: ligou - FOLGA_DO_LINK_MS };
}

export type Ritmo = { readonly passo: number; readonly pular: number };

export const RITMO_INICIAL: Ritmo = { passo: 1, pular: 0 };

export function fimDaResposta(respostas: readonly Resposta[], desde: number): number {
  let fim = 0;
  for (const [inicio, f] of respostas) if (inicio >= desde && f > fim) fim = f;
  return fim;
}

export function voltaDaVigia(
  agora: number,
  navegacao: Navegacao,
  respostas: readonly Resposta[],
  ritmo: Ritmo,
): { cutucar: boolean; ritmo: Ritmo } {
  const fim = fimDaResposta(respostas, navegacao.desde);
  const esperando = fim ? agora - fim < INTERVALO_MS : agora - navegacao.inicio < ESPERA_SEM_RESPOSTA_MS;
  if (esperando) return { cutucar: false, ritmo };
  if (ritmo.pular > 0) return { cutucar: false, ritmo: { ...ritmo, pular: ritmo.pular - 1 } };
  return { cutucar: true, ritmo: { passo: Math.min(ritmo.passo * 2, PASSO_MAXIMO), pular: ritmo.passo - 1 } };
}
