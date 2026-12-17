import type { FilaDoAluno } from "./consultas";
import { posicaoParaOAluno } from "./visao";

export interface FilaDoInicio {
  ofertaId: string;
  codigo: string;
  disciplina: string;
  turma: string;
  oferta: string;
  posicao: string;
  href: string | null;
  aviso: string | null;
}

export function paraFilaDoInicio(f: FilaDoAluno): FilaDoInicio {
  const publicada = f.periodo.status === "PUBLICADO";
  const aviso = !f.ativa
    ? "Turma desativada pela coordenação."
    : f.periodo.status === "ARQUIVADO"
      ? "Oferta arquivada."
      : !publicada
        ? "Oferta não publicada."
        : null;
  return {
    ofertaId: f.ofertaId,
    codigo: f.disciplina.codigo,
    disciplina: f.disciplina.nome,
    turma: f.turma,
    oferta: f.periodo.nome,
    posicao: posicaoParaOAluno(f),
    href: aviso ? null : `/aluno/horarios?curso=${f.curso.id}&periodo=${f.periodo.id}&ver=todas&busca=${encodeURIComponent(f.disciplina.codigo)}`,
    aviso,
  };
}
