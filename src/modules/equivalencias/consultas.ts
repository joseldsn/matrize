import {
  EscopoEquivalencia,
  LadoEquivalencia,
  type MotivoEquivalenciaDoSie,
  type StatusEquivalencia,
  type TipoDisciplina,
  type TipoEquivalencia,
} from "@prisma/client";

import { filtroDeCurso, listarCursosCoordenadosPor } from "@/lib/auth/permissoes";
import { corDsDaDisciplina, type CorDs } from "@/lib/cor-disciplina";
import { comPontos } from "@/lib/contagem";
import { diaLocal } from "@/lib/datas";
import { db } from "@/lib/db";
import type { GrupoTempo } from "@/modules/auditoria/descricao";
import { buscarDisciplinasExternasParaConsulta } from "@/modules/catalogo-externo/service";

import { historicoDaAnalise, quemDecidiu } from "./historico";
import { precedentesDaDisciplina, type PrecedentesDaDisciplina } from "./precedentes";
import type { DisciplinaDoSeletor, MatrizDoSeletor } from "./seletor";
import {
  disciplinasExternasDoLado,
  disciplinasInternasDoLado,
  listarEquivalenciasDoCoordenador,
  listarEquivalenciasExternasDoCoordenador,
  obterEquivalenciaDetalheParaCoordenador,
  type EquivalenciaComItens,
} from "./service";
import type { DisciplinaDaLinha, DisciplinaDoLado, MatrizDaLinha } from "./visao";

const STATUS_MATRIZ_VISIVEL = ["PUBLICADA", "ARQUIVADA"] as const;

const instituicaoCurta = (i: { sigla: string | null; nome: string }) => i.sigla ?? i.nome;
const periodoTexto = (p: number | null | undefined) => (p ? `${p}º período` : null);

type DisciplinaComMatriz = {
  id: string;
  codigo: string;
  nome: string;
  cargaHoraria: number;
  periodoRecomendado: number;
  tipo: TipoDisciplina;
  matriz: { id: string; nome: string; anoInicio: number; curso: { nome: string } };
};

const disciplinaDaLinha = (d: DisciplinaComMatriz): DisciplinaDaLinha => ({
  id: d.id,
  codigo: d.codigo,
  nome: d.nome,
  horas: d.cargaHoraria,
  periodo: d.periodoRecomendado,
  optativa: d.tipo === "OPTATIVA",
});

const matrizDaLinha = (m: DisciplinaComMatriz["matriz"]): MatrizDaLinha => ({
  id: m.id,
  nome: m.nome,
  anoInicio: m.anoInicio,
  cursoNome: m.curso.nome,
});

export interface LinhaEquivalencia {
  id: string;
  escopo: EscopoEquivalencia;
  status: StatusEquivalencia;
  ativa: boolean;
  tipo: TipoEquivalencia;
  cargaHoraria: number | null;
  observacoes: string | null;
  criadoEm: Date;
  analisadoEm: Date | null;
  precisa: DisciplinaDaLinha[];
  curriculoPrecisa: MatrizDaLinha | null;
  aproveitado: DisciplinaDoLado[];
  curriculoAproveitado: MatrizDaLinha | null;
  instituicao: string | null;
  importada: boolean;
}

