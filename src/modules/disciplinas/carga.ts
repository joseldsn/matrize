export interface CargaDaDisciplina {
  cargaHoraria: number;
  chTeorica: number | null;
  chPratica: number | null;
}

export type CampoDivisao = "chTeorica" | "chPratica";

export function erroDaDivisao({ cargaHoraria, chTeorica, chPratica }: CargaDaDisciplina): { campo: CampoDivisao; mensagem: string } | null {
  if (chTeorica === null && chPratica === null) return null;
  if (chTeorica === null) return { campo: "chTeorica", mensagem: "Informe a carga teórica (0 se não houver)." };
  if (chPratica === null) return { campo: "chPratica", mensagem: "Informe a carga prática (0 se não houver)." };
  const soma = chTeorica + chPratica;
  if (soma !== cargaHoraria) {
    return { campo: "chPratica", mensagem: `Teórica e prática somam ${horas(soma)}, e a carga horária é ${horas(cargaHoraria)}.` };
  }
  return null;
}

export const temDivisao = (d: Pick<CargaDaDisciplina, "chTeorica" | "chPratica">) => d.chTeorica !== null && d.chPratica !== null;

export const partePratica = (d: Pick<CargaDaDisciplina, "chPratica">) => (d.chPratica ? `${horas(d.chPratica)} práticas` : null);

export function cargaComPratica(d: Pick<CargaDaDisciplina, "cargaHoraria" | "chPratica">): string {
  const pratica = partePratica(d);
  return pratica ? `${horas(d.cargaHoraria)} (${pratica})` : horas(d.cargaHoraria);
}

const numero = (n: number) => n.toLocaleString("pt-BR");
const horas = (n: number) => `${numero(n)} h`;
