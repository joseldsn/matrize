import type { Prisma, Role } from "@prisma/client";

import { normalizarBusca } from "@/lib/busca";
import { listaPorExtenso } from "@/lib/contagem";
import { db } from "@/lib/db";
import { diaLocal, fimDoDiaLocal, inicioDoDiaLocal } from "@/lib/datas";
import { rotuloDaExterna } from "@/modules/catalogo-externo/codigo-externa";

import { opcoesDeTipo } from "./catalogo";
import {
  agruparPorDia,
  comoValores,
  descreverRegistro,
  linkDoObjeto,
  type GrupoTempo,
  type ItemTempo,
  type RegistroAuditoria,
  type RotuloObjeto,
} from "./descricao";
import { escopoVazio, whereDoEscopo, type EscopoAuditoria } from "./escopo";

export interface FiltrosLinhaTempo {
  busca?: string;
  tipo?: string;
  pessoa?: string;
  curso?: string;
  de?: string;
  ate?: string;
}

export const LIMITE_LINHA_TEMPO = 100;

export interface OpcoesLinhaTempo {
  perfil: Role;
  voce?: string;
  limite?: number;
  semLink?: boolean;
}
export const LIMITE_BUSCA = 2000;

export interface LinhaTempoCarregada {
  grupos: GrupoTempo[];
  total: number;
  mostrados: number;
  buscaLimitada: boolean;
}

function whereDosFiltros(f: FiltrosLinhaTempo): Prisma.AuditoriaLogWhereInput {
  const inicio = f.de ? inicioDoDiaLocal(f.de) : null;
  const fim = f.ate ? fimDoDiaLocal(f.ate) : null;
  return {
    ...(f.tipo ? { acao: f.tipo } : {}),
    ...(f.pessoa ? { usuarioId: f.pessoa } : {}),
    ...(f.curso ? { cursoId: f.curso } : {}),
    ...(inicio || fim ? { criadoEm: { ...(inicio ? { gte: inicio } : {}), ...(fim ? { lte: fim } : {}) } } : {}),
  };
}

const INCLUIR = { usuario: { select: { nome: true, email: true } } } as const;

export async function carregarLinhaTempo(
  escopo: EscopoAuditoria,
  filtros: FiltrosLinhaTempo,
  opcoes: OpcoesLinhaTempo,
): Promise<LinhaTempoCarregada> {
  if (escopoVazio(escopo)) return { grupos: [], total: 0, mostrados: 0, buscaLimitada: false };
  const where: Prisma.AuditoriaLogWhereInput = { AND: [whereDoEscopo(escopo), whereDosFiltros(filtros)] };
  const limite = opcoes.limite ?? LIMITE_LINHA_TEMPO;
  const busca = filtros.busca ? normalizarBusca(filtros.busca) : "";

  let itens: ItemTempo[];
  let total: number;
  let buscaLimitada = false;

  if (!busca) {
    const [quantos, registros] = await Promise.all([
      db.auditoriaLog.count({ where }),
      db.auditoriaLog.findMany({ where, include: INCLUIR, orderBy: { criadoEm: "desc" }, take: limite }),
    ]);
    const rotulos = await resolverObjetos(registros);
    itens = registros.map((r) => descrever(r, rotulos, opcoes));
    total = quantos;
  } else {
    const candidatos = await db.auditoriaLog.findMany({ where, include: INCLUIR, orderBy: { criadoEm: "desc" }, take: LIMITE_BUSCA });
    buscaLimitada = candidatos.length === LIMITE_BUSCA;
    const rotulos = await resolverObjetos(candidatos);
    const achados = candidatos
      .map((r) => ({ r, item: descrever(r, rotulos, opcoes) }))
      .filter(({ r, item }) =>
        normalizarBusca(`${item.quem} ${item.frase} ${r.usuario.nome} ${r.usuario.email} ${r.entidadeId} ${r.acao}`).includes(busca),
      );
    total = achados.length;
    itens = achados.slice(0, limite).map((a) => a.item);
  }

  return { grupos: agruparPorDia(itens, diaLocal(new Date())), total, mostrados: itens.length, buscaLimitada };
}

