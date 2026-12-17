import type { MotivoEquivalenciaDoSie, TipoEquivalencia } from "@prisma/client";

import { corDsDaDisciplina, type CorDs } from "@/lib/cor-disciplina";
import { rotuloCursoCurriculo } from "@/lib/curso-curriculo";
import type { EquivalenciaConsultaLinha } from "@/modules/equivalencias/service";
import { coberturaDeCarga as cobertura } from "@/modules/equivalencias/visao";

export interface DisciplinaNaEquivalencia {
  id: string;
  codigo: string;
  nome: string;
  horas: number;
  cor: CorDs;
  periodo: number | null;
  optativa: boolean;
  curso: string;
  matriz: string;
  cursoCurriculo: string;
}

export interface EquivalenciaDoAluno {
  id: string;
  tipo: TipoEquivalencia;
  horas: number;
  observacoes: string | null;
  origem: DisciplinaNaEquivalencia[];
  equivalentes: DisciplinaNaEquivalencia[];
}

type DisciplinaDaConsulta = EquivalenciaConsultaLinha["origem"][number];

function disciplina(d: DisciplinaDaConsulta): DisciplinaNaEquivalencia {
  return {
    id: d.id,
    codigo: d.codigo,
    nome: d.nome,
    horas: d.cargaHoraria,
    cor: corDsDaDisciplina(d),
    periodo: d.periodoRecomendado,
    optativa: d.tipo === "OPTATIVA",
    curso: d.matriz.curso.nome,
    matriz: d.matriz.nome,
    cursoCurriculo: rotuloCursoCurriculo(d.matriz.curso.nome, d.matriz.nome),
  };
}

const soma = (ds: readonly { horas: number }[]) => ds.reduce((s, d) => s + d.horas, 0);

export function equivalenciaDoAluno(l: EquivalenciaConsultaLinha): EquivalenciaDoAluno {
  const origem = l.origem.map(disciplina);
  return {
    id: l.id,
    tipo: l.tipo,
    horas: l.cargaHoraria ?? soma(origem),
    observacoes: l.observacoes?.trim() || null,
    origem,
    equivalentes: l.equivalentes.map(disciplina),
  };
}

export function descreverLado(ds: readonly DisciplinaNaEquivalencia[]): string {
  return ds.map((d) => `${d.codigo} ${d.nome}`).join(" + ");
}

export function cursosDoLado(ds: readonly DisciplinaNaEquivalencia[]): string {
  return [...new Set(ds.map((d) => d.cursoCurriculo))].join(" e ");
}

export function combinadas(eq: EquivalenciaDoAluno): number | null {
  const n = Math.max(eq.origem.length, eq.equivalentes.length);
  return n > 1 ? n : null;
}

export function coberturaDeCarga(eq: EquivalenciaDoAluno): { percentual: number; texto: string } | null {
  return cobertura(eq.origem, eq.equivalentes);
}

export function cargaQueSobra(eq: EquivalenciaDoAluno): number {
  return Math.max(soma(eq.equivalentes) - soma(eq.origem), 0);
}

export interface LinhaDoCurriculo {
  id: string;
  motivo: MotivoEquivalenciaDoSie;
  campus: string | null;
  origem: { codigo: string; nome: string; matriz: { nome: string } };
  itens: readonly { codigo: string; nome: string }[];
}

export interface OutraEquivalencia {
  chave: string;
  codigo: string;
  nome: string;
  matriz: string;
  alternativas: string[];
}

export function agruparDoCurriculo(linhas: readonly LinhaDoCurriculo[]): OutraEquivalencia[] {
  const grupos = new Map<string, OutraEquivalencia & { doCampus: string[]; outroCampus: string[] }>();
  for (const l of linhas) {
    const chave = `${l.origem.matriz.nome}|${l.origem.codigo}`;
    const grupo = grupos.get(chave) ?? {
      chave,
      codigo: l.origem.codigo,
      nome: l.origem.nome,
      matriz: l.origem.matriz.nome,
      alternativas: [],
      doCampus: [],
      outroCampus: [],
    };
    const texto = l.itens.map((i) => `${i.codigo} ${i.nome}`).join(" + ");
    if (l.motivo === "OUTRO_CAMPUS") grupo.outroCampus.push(`${texto} (${l.campus ? `campus ${l.campus}` : "outro campus"})`);
    else grupo.doCampus.push(texto);
    grupos.set(chave, grupo);
  }
  return [...grupos.values()].map(({ doCampus, outroCampus, ...g }) => ({ ...g, alternativas: [...doCampus, ...outroCampus] }));
}
