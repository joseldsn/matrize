export const LIMITES = {
  "login.conta": { maximo: 5, minutos: 15 },
  "login.ip": { maximo: 100, minutos: 15 },
  "cadastro.ip": { maximo: 100, minutos: 60 },
  "email.ip": { maximo: 10, minutos: 60 },
  "redefinir.ip": { maximo: 10, minutos: 15 },
  "senha-atual.conta": { maximo: 5, minutos: 15 },
  "pdf.conta": { maximo: 30, minutos: 60 },
} as const satisfies Record<string, { maximo: number; minutos: number }>;

export type TipoLimite = keyof typeof LIMITES;

export interface Janela {
  inicio: Date;
  tentativas: number;
}

export type Decisao = { pode: true } | { pode: false; esperaMin: number };

type Ambiente = Record<string, string | undefined>;

export function variavelDoLimite(tipo: TipoLimite): string {
  return `LIMITE_${tipo.replace(/[.-]/g, "_").toUpperCase()}`;
}

const avisados = new Set<string>();

export function maximoDe(tipo: TipoLimite, ambiente: Ambiente = process.env): number {
  const nome = variavelDoLimite(tipo);
  const bruto = ambiente[nome]?.trim();
  if (!bruto) return LIMITES[tipo].maximo;
  const n = Number(bruto);
  if (Number.isInteger(n) && n > 0) return n;
  if (!avisados.has(nome)) {
    avisados.add(nome);
    console.warn(
      `[limite] ${nome}="${bruto}" não é inteiro positivo; vale ${LIMITES[tipo].maximo}.`,
    );
  }
  return LIMITES[tipo].maximo;
}

export function decidirLimite(
  tipo: TipoLimite,
  janela: Janela | null,
  agora: Date,
  maximo = maximoDe(tipo),
): Decisao {
  if (!janela) return { pode: true };
  const fim = janela.inicio.getTime() + LIMITES[tipo].minutos * 60_000;
  if (agora.getTime() >= fim || janela.tentativas < maximo) return { pode: true };
  return { pode: false, esperaMin: Math.ceil((fim - agora.getTime()) / 60_000) };
}

export function proxiesConfiaveis(ambiente: Ambiente = process.env): number {
  const n = Number(ambiente.PROXIES_CONFIAVEIS?.trim() || 1);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

/**
 * Cada proxy acrescenta ao fim do x-forwarded-for o endereço de quem falou com ele, e, sem proxy, o
 * Next preenche o cabeçalho com o endereço da conexão. O IP do aluno é o `proxies`-ésimo a contar do
 * fim. O que vem antes pode ter sido escrito pelo navegador, e confiar nele permitiria forjar o IP
 * para escapar do limite.
 */
export function ipDoPedido(cabecalhos: Headers, proxies = proxiesConfiaveis()): string {
  const lista = (cabecalhos.get("x-forwarded-for") ?? "")
    .split(",")
    .map((ip) => ip.trim())
    .filter(Boolean);
  const ip = lista.length
    ? lista[Math.max(0, lista.length - proxies)]
    : cabecalhos.get("x-real-ip")?.trim();
  if (!ip) return "local";
  return ip.startsWith("::ffff:") && ip.includes(".") ? ip.slice(7) : ip;
}

export function contaNoIp(email: string, ip: string): string {
  return `${email.trim().toLowerCase()}|${ip}`;
}

export function textoDoLimite(esperaMin: number): string {
  return `Muitas tentativas. Tente de novo em ${esperaMin} min.`;
}