function descrever(r: RegistroAuditoria, rotulos: Rotulos, opcoes: OpcoesLinhaTempo): ItemTempo {
  const { rotulo, existe } = rotulos(r);
  return descreverRegistro(r, {
    objeto: rotulo,
    voce: opcoes.voce,
    link: opcoes.semLink ? undefined : linkDoObjeto(opcoes.perfil, r.entidade, r.entidadeId, existe, rotulo),
  });
}

export interface OpcoesFiltroAuditoria {
  tipos: ReturnType<typeof opcoesDeTipo>;
  pessoas: Array<{ valor: string; rotulo: string; curto: string }>;
  cursos: Array<{ valor: string; rotulo: string }>;
}

export async function carregarOpcoesFiltro(escopo: EscopoAuditoria): Promise<OpcoesFiltroAuditoria> {
  if (escopoVazio(escopo)) return { tipos: [], pessoas: [], cursos: [] };
  const where = whereDoEscopo(escopo);
  const [acoes, autores, cursosLog] = await Promise.all([
    db.auditoriaLog.groupBy({ by: ["acao"], where }),
    db.auditoriaLog.groupBy({ by: ["usuarioId"], where }),
    db.auditoriaLog.groupBy({ by: ["cursoId"], where: { AND: [where, { cursoId: { not: null } }] } }),
  ]);
  const [pessoas, cursos] = await Promise.all([
    db.usuario.findMany({ where: { id: { in: autores.map((a) => a.usuarioId) } }, select: { id: true, nome: true, email: true } }),
    db.curso.findMany({
      where: { id: { in: cursosLog.map((c) => c.cursoId).filter((c): c is string => Boolean(c)) } },
      select: { id: true, nome: true, universidade: { select: { sigla: true } } },
    }),
  ]);
  const porNome = (a: { rotulo: string }, b: { rotulo: string }) => a.rotulo.localeCompare(b.rotulo, "pt-BR");
  return {
    tipos: opcoesDeTipo(acoes.map((a) => a.acao)),
    pessoas: pessoas.map((p) => ({ valor: p.id, rotulo: `${p.nome} (${p.email})`, curto: p.nome })).sort(porNome),
    cursos: cursos.map((c) => ({ valor: c.id, rotulo: `${c.nome} · ${c.universidade.sigla}` })).sort(porNome),
  };
}

type Rotulos = (r: RegistroAuditoria) => { rotulo?: RotuloObjeto; existe: boolean };

const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