export function linhaDaEquivalencia(eq: EquivalenciaComItens): LinhaEquivalencia {
  const origem = disciplinasInternasDoLado(eq.itens, LadoEquivalencia.ORIGEM);
  const internas = disciplinasInternasDoLado(eq.itens, LadoEquivalencia.EQUIVALENTE);
  const externas = disciplinasExternasDoLado(eq.itens, LadoEquivalencia.EQUIVALENTE);
  const externa = eq.escopo === "EXTERNA";
  return {
    id: eq.id,
    escopo: eq.escopo,
    status: eq.status,
    ativa: eq.ativa,
    importada: eq.chaveImportacao !== null,
    tipo: eq.tipo,
    cargaHoraria: eq.cargaHoraria,
    observacoes: eq.observacoes?.trim() || null,
    criadoEm: eq.criadoEm,
    analisadoEm: eq.analisadoEm,
    precisa: origem.map(disciplinaDaLinha),
    curriculoPrecisa: origem[0] ? matrizDaLinha(origem[0].matriz) : null,
    aproveitado: externa
      ? externas.map((d) => ({ codigo: d.codigo, nome: d.nome, horas: d.cargaHoraria }))
      : internas.map((d) => ({ codigo: d.codigo, nome: d.nome, horas: d.cargaHoraria })),
    curriculoAproveitado: !externa && internas[0] ? matrizDaLinha(internas[0].matriz) : null,
    instituicao: externas[0] ? instituicaoCurta(externas[0].cursoExterno.instituicao) : null,
  };
}

export async function listarEquivalenciasInternas(
  usuarioId: string,
  filtros: { busca?: string; cursoId?: string; inativas?: boolean },
): Promise<LinhaEquivalencia[]> {
  const lista = await listarEquivalenciasDoCoordenador(usuarioId, {
    busca: filtros.busca,
    cursoId: filtros.cursoId,
    incluirInativas: filtros.inativas,
  });
  return lista.map(linhaDaEquivalencia);
}

export interface InformativaDaLista {
  id: string;
  conjunto: string;
  motivo: MotivoEquivalenciaDoSie;
  campus: string | null;
  itens: { codigo: string; nome: string }[];
  origem: DisciplinaDaLinha;
  matriz: MatrizDaLinha;
  temEquivalencia: boolean;
  decididos: string[][];
}

export async function listarInformativasDaCoordenacao(usuarioId: string, filtros: { cursoId?: string }): Promise<InformativaDaLista[]> {
  const cursos = await listarCursosCoordenadosPor(usuarioId);
  if (cursos.length === 0) return [];
  const linhas = await db.equivalenciaDoSie.findMany({
    where: { origem: { matriz: { cursoId: filtroDeCurso(cursos, filtros.cursoId) } } },
    select: {
      id: true,
      conjunto: true,
      motivo: true,
      campus: true,
      origem: {
        select: {
          id: true,
          codigo: true,
          nome: true,
          cargaHoraria: true,
          periodoRecomendado: true,
          tipo: true,
          matriz: { select: { id: true, nome: true, anoInicio: true, curso: { select: { nome: true } } } },
          equivalenciaItens: {
            where: { lado: LadoEquivalencia.ORIGEM, equivalencia: { escopo: EscopoEquivalencia.INTERNA } },
            select: {
              equivalencia: {
                select: { itens: { where: { lado: LadoEquivalencia.EQUIVALENTE }, select: { disciplina: { select: { codigo: true } } } } },
              },
            },
          },
        },
      },
      itens: { select: { codigo: true, nome: true }, orderBy: { codigo: "asc" } },
    },
    orderBy: { conjunto: "asc" },
  });
  return linhas.map((l) => ({
    id: l.id,
    conjunto: l.conjunto,
    motivo: l.motivo,
    campus: l.campus?.trim() || null,
    itens: l.itens,
    origem: disciplinaDaLinha(l.origem),
    matriz: matrizDaLinha(l.origem.matriz),
    temEquivalencia: l.origem.equivalenciaItens.length > 0,
    decididos: l.origem.equivalenciaItens.map((o) => o.equivalencia.itens.flatMap((i) => (i.disciplina ? [i.disciplina.codigo] : []))),
  }));
}

export async function listarAnalisesExternas(
  usuarioId: string,
  filtros: { busca?: string; instituicaoId?: string; inativas?: boolean },
): Promise<LinhaEquivalencia[]> {
  const lista = await listarEquivalenciasExternasDoCoordenador(usuarioId, {
    busca: filtros.busca,
    instituicaoId: filtros.instituicaoId,
    incluirInativas: filtros.inativas,
  });
  return lista.map(linhaDaEquivalencia);
}

