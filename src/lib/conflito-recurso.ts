import { temConflito, type HorarioMinimo } from "./conflito";
import { formatarIntersecao, type IntersecaoConflito } from "./conflito-detalhe";

export interface OfertaRecurso {
  ofertaId: string;
  ofertaRotulo: string;
  professor: string | null;
  sala: string | null;
  campus: string | null;
  horarios: HorarioMinimo[];
}

export type TipoRecurso = "professor" | "sala";

export interface ConflitoRecurso {
  chave: string;
  tipo: TipoRecurso;
  recurso: string;
  ofertaA: { id: string; rotulo: string };
  ofertaB: { id: string; rotulo: string };
  intersecoes: IntersecaoConflito[];
}

function maiorDeDois(a: string, b: string): string {
  return a > b ? a : b;
}

function menorDeDois(a: string, b: string): string {
  return a < b ? a : b;
}

function intersecoesEntre(
  ha: HorarioMinimo[],
  hb: HorarioMinimo[],
): IntersecaoConflito[] {
  const res: IntersecaoConflito[] = [];
  for (const a of ha) {
    for (const b of hb) {
      if (temConflito(a, b)) {
        res.push({
          diaSemana: a.diaSemana,
          inicio: maiorDeDois(a.horaInicio, b.horaInicio),
          fim: menorDeDois(a.horaFim, b.horaFim),
        });
      }
    }
  }
  return res;
}

interface Grupo {
  rotulo: string;
  ofertas: OfertaRecurso[];
}

function adicionarAoGrupo(
  mapa: Map<string, Grupo>,
  chave: string,
  rotulo: string,
  oferta: OfertaRecurso,
) {
  const grupo = mapa.get(chave);
  if (grupo) {
    grupo.ofertas.push(oferta);
  } else {
    mapa.set(chave, { rotulo, ofertas: [oferta] });
  }
}

function rotuloSala(o: OfertaRecurso): string {
  const sala = (o.sala ?? "").trim();
  const campus = (o.campus ?? "").trim();
  return campus ? `${sala} · ${campus}` : sala;
}

function conflitosNoGrupo(
  tipo: TipoRecurso,
  grupo: Grupo,
): ConflitoRecurso[] {
  const res: ConflitoRecurso[] = [];
  const { ofertas } = grupo;
  for (let i = 0; i < ofertas.length; i++) {
    for (let j = i + 1; j < ofertas.length; j++) {
      const a = ofertas[i];
      const b = ofertas[j];
      if (a.ofertaId === b.ofertaId) continue;
      const intersecoes = intersecoesEntre(a.horarios, b.horarios);
      if (intersecoes.length === 0) continue;

      const [primeiro, segundo] =
        a.ofertaRotulo.localeCompare(b.ofertaRotulo, "pt-BR") <= 0
          ? [a, b]
          : [b, a];
      const idsOrdenados =
        primeiro.ofertaId < segundo.ofertaId
          ? [primeiro.ofertaId, segundo.ofertaId]
          : [segundo.ofertaId, primeiro.ofertaId];

      res.push({
        chave: `${tipo}__${idsOrdenados[0]}__${idsOrdenados[1]}`,
        tipo,
        recurso: grupo.rotulo,
        ofertaA: { id: primeiro.ofertaId, rotulo: primeiro.ofertaRotulo },
        ofertaB: { id: segundo.ofertaId, rotulo: segundo.ofertaRotulo },
        intersecoes,
      });
    }
  }
  return res;
}

export function detectarConflitosDeRecurso(
  ofertas: OfertaRecurso[],
): ConflitoRecurso[] {
  const porProfessor = new Map<string, Grupo>();
  const porSala = new Map<string, Grupo>();

  for (const o of ofertas) {
    const professor = (o.professor ?? "").trim();
    if (professor) {
      adicionarAoGrupo(porProfessor, professor.toLowerCase(), professor, o);
    }
    const sala = (o.sala ?? "").trim();
    if (sala) {
      const campus = (o.campus ?? "").trim().toLowerCase();
      adicionarAoGrupo(porSala, `${campus}|${sala.toLowerCase()}`, rotuloSala(o), o);
    }
  }

  const conflitos: ConflitoRecurso[] = [];
  for (const grupo of porProfessor.values()) {
    conflitos.push(...conflitosNoGrupo("professor", grupo));
  }
  for (const grupo of porSala.values()) {
    conflitos.push(...conflitosNoGrupo("sala", grupo));
  }
  return conflitos;
}

export function formatarConflitoRecurso(c: ConflitoRecurso): string {
  const janelas = c.intersecoes.map(formatarIntersecao).join("; ");
  return `${c.recurso}: ${c.ofertaA.rotulo} conflita com ${c.ofertaB.rotulo} - ${janelas}.`;
}