async function resolverObjetos(registros: RegistroAuditoria[]): Promise<Rotulos> {
  const ids = (entidade: string) => [...new Set(registros.filter((r) => r.entidade === entidade).map((r) => r.entidadeId))];
  const dosValores = (entidade: string, lado: "antes" | "depois", chaves: string[]) =>
    registros
      .filter((r) => r.entidade === entidade)
      .flatMap((r) => {
        const v = comoValores(lado === "antes" ? r.valorAnterior : r.valorNovo);
        return chaves.map((c) => texto(v?.[c])).filter((x): x is string => Boolean(x));
      });

  const disciplinaIds = [
    ...ids("Disciplina"),
    ...dosValores("HistoricoAlunoDisciplina", "depois", ["disciplinaId"]),
    ...dosValores("HistoricoAlunoDisciplina", "antes", ["disciplinaId"]),
    ...dosValores("PreRequisitoDisciplina", "antes", ["origemId", "destinoId"]),
  ];
  const ofertaIds = [
    ...ids("OfertaDisciplina"),
    ...dosValores("PlanejamentoAlunoOferta", "depois", ["ofertaId"]),
    ...dosValores("PlanejamentoAlunoOferta", "antes", ["ofertaId"]),
    ...dosValores("FilaEspera", "depois", ["ofertaId"]),
    ...dosValores("FilaEspera", "antes", ["ofertaId"]),
  ];
  const em = (lista: string[]) => ({ id: { in: [...new Set(lista)] } });
  const vazio = <T,>(): Promise<T[]> => Promise.resolve([]);

  const [universidades, cursos, matrizes, periodos, disciplinas, ofertas, vinculos, equivalencias, instituicoes, cursosExt, disciplinasExt] =
    await Promise.all([
      ids("Universidade").length ? db.universidade.findMany({ where: em(ids("Universidade")), select: { id: true, sigla: true } }) : vazio<{ id: string; sigla: string }>(),
      ids("Curso").length ? db.curso.findMany({ where: em(ids("Curso")), select: { id: true, nome: true } }) : vazio<{ id: string; nome: string }>(),
      ids("MatrizCurricular").length
        ? db.matrizCurricular.findMany({ where: em(ids("MatrizCurricular")), select: { id: true, nome: true } })
        : vazio<{ id: string; nome: string }>(),
      ids("PeriodoLetivo").length ? db.periodoLetivo.findMany({ where: em(ids("PeriodoLetivo")), select: { id: true, nome: true } }) : vazio<{ id: string; nome: string }>(),
      disciplinaIds.length
        ? db.disciplina.findMany({ where: em(disciplinaIds), select: { id: true, codigo: true, matrizCurricularId: true, matriz: { select: { nome: true } } } })
        : vazio<{ id: string; codigo: string; matrizCurricularId: string; matriz: { nome: string } }>(),
      ofertaIds.length
        ? db.ofertaDisciplina.findMany({ where: em(ofertaIds), select: { id: true, turma: true, periodoLetivoId: true, disciplina: { select: { codigo: true } } } })
        : vazio<{ id: string; turma: string; periodoLetivoId: string; disciplina: { codigo: string } }>(),
      ids("CoordenacaoCurso").length
        ? db.coordenacaoCurso.findMany({
            where: em(ids("CoordenacaoCurso")),
            select: { id: true, usuario: { select: { email: true } }, curso: { select: { nome: true } } },
          })
        : vazio<{ id: string; usuario: { email: string }; curso: { nome: string } }>(),
      ids("Equivalencia").length
        ? db.equivalencia.findMany({
            where: em(ids("Equivalencia")),
            select: {
              id: true,
              escopo: true,
              itens: { select: { lado: true, disciplina: { select: { codigo: true } }, disciplinaExterna: { select: { codigo: true, nome: true } } } },
            },
          })
        : vazio<{
            id: string;
            escopo: string;
            itens: Array<{ lado: string; disciplina: { codigo: string } | null; disciplinaExterna: { codigo: string | null; nome: string } | null }>;
          }>(),
      ids("InstituicaoExterna").length
        ? db.instituicaoExterna.findMany({ where: em(ids("InstituicaoExterna")), select: { id: true, sigla: true, nome: true } })
        : vazio<{ id: string; sigla: string | null; nome: string }>(),
      ids("CursoExterno").length
        ? db.cursoExterno.findMany({
            where: em(ids("CursoExterno")),
            select: { id: true, nome: true, instituicaoExternaId: true, instituicao: { select: { sigla: true, nome: true } } },
          })
        : vazio<{ id: string; nome: string; instituicaoExternaId: string; instituicao: { sigla: string | null; nome: string } }>(),
      ids("DisciplinaExterna").length
        ? db.disciplinaExterna.findMany({
            where: em(ids("DisciplinaExterna")),
            select: { id: true, codigo: true, nome: true, cursoExterno: { select: { nome: true, instituicaoExternaId: true } } },
          })
        : vazio<{ id: string; codigo: string | null; nome: string; cursoExterno: { nome: string; instituicaoExternaId: string } }>(),
    ]);

  const porId = <T extends { id: string }>(lista: T[]) => new Map(lista.map((x) => [x.id, x]));
  const mapas = {
    universidades: porId(universidades),
    cursos: porId(cursos),
    matrizes: porId(matrizes),
    periodos: porId(periodos),
    disciplinas: porId(disciplinas),
    ofertas: porId(ofertas),
    vinculos: porId(vinculos),
    equivalencias: porId(equivalencias),
    instituicoes: porId(instituicoes),
    cursosExt: porId(cursosExt),
    disciplinasExt: porId(disciplinasExt),
  };
  const nomeOferta = (o: { turma: string; disciplina: { codigo: string } }) => `${o.disciplina.codigo} turma ${o.turma}`;

  return (r) => {
    const antes = comoValores(r.valorAnterior);
    const depois = comoValores(r.valorNovo);
    const id = r.entidadeId;
    switch (r.entidade) {
      case "Universidade": {
        const u = mapas.universidades.get(id);
        return { rotulo: u ? { nome: u.sigla } : undefined, existe: Boolean(u) };
      }
      case "Curso": {
        const c = mapas.cursos.get(id);
        return { rotulo: c ? { nome: c.nome } : undefined, existe: Boolean(c) };
      }
      case "MatrizCurricular": {
        const m = mapas.matrizes.get(id);
        return { rotulo: m ? { nome: m.nome } : undefined, existe: Boolean(m) };
      }
      case "PeriodoLetivo": {
        const p = mapas.periodos.get(id);
        return { rotulo: p ? { nome: p.nome } : undefined, existe: Boolean(p) };
      }
      case "Disciplina": {
        const d = mapas.disciplinas.get(id);
        return { rotulo: d ? { nome: d.codigo, dentro: d.matriz.nome, matrizId: d.matrizCurricularId } : undefined, existe: Boolean(d) };
      }
      case "OfertaDisciplina": {
        const o = mapas.ofertas.get(id);
        return { rotulo: o ? { nome: nomeOferta(o), periodoId: o.periodoLetivoId } : undefined, existe: Boolean(o) };
      }
      case "CoordenacaoCurso": {
        const v = mapas.vinculos.get(id);
        return { rotulo: v ? { nome: v.usuario.email, dentro: v.curso.nome } : undefined, existe: Boolean(v) };
      }
      case "Equivalencia": {
        const e = mapas.equivalencias.get(id);
        if (!e) return { existe: false };
        const origem = e.itens.filter((i) => i.lado === "ORIGEM").map((i) => i.disciplina?.codigo).filter((x): x is string => Boolean(x));
        const equivalente = e.itens
          .filter((i) => i.lado === "EQUIVALENTE")
          .map((i) => i.disciplina?.codigo ?? (i.disciplinaExterna ? rotuloDaExterna(i.disciplinaExterna) : undefined))
          .filter((x): x is string => Boolean(x));
        const nome = origem.length && equivalente.length ? `${listaPorExtenso(origem)} com ${listaPorExtenso(equivalente)}` : undefined;
        return { rotulo: nome ? { nome, externa: e.escopo === "EXTERNA" } : undefined, existe: true };
      }
      case "InstituicaoExterna": {
        const i = mapas.instituicoes.get(id);
        return { rotulo: i ? { nome: i.sigla ?? i.nome } : undefined, existe: Boolean(i) };
      }
      case "CursoExterno": {
        const c = mapas.cursosExt.get(id);
        return {
          rotulo: c ? { nome: c.nome, dentro: c.instituicao.sigla ?? c.instituicao.nome, instituicaoId: c.instituicaoExternaId } : undefined,
          existe: Boolean(c),
        };
      }
      case "DisciplinaExterna": {
        const d = mapas.disciplinasExt.get(id);
        return {
          rotulo: d ? { nome: rotuloDaExterna(d), dentro: d.cursoExterno.nome, instituicaoId: d.cursoExterno.instituicaoExternaId } : undefined,
          existe: Boolean(d),
        };
      }
      case "HistoricoAlunoDisciplina": {
        const d = mapas.disciplinas.get(texto(depois?.disciplinaId) ?? texto(antes?.disciplinaId) ?? "");
        return { rotulo: d ? { nome: d.codigo, dentro: d.matriz.nome, matrizId: d.matrizCurricularId } : undefined, existe: false };
      }
      case "PlanejamentoAlunoOferta":
      case "FilaEspera": {
        const o = mapas.ofertas.get(texto(depois?.ofertaId) ?? texto(antes?.ofertaId) ?? "");
        return { rotulo: o ? { nome: nomeOferta(o), periodoId: o.periodoLetivoId } : undefined, existe: false };
      }
      case "PreRequisitoDisciplina": {
        const origem = mapas.disciplinas.get(texto(antes?.origemId) ?? "");
        const destino = mapas.disciplinas.get(texto(antes?.destinoId) ?? "");
        return { rotulo: origem && destino ? { nome: origem.codigo, dentro: destino.codigo } : undefined, existe: false };
      }
      default:
        return { existe: false };
    }
  };
}
