export const INTERVALO_LINK_SEGUNDOS = 60;

export function segundosParaOutroLink(ultimoPedido: Date | null | undefined, agora: Date = new Date()): number {
  if (!ultimoPedido) return 0;
  const passados = (agora.getTime() - ultimoPedido.getTime()) / 1000;
  if (passados >= INTERVALO_LINK_SEGUNDOS) return 0;
  return Math.min(INTERVALO_LINK_SEGUNDOS, Math.ceil(INTERVALO_LINK_SEGUNDOS - passados));
}
