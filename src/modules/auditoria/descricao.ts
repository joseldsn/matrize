import type { CorDisciplina, Role } from "@prisma/client";

import { listaPorExtenso } from "@/lib/contagem";
import { nomeDaCor } from "@/lib/cor-disciplina";
import { diaLocal, horaLocal, rotuloDia } from "@/lib/datas";

import { fraseDaAcao, type Objeto, type Valores } from "./catalogo";

export interface RegistroAuditoria {
  id: string;
  usuarioId: string;
  acao: string;
  entidade: string;
  entidadeId: string;
  cursoId: string | null;
  valorAnterior: unknown;
  valorNovo: unknown;
  criadoEm: Date;
  usuario: { nome: string; email: string };
}

export interface RotuloObjeto {
  nome: string;
  dentro?: string;
  externa?: boolean;
  matrizId?: string;
  periodoId?: string;
  instituicaoId?: string;
}

export interface Mudanca {
  campo: string;
  antes: string;
  depois: string;
}

export interface LinkObjeto {
  rotulo: string;
  href: string;
}

export interface ItemTempo {
  id: string;
  dia: string;
  hora: string;
  quem: string;
  frase: string;
  link?: LinkObjeto;
  mudancas: Mudanca[];
}

export interface GrupoTempo {
  dia: string;
  rotulo: string;
  itens: ItemTempo[];
}

const CAMPOS: Record<string, string> = {
  nome: "Nome",
  sigla: "Sigla",
  cidade: "Cidade",
  estado: "UF",
  codigo: "Código",
  grau: "Grau",
  turno: "Turno",
  campus: "Campus",
  status: "Status",
  ativa: "Status",
  ativo: "Status",
  tipo: "Tipo",
  anoInicio: "Ano de início",
  qtdePeriodos: "Períodos",
  periodoRecomendado: "Período",
  cargaHoraria: "Carga horária",
  chTeorica: "Carga teórica",
  chPratica: "Carga prática",
  ementa: "Ementa",
  turma: "Turma",
  professor: "Professor(a)",
  sala: "Sala",
  horarios: "Horários",
  ano: "Ano",
  semestre: "Semestre",
  parecer: "Parecer",
  observacoes: "Observações",
  anoReferencia: "Ano de referência",
  periodoVisual: "Período no quadro",
  ordemVisual: "Posição no quadro",
  nota: "Nota",
  frequencia: "Frequência",
  periodoCursado: "Período cursado",
  anoIngresso: "Ano de ingresso",
  semestreIngresso: "Semestre de ingresso",
  origem: "Disciplinas de origem",
  equivalente: "Disciplinas equivalentes",
  cor: "Cor",
  statusValidacao: "Conferência",
};

const VALORES_ENUM: Record<string, string> = {
  RASCUNHO: "Rascunho",
  PUBLICADA: "Publicada",
  PUBLICADO: "Publicada",
  ARQUIVADA: "Arquivada",
  ARQUIVADO: "Arquivada",
  EM_ANALISE: "Em análise",
  APROVADA: "Aprovada",
  REJEITADA: "Rejeitada",
  REPROVADA: "Reprovada",
  CURSANDO: "Cursando",
  PENDENTE: "Pendente",
  OBRIGATORIA: "Obrigatória",
  OPTATIVA: "Optativa",
  OBRIGATORIO: "Obrigatório",
  RECOMENDADO: "Recomendado",
  CO_REQUISITO: "Correquisito",
  TOTAL: "Total",
  PARCIAL: "Parcial",
  PENDENTE_CONFERENCIA: "Pendente de conferência",
  OFICIAL_CONFERIDO: "Conferida",
  DADO_DEMO: "Dado de demonstração",
};

const LIMITE_TEXTO = 80;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function comoValores(v: unknown): Valores | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Valores) : null;
}

function valorLegivel(campo: string, v: unknown): string | undefined {
  if (campo === "cor") return typeof v === "string" && v ? nomeDaCor(v as CorDisciplina) : "Automática";
  if (v === null || v === undefined || v === "") return "Vazio";
  if (typeof v === "boolean") {
    if (campo === "ativa") return v ? "Ativa" : "Inativa";
    if (campo === "ativo") return v ? "Ativo" : "Inativo";
    return v ? "Sim" : "Não";
  }
  if (typeof v === "number") {
    if (campo === "cargaHoraria" || campo === "chTeorica" || campo === "chPratica") return `${v} h`;
    if (campo === "periodoRecomendado" || campo === "semestre" || campo === "periodoVisual" || campo === "semestreIngresso") return `${v}º`;
    if (campo === "horarios") return v === 1 ? "1 horário" : `${v} horários`;
    if (campo === "frequencia") return `${v}%`;
    return String(v);
  }
  if (typeof v === "string") {
    const t = v.trim();
    if (UUID.test(t)) return undefined;
    if (VALORES_ENUM[t]) return VALORES_ENUM[t];
    return t.length > LIMITE_TEXTO ? `${t.slice(0, LIMITE_TEXTO - 1).trimEnd()}…` : t;
  }
  if (Array.isArray(v) && v.every((x) => typeof x === "string")) {
    return v.length ? listaPorExtenso(v as string[]) : "Vazio";
  }
  return undefined;
}

export function mudancasDoRegistro(antes: Valores | null, depois: Valores | null): Mudanca[] {
  if (!antes || !depois) return [];
  const lista: Mudanca[] = [];
  for (const chave of Object.keys(depois)) {
    if (!(chave in antes)) continue;
    const campo = CAMPOS[chave];
    if (!campo) continue;
    const a = valorLegivel(chave, antes[chave]);
    const d = valorLegivel(chave, depois[chave]);
    if (a === undefined || d === undefined || a === d) continue;
    lista.push({ campo, antes: a, depois: d });
  }
  return lista;
}