export async function catalogoTemDisciplinas(): Promise<boolean> {
  const n = await db.disciplinaExterna.count({ where: { ativa: true, cursoExterno: { ativo: true, instituicao: { ativa: true } } } });
  return n > 0;
}

export interface DisciplinaNoCatalogo {
  id: string;
  codigo: string | null;
  nome: string;
  horas: number;
  instituicao: string;
  curso: string;
  ano: number | null;
  precedentes: PrecedentesDaDisciplina;
}

export async function consultarCatalogo(usuarioId: string, busca: string): Promise<DisciplinaNoCatalogo[]> {
  if (!busca.trim()) return [];
  const [cursos, disciplinas] = await Promise.all([listarCursosCoordenadosPor(usuarioId), buscarDisciplinasExternasParaConsulta(busca)]);
  return disciplinas.map((d) => ({
    id: d.id,
    codigo: d.codigo,
    nome: d.nome,
    horas: d.cargaHoraria,
    instituicao: instituicaoCurta(d.cursoExterno.instituicao),
    curso: d.cursoExterno.nome,
    ano: d.anoReferencia,
    precedentes: precedentesDaDisciplina(
      d.equivalenciaItens.map((i) => i.equivalencia),
      cursos,
    ),
  }));
}

export interface DisciplinaDaAnalise {
  id: string;
  codigo: string | null;
  nome: string;
  horas: number;
  cor: CorDs | "slate";
  carater: string | null;
  periodo: string | null;
  inativa: boolean;
  ementa: string | null;
}

export interface LadoDaAnalise {
  contexto: string;
  disciplinas: DisciplinaDaAnalise[];
}

export interface AnaliseDaCoordenacao {
  id: string;
  escopo: EscopoEquivalencia;
  status: StatusEquivalencia;
  ativa: boolean;
  tipo: TipoEquivalencia;
  cargaHoraria: number | null;
  observacoes: string | null;
  parecer: string | null;
  criadoEm: Date;
  analisadoEm: Date | null;
  curso: string;
  precisa: LadoDaAnalise;
  aproveitado: LadoDaAnalise;
  historico: GrupoTempo[];
  decididaPor: string | null;
  semEmenta: { instituicaoId: string; disciplinaId: string } | null;
  importada: boolean;
}

const LIMITE_HISTORICO = 50;

export async function carregarAnalise(id: string, usuarioId: string): Promise<AnaliseDaCoordenacao> {
  const eq = await obterEquivalenciaDetalheParaCoordenador(id, usuarioId);
  const registros = await db.auditoriaLog.findMany({
    where: { entidade: "Equivalencia", entidadeId: id },
    include: { usuario: { select: { nome: true } } },
    orderBy: { criadoEm: "desc" },
    take: LIMITE_HISTORICO,
  });

  const origem = disciplinasInternasDoLado(eq.itens, LadoEquivalencia.ORIGEM);
  const internas = disciplinasInternasDoLado(eq.itens, LadoEquivalencia.EQUIVALENTE);
  const externas = disciplinasExternasDoLado(eq.itens, LadoEquivalencia.EQUIVALENTE);

  const ladoInterno = (ds: typeof origem): LadoDaAnalise => ({
    contexto: ds[0] ? comPontos([ds[0].matriz.curso.nome, ds[0].matriz.nome]) : "",
    disciplinas: ds.map((d) => ({
      id: d.id,
      codigo: d.codigo,
      nome: d.nome,
      horas: d.cargaHoraria,
      cor: corDsDaDisciplina(d),
      carater: d.tipo === "OPTATIVA" ? "Optativa" : "Obrigatória",
      periodo: periodoTexto(d.periodoRecomendado),
      inativa: false,
      ementa: d.detalhe?.ementa?.trim() || null,
    })),
  });

  const primeiraExterna = externas[0];
  const aproveitado: LadoDaAnalise =
    eq.escopo === "EXTERNA"
      ? {
          contexto: primeiraExterna
            ? comPontos([instituicaoCurta(primeiraExterna.cursoExterno.instituicao), primeiraExterna.cursoExterno.nome])
            : "",
          disciplinas: externas.map((d) => ({
            id: d.id,
            codigo: d.codigo,
            nome: d.nome,
            horas: d.cargaHoraria,
            cor: "slate" as const,
            carater: null,
            periodo: comPontos([periodoTexto(d.periodoRecomendado), d.anoReferencia ? String(d.anoReferencia) : null]) || null,
            inativa: !d.ativa,
            ementa: d.ementa?.trim() || null,
          })),
        }
      : ladoInterno(internas);

  const semEmenta = externas.find((d) => !d.ementa?.trim());
  return {
    id: eq.id,
    escopo: eq.escopo,
    status: eq.status,
    ativa: eq.ativa,
    tipo: eq.tipo,
    cargaHoraria: eq.cargaHoraria,
    observacoes: eq.observacoes?.trim() || null,
    parecer: eq.parecer?.trim() || null,
    criadoEm: eq.criadoEm,
    analisadoEm: eq.analisadoEm,
    curso: eq.curso.nome,
    precisa: ladoInterno(origem),
    aproveitado,
    historico: historicoDaAnalise(registros, diaLocal(new Date()), usuarioId),
    decididaPor: eq.status === "EM_ANALISE" ? null : quemDecidiu(registros, usuarioId),
    semEmenta: semEmenta ? { instituicaoId: semEmenta.cursoExterno.instituicao.id, disciplinaId: semEmenta.id } : null,
    importada: eq.chaveImportacao !== null,
  };
}

