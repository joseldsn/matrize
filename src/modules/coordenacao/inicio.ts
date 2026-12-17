import type { StatusMatriz, StatusPeriodo } from "@prisma/client";

import type { NomeIcone } from "@/components/ds/icones";
import { plural } from "@/lib/contagem";

export interface PeriodoDoInicio {
  id: string;
  cursoId: string;
  nome: string;
  status: StatusPeriodo;
  ano: number;
  semestre: number;
  ofertas: number;
  conflitos: { sala: number; professor: number };
}

export interface DadosInicioCoordenacao {
  cursos: ReadonlyArray<{ id: string; nome: string }>;
  matrizes: ReadonlyArray<{ cursoId: string; status: StatusMatriz }>;
  periodos: ReadonlyArray<PeriodoDoInicio>;
  analises: { internas: number; externas: number };
}

export interface PendenciaCoordenacao {
  chave: string;
  texto: string;
  href: string;
  icone: NomeIcone;
  tom?: "atencao";
}

function textoConflitos(c: { sala: number; professor: number }, periodo: string): string {
  const total = c.sala + c.professor;
  if (c.professor === 0) return `${plural(total, "conflito de sala", "conflitos de sala")} em ${periodo}`;
  if (c.sala === 0) return `${plural(total, "conflito de professor", "conflitos de professor")} em ${periodo}`;
  return `${plural(total, "conflito", "conflitos")} em ${periodo} (${c.sala} de sala, ${c.professor} de professor)`;
}

const recentes = (a: PeriodoDoInicio, b: PeriodoDoInicio) => b.ano - a.ano || b.semestre - a.semestre;

export function pendenciasCoordenacao(d: DadosInicioCoordenacao): PendenciaCoordenacao[] {
  const lista: PendenciaCoordenacao[] = [];
  const abertos = d.periodos.filter((p) => p.status !== "ARQUIVADO").sort(recentes);
  for (const p of abertos) {
    if (p.conflitos.sala + p.conflitos.professor === 0) continue;
    lista.push({
      chave: `conflito-${p.id}`,
      texto: textoConflitos(p.conflitos, p.nome),
      href: `/coordenacao/horarios/${p.id}?aba=conflitos`,
      icone: "triangle-exclamation",
      tom: "atencao",
    });
  }
  if (d.analises.externas > 0) {
    lista.push({
      chave: "analises-externas",
      texto: `${plural(d.analises.externas, "análise externa aguardando", "análises externas aguardando")} decisão`,
      href: "/coordenacao/equivalencias/externas?status=em-analise",
      icone: "hourglass-half",
    });
  }
  if (d.analises.internas > 0) {
    lista.push({
      chave: "analises-internas",
      texto: `${plural(d.analises.internas, "equivalência interna em análise", "equivalências internas em análise")}`,
      href: "/coordenacao/equivalencias?status=em-analise",
      icone: "hourglass-half",
    });
  }
  for (const c of d.cursos) {
    if (!d.matrizes.some((m) => m.cursoId === c.id && m.status === "PUBLICADA")) {
      lista.push({
        chave: `sem-matriz-${c.id}`,
        texto: `${c.nome} sem matriz publicada`,
        href: `/coordenacao/matriz?curso=${c.id}`,
        icone: "table-cells-large",
      });
    } else if (!d.periodos.some((p) => p.cursoId === c.id && p.status === "PUBLICADO")) {
      lista.push({
        chave: `sem-periodo-${c.id}`,
        texto: `${c.nome} sem oferta publicada`,
        href: `/coordenacao/horarios?curso=${c.id}`,
        icone: "calendar-days",
      });
    }
  }
  const rascunhos = d.matrizes.filter((m) => m.status === "RASCUNHO").length;
  if (rascunhos > 0) {
    lista.push({
      chave: "matrizes-rascunho",
      texto: `${plural(rascunhos, "matriz", "matrizes")} em rascunho`,
      href: "/coordenacao/matriz?status=rascunho",
      icone: "pencil",
    });
  }
  for (const p of abertos.filter((x) => x.status === "RASCUNHO")) {
    lista.push({
      chave: `periodo-${p.id}`,
      texto:
        p.ofertas === 0
          ? `Oferta ${p.nome} em rascunho sem turmas`
          : `Oferta ${p.nome} em rascunho com ${plural(p.ofertas, "turma", "turmas")}`,
      href: `/coordenacao/horarios/${p.id}`,
      icone: "calendar-days",
    });
  }
  return lista;
}

export interface ResumoCurso {
  cursoId: string;
  nome: string;
  matrizes: string;
  periodoAtual: string | null;
}

export function resumoPorCurso(d: DadosInicioCoordenacao): ResumoCurso[] {
  return d.cursos.map((c) => {
    const doCurso = d.matrizes.filter((m) => m.cursoId === c.id);
    const publicadas = doCurso.filter((m) => m.status === "PUBLICADA").length;
    const rascunhos = doCurso.filter((m) => m.status === "RASCUNHO").length;
    const partes = [
      publicadas > 0 ? plural(publicadas, "publicada", "publicadas") : null,
      rascunhos > 0 ? `${rascunhos} em rascunho` : null,
    ].filter((x): x is string => Boolean(x));
    const atual = d.periodos.filter((p) => p.cursoId === c.id && p.status === "PUBLICADO").sort(recentes)[0];
    return {
      cursoId: c.id,
      nome: c.nome,
      matrizes: `Matrizes: ${partes.length ? partes.join(", ") : doCurso.length ? "só arquivadas" : "nenhuma"}`,
      periodoAtual: atual ? `Oferta atual: ${atual.nome}` : null,
    };
  });
}

export function metasAcessoRapido(d: DadosInicioCoordenacao): {
  matrizes?: string;
  periodos?: string;
  analises?: string;
} {
  const rascunhos = d.matrizes.filter((m) => m.status === "RASCUNHO").length;
  const conflitos = d.periodos
    .filter((p) => p.status !== "ARQUIVADO")
    .reduce((s, p) => s + p.conflitos.sala + p.conflitos.professor, 0);
  const periodosRascunho = d.periodos.filter((p) => p.status === "RASCUNHO").length;
  return {
    matrizes: rascunhos > 0 ? `${rascunhos} em rascunho` : undefined,
    periodos:
      conflitos > 0
        ? plural(conflitos, "conflito", "conflitos")
        : periodosRascunho > 0
          ? `${periodosRascunho} em rascunho`
          : undefined,
    analises: d.analises.externas > 0 ? `${d.analises.externas} aguardando` : undefined,
  };
}

export const textoCursosCoordenados = (n: number) => plural(n, "curso coordenado", "cursos coordenados");