const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const codigos = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !UUID.test(x)) : []);

export function objetoDosValores(entidade: string, antes: Valores | null, depois: Valores | null): Omit<Objeto, "antes" | "depois"> {
  const v = (chave: string) => texto(depois?.[chave]) ?? texto(antes?.[chave]);
  switch (entidade) {
    case "Universidade":
    case "InstituicaoExterna":
      return { nome: v("sigla") ?? v("nome") };
    case "CoordenacaoCurso":
      return { nome: v("usuarioEmail"), dentro: v("cursoNome") };
    case "Disciplina":
    case "DisciplinaExterna":
      return { nome: v("codigo") ?? v("nome"), dentro: entidade === "DisciplinaExterna" ? v("curso") : undefined };
    case "CursoExterno":
      return { nome: v("nome"), dentro: v("instituicao") };
    case "PreRequisitoDisciplina":
      return { nome: v("origem"), dentro: v("destino") };
    case "FilaEspera": {
      const codigo = v("codigo");
      const turma = v("turma");
      return { nome: codigo && turma ? `${codigo} turma ${turma}` : undefined };
    }
    case "Equivalencia": {
      const base = depois ?? antes;
      const origem = codigos(base?.origem);
      const equivalente = codigos(base?.equivalente);
      return {
        nome: origem.length && equivalente.length ? `${listaPorExtenso(origem)} com ${listaPorExtenso(equivalente)}` : undefined,
        externa: texto(base?.escopo) === "EXTERNA",
      };
    }
    default:
      return { nome: v("nome") };
  }
}

/**
 * Link para o objeto, só para quem pode abrir a tela dele. Como a administração não abre as telas da
 * coordenação (/403), o registro de um período não leva link na auditoria geral.
 */
export function linkDoObjeto(
  perfil: Role,
  entidade: string,
  entidadeId: string,
  existe: boolean,
  rotulo?: RotuloObjeto,
): LinkObjeto | undefined {
  if (!existe) return undefined;
  if (perfil === "ADMIN_GERAL") {
    if (entidade === "Universidade") return { rotulo: "Ver universidade", href: `/admin/universidades/${entidadeId}` };
    if (entidade === "Curso") return { rotulo: "Ver curso", href: `/admin/cursos/${entidadeId}` };
    return undefined;
  }
  if (perfil !== "COORDENACAO") return undefined;
  const instituicoes = "/coordenacao/equivalencias/instituicoes";
  switch (entidade) {
    case "MatrizCurricular":
      return { rotulo: "Ver matriz", href: `/coordenacao/matriz/${entidadeId}` };
    case "Disciplina":
      return rotulo?.matrizId ? { rotulo: "Ver disciplina", href: `/coordenacao/matriz/${rotulo.matrizId}?disciplina=${entidadeId}` } : undefined;
    case "PeriodoLetivo":
      return { rotulo: "Ver oferta", href: `/coordenacao/horarios/${entidadeId}` };
    case "OfertaDisciplina":
      return rotulo?.periodoId ? { rotulo: "Ver turma", href: `/coordenacao/horarios/${rotulo.periodoId}?oferta=${entidadeId}` } : undefined;
    case "Equivalencia":
      return rotulo?.externa
        ? { rotulo: "Ver análise", href: `/coordenacao/equivalencias/externas/${entidadeId}` }
        : { rotulo: "Ver equivalência", href: `/coordenacao/equivalencias/${entidadeId}` };
    case "InstituicaoExterna":
      return { rotulo: "Ver instituição", href: `${instituicoes}/${entidadeId}` };
    case "CursoExterno":
      return rotulo?.instituicaoId ? { rotulo: "Ver curso", href: `${instituicoes}/${rotulo.instituicaoId}?curso=${entidadeId}` } : undefined;
    case "DisciplinaExterna":
      return rotulo?.instituicaoId
        ? { rotulo: "Ver disciplina", href: `${instituicoes}/${rotulo.instituicaoId}?disciplina=${entidadeId}` }
        : undefined;
    default:
      return undefined;
  }
}

export function descreverRegistro(
  r: RegistroAuditoria,
  op: { objeto?: RotuloObjeto; voce?: string; link?: LinkObjeto } = {},
): ItemTempo {
  const antes = comoValores(r.valorAnterior);
  const depois = comoValores(r.valorNovo);
  const pelosValores = objetoDosValores(r.entidade, antes, depois);
  const objeto: Objeto = {
    nome: op.objeto?.nome ?? pelosValores.nome,
    dentro: op.objeto?.dentro ?? pelosValores.dentro,
    externa: op.objeto?.externa ?? pelosValores.externa,
    antes,
    depois,
  };
  return {
    id: r.id,
    dia: diaLocal(r.criadoEm),
    hora: horaLocal(r.criadoEm),
    quem: op.voce && op.voce === r.usuarioId ? "Você" : r.usuario.nome,
    frase: fraseDaAcao(r.acao, objeto),
    link: op.link,
    mudancas: mudancasDoRegistro(antes, depois),
  };
}

export function agruparPorDia(itens: ItemTempo[], hoje: string): GrupoTempo[] {
  const grupos: GrupoTempo[] = [];
  for (const item of itens) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.dia === item.dia) ultimo.itens.push(item);
    else grupos.push({ dia: item.dia, rotulo: rotuloDia(item.dia, hoje), itens: [item] });
  }
  return grupos;
}