export interface DisciplinaDaUfu extends DisciplinaDoSeletor {
  cor: CorDs;
}

export interface SeletorDaUfu {
  cursos: Array<{ id: string; nome: string; coordenado: boolean }>;
  matrizes: MatrizDoSeletor[];
  disciplinas: DisciplinaDaUfu[];
}

export async function carregarSeletorDaUfu(usuarioId: string, opcoes: { soCoordenados?: boolean } = {}): Promise<SeletorDaUfu> {
  const coordenados = await listarCursosCoordenadosPor(usuarioId);
  const filtroCurso = opcoes.soCoordenados ? { id: { in: coordenados }, ativo: true } : { ativo: true };
  const matrizes = await db.matrizCurricular.findMany({
    where: { status: { in: [...STATUS_MATRIZ_VISIVEL] }, ativa: true, curso: filtroCurso },
    select: { id: true, nome: true, anoInicio: true, cursoId: true, curso: { select: { nome: true } } },
    orderBy: [{ anoInicio: "desc" }, { nome: "asc" }],
  });
  const disciplinas = await db.disciplina.findMany({
    where: { ativa: true, matrizCurricularId: { in: matrizes.map((m) => m.id) } },
    select: { id: true, matrizCurricularId: true, codigo: true, nome: true, cargaHoraria: true, periodoRecomendado: true, tipo: true, cor: true },
    orderBy: [{ periodoRecomendado: "asc" }, { codigo: "asc" }],
  });
  const meus = new Set(coordenados);
  const cursos = new Map<string, { id: string; nome: string; coordenado: boolean }>();
  for (const m of matrizes) cursos.set(m.cursoId, { id: m.cursoId, nome: m.curso.nome, coordenado: meus.has(m.cursoId) });
  return {
    cursos: [...cursos.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    matrizes: matrizes.map((m) => ({ id: m.id, cursoId: m.cursoId, cursoNome: m.curso.nome, nome: m.nome, anoInicio: m.anoInicio })),
    disciplinas: disciplinas.map(disciplinaDoSeletor),
  };
}

function disciplinaDoSeletor(d: {
  id: string;
  matrizCurricularId: string;
  codigo: string;
  nome: string;
  cargaHoraria: number;
  periodoRecomendado: number;
  tipo: "OBRIGATORIA" | "OPTATIVA";
  cor: Parameters<typeof corDsDaDisciplina>[0]["cor"];
}): DisciplinaDaUfu {
  return {
    id: d.id,
    matrizId: d.matrizCurricularId,
    codigo: d.codigo,
    nome: d.nome,
    horas: d.cargaHoraria,
    periodo: d.periodoRecomendado || null,
    optativa: d.tipo === "OPTATIVA",
    cor: corDsDaDisciplina(d),
  };
}

export interface DisciplinaExternaDoSeletor {
  id: string;
  cursoId: string;
  codigo: string | null;
  nome: string;
  horas: number;
  ano: number | null;
  inativa?: boolean;
}

export interface CatalogoDoFormulario {
  instituicoes: Array<{ id: string; nome: string; sigla: string | null }>;
  cursos: Array<{ id: string; instituicaoId: string; nome: string; grau: string | null }>;
  disciplinas: DisciplinaExternaDoSeletor[];
}

export async function carregarCatalogoDoFormulario(): Promise<CatalogoDoFormulario> {
  const [instituicoes, cursos, disciplinas] = await Promise.all([
    db.instituicaoExterna.findMany({ where: { ativa: true }, select: { id: true, nome: true, sigla: true }, orderBy: { nome: "asc" } }),
    db.cursoExterno.findMany({
      where: { ativo: true, instituicao: { ativa: true } },
      select: { id: true, instituicaoExternaId: true, nome: true, grau: true },
      orderBy: { nome: "asc" },
    }),
    db.disciplinaExterna.findMany({
      where: { ativa: true, cursoExterno: { ativo: true, instituicao: { ativa: true } } },
      select: { id: true, cursoExternoId: true, codigo: true, nome: true, cargaHoraria: true, anoReferencia: true },
      orderBy: [{ codigo: "asc" }, { nome: "asc" }],
    }),
  ]);
  return {
    instituicoes,
    cursos: cursos.map((c) => ({ id: c.id, instituicaoId: c.instituicaoExternaId, nome: c.nome, grau: c.grau })),
    disciplinas: disciplinas.map((d) => ({ id: d.id, cursoId: d.cursoExternoId, codigo: d.codigo, nome: d.nome, horas: d.cargaHoraria, ano: d.anoReferencia })),
  };
}

export interface ValoresDaEquivalencia {
  id: string;
  escopo: EscopoEquivalencia;
  status: StatusEquivalencia;
  tipo: TipoEquivalencia;
  cargaHoraria: number | null;
  observacoes: string | null;
  origem: string[];
  equivalente: string[];
  extras: DisciplinaDaUfu[];
  externas: DisciplinaExternaDoSeletor[];
  instituicaoId: string | null;
  cursoExternoId: string | null;
}

export async function valoresDaEquivalencia(id: string, usuarioId: string): Promise<ValoresDaEquivalencia> {
  const eq = await obterEquivalenciaDetalheParaCoordenador(id, usuarioId);
  const origem = disciplinasInternasDoLado(eq.itens, LadoEquivalencia.ORIGEM);
  const internas = disciplinasInternasDoLado(eq.itens, LadoEquivalencia.EQUIVALENTE);
  const externas = disciplinasExternasDoLado(eq.itens, LadoEquivalencia.EQUIVALENTE);
  const primeira = externas[0];
  return {
    id: eq.id,
    escopo: eq.escopo,
    status: eq.status,
    tipo: eq.tipo,
    cargaHoraria: eq.cargaHoraria,
    observacoes: eq.observacoes,
    origem: origem.map((d) => d.id),
    equivalente: internas.map((d) => d.id),
    extras: [...origem, ...internas].map((d) => disciplinaDoSeletor({ ...d, matrizCurricularId: d.matriz.id })),
    externas: externas.map((d) => ({
      id: d.id,
      cursoId: d.cursoExterno.id,
      codigo: d.codigo,
      nome: d.nome,
      horas: d.cargaHoraria,
      ano: d.anoReferencia,
      inativa: !d.ativa,
    })),
    instituicaoId: primeira?.cursoExterno.instituicao.id ?? null,
    cursoExternoId: primeira?.cursoExterno.id ?? null,
  };
}
