export const FUSO = "America/Sao_Paulo";

const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" });
const fmtHora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const fmtDataCurta = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric" });
const fmtDiaMes = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "numeric", month: "long" });
const fmtDiaMesAno = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
const fmtDeslocamento = new Intl.DateTimeFormat("en-US", { timeZone: FUSO, timeZoneName: "longOffset" });

export function diaLocal(d: Date): string {
  return fmtDia.format(d);
}

export function anoAtualLocal(agora: Date = new Date()): number {
  return Number(diaLocal(agora).slice(0, 4));
}

export function horaLocal(d: Date): string {
  return fmtHora.format(d);
}

export function dataCurta(d: Date): string {
  return fmtDataCurta.format(d);
}

function partes(dia: string): [number, number, number] {
  const [a, m, d] = dia.split("-").map(Number);
  return [a!, m!, d!];
}

function somarDias(dia: string, n: number): string {
  const [a, m, d] = partes(dia);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

export function rotuloDia(dia: string, hoje: string): string {
  if (dia === hoje) return "Hoje";
  if (dia === somarDias(hoje, -1)) return "Ontem";
  const [a, m, d] = partes(dia);
  const data = new Date(Date.UTC(a, m - 1, d));
  return a === partes(hoje)[0] ? fmtDiaMes.format(data) : fmtDiaMesAno.format(data);
}

function deslocamentoMinutos(instante: Date): number {
  const nome = fmtDeslocamento.formatToParts(instante).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(nome);
  if (!m) return 0;
  const minutos = Number(m[2]) * 60 + Number(m[3]);
  return m[1] === "-" ? minutos : -minutos;
}

export function inicioDoDiaLocal(dia: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return null;
  const [a, m, d] = partes(dia);
  const meiaNoiteUtc = Date.UTC(a, m - 1, d);
  if (Number.isNaN(meiaNoiteUtc) || new Date(meiaNoiteUtc).toISOString().slice(0, 10) !== dia) return null;
  return new Date(meiaNoiteUtc + deslocamentoMinutos(new Date(meiaNoiteUtc + 12 * 3600_000)) * 60_000);
}

export function fimDoDiaLocal(dia: string): Date | null {
  const seguinte = inicioDoDiaLocal(somarDiasSeguro(dia));
  return seguinte ? new Date(seguinte.getTime() - 1) : null;
}

function somarDiasSeguro(dia: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(dia) ? somarDias(dia, 1) : dia;
}
