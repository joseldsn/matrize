import { listaPorExtenso } from "@/lib/contagem";
import { cumpridasPorEquivalencia, type AvisoEquivalencia, type Cumprimento, type EquivalenciaDaMatriz } from "@/lib/equivalencia-cumprida";
import { disciplinasBloqueadas, disciplinasLiberadas, type Aresta } from "@/lib/grafo";
import { derivarProgresso, motivoDoBloqueio, type ProgressoDisciplina } from "@/lib/historico-derivacao";
import {
  cargaExigida,
  type CamposCargaExigida,
  type CargaExigida,
  type DisciplinaMatriz,
  type RelacaoMatriz,
} from "@/modules/matrizes/visao";

export type { ProgressoDisciplina };
export {
  agruparPorPeriodo,
  contagemPorTipo,
  relacoesDaDisciplina,
  type CamposCargaExigida,
  type CargaExigida,
  type DisciplinaMatriz,
  type FiltroRelacao,
  type GrupoPeriodo,
  type RelacaoMatriz,
  type Vizinho,
} from "@/modules/matrizes/visao";

export type StatusRegistro = "APROVADA" | "REPROVADA" | "CURSANDO";

export interface RegistroAluno {
  status: StatusRegistro;
  nota: number | null;
  frequencia: number | null;
  periodoCursado: string | null;
  situacaoDocumento?: string | null;
}

export interface DisciplinaComProgresso extends DisciplinaMatriz {
  progresso: ProgressoDisciplina;
  registro: RegistroAluno | null;
  porEquivalencia: Cumprimento | null;
  avisosEquivalencia: AvisoEquivalencia[];
  faltando: string[];
  motivoBloqueio: string | null;
  requisitosPendentes: string[];
}

interface ResumoObrigatorias {
  total: number;
  aprovadas: number;
  cursando: number;
  reprovadas: number;
  podeCursar: number;
  bloqueadas: number;
  restantes: number;
  horas: number;
  horasAprovadas: number;
  horasCursando: number;
}

interface ResumoOptativas {
  total: number;
  aprovadas: number;
  cursando: number;
  horasAprovadas: number;
  horasCursando: number;
}

export interface ResumoProgresso {
  obrigatorias: ResumoObrigatorias;
  optativas: ResumoOptativas;
  exigida: CargaExigida;
  horasCumpridas: number;
  horasCursando: number;
}

export type Registros = Readonly<Record<string, RegistroAluno>>;

export interface EquivalenciasDoAluno {
  lista: EquivalenciaDaMatriz[];
  registros: Registros;
}

const SEM_CAMPOS: CamposCargaExigida = { chExigida: null, chOptativas: null, chComplementares: null };
export const SEM_EQUIVALENCIAS: EquivalenciasDoAluno = { lista: [], registros: {} };

interface Efetivo {
  status: StatusRegistro;
  porEquivalencia: Cumprimento | null;
}

function statusEfetivos(registros: Registros, cumpridas: Readonly<Record<string, Cumprimento>>): Map<string, Efetivo> {
  const r = new Map<string, Efetivo>();
  for (const [id, x] of Object.entries(registros)) r.set(id, { status: x.status, porEquivalencia: null });
  for (const [id, c] of Object.entries(cumpridas)) {
    const direto = registros[id]?.status;
    if (direto === "APROVADA" || (direto === "CURSANDO" && c.status === "CURSANDO")) continue;
    r.set(id, { status: c.status, porEquivalencia: c });
  }
  return r;
}

export function derivarMatrizDoAluno(
  disciplinas: readonly DisciplinaMatriz[],
  relacoes: readonly RelacaoMatriz[],
  registros: Registros,
  campos: CamposCargaExigida = SEM_CAMPOS,
  equivalencias: EquivalenciasDoAluno = SEM_EQUIVALENCIAS,
): { disciplinas: DisciplinaComProgresso[]; resumo: ResumoProgresso } {
  const { cumpridas, avisos } = cumpridasPorEquivalencia(equivalencias.lista, { ...equivalencias.registros, ...registros });
  const efetivos = statusEfetivos(registros, cumpridas);
  const aprovadas = new Set<string>();
  const cursando = new Set<string>();
  for (const [id, e] of efetivos) {
    if (e.status === "APROVADA") aprovadas.add(id);
    else if (e.status === "CURSANDO") cursando.add(id);
  }
  const nos = disciplinas.map((d) => d.id);
  const arestas: Aresta[] = relacoes.map((r) => ({ origem: r.origemId, destino: r.destinoId, tipo: r.tipo }));
  const liberadas = disciplinasLiberadas(nos, arestas, aprovadas, cursando);
  const bloqueadas = disciplinasBloqueadas(nos, arestas, aprovadas, cursando);
  const codigoPorId = new Map(disciplinas.map((d) => [d.id, d.codigo]));

  const lista = disciplinas.map((d): DisciplinaComProgresso => {
    const registro = registros[d.id] ?? null;
    const efetivo = efetivos.get(d.id) ?? null;
    const progresso = derivarProgresso({ id: d.id, registro: efetivo }, liberadas, bloqueadas);
    const faltandoIds = progresso === "BLOQUEADA" ? (bloqueadas.get(d.id) ?? []) : [];
    return {
      ...d,
      progresso,
      registro,
      porEquivalencia: efetivo?.porEquivalencia ?? null,
      avisosEquivalencia: progresso === "APROVADA" ? [] : (avisos[d.id] ?? []),
      faltando: faltandoIds.map((id) => codigoPorId.get(id)).filter((c): c is string => Boolean(c)),
      motivoBloqueio: progresso === "BLOQUEADA" ? motivoDoBloqueio(faltandoIds, codigoPorId) : null,
      requisitosPendentes: [],
    };
  });

  const obrigatorias = lista.filter((d) => !d.optativa);
  const optativas = lista.filter((d) => d.optativa);
  const conta = (xs: DisciplinaComProgresso[], p: ProgressoDisciplina) => xs.filter((d) => d.progresso === p).length;
  const horasDe = (xs: DisciplinaComProgresso[], p?: ProgressoDisciplina) =>
    xs.filter((d) => !p || d.progresso === p).reduce((s, d) => s + d.cargaHoraria, 0);

  const obrig: ResumoObrigatorias = {
    total: obrigatorias.length,
    aprovadas: conta(obrigatorias, "APROVADA"),
    cursando: conta(obrigatorias, "CURSANDO"),
    reprovadas: conta(obrigatorias, "REPROVADA"),
    podeCursar: conta(obrigatorias, "LIBERADA"),
    bloqueadas: conta(obrigatorias, "BLOQUEADA"),
    restantes: 0,
    horas: horasDe(obrigatorias),
    horasAprovadas: horasDe(obrigatorias, "APROVADA"),
    horasCursando: horasDe(obrigatorias, "CURSANDO"),
  };
  obrig.restantes = Math.max(obrig.total - obrig.aprovadas - obrig.cursando, 0);
  const opt: ResumoOptativas = {
    total: optativas.length,
    aprovadas: conta(optativas, "APROVADA"),
    cursando: conta(optativas, "CURSANDO"),
    horasAprovadas: horasDe(optativas, "APROVADA"),
    horasCursando: horasDe(optativas, "CURSANDO"),
  };
  const exigida = cargaExigida(campos, obrig.horas);
  const minimo = exigida.optativas ?? 0;
  const optativasQueContam = Math.min(opt.horasAprovadas, minimo);
  const resumo: ResumoProgresso = {
    obrigatorias: obrig,
    optativas: opt,
    exigida,
    horasCumpridas: obrig.horasAprovadas + optativasQueContam,
    horasCursando: obrig.horasCursando + Math.min(opt.horasCursando, minimo - optativasQueContam),
  };
  return { disciplinas: lista.map((d) => ({ ...d, requisitosPendentes: requisitosPendentes(d, lista, resumo.horasCumpridas) })), resumo };
}

const horas = (n: number) => `${n.toLocaleString("pt-BR")} h`;

function requisitosPendentes(d: DisciplinaComProgresso, lista: readonly DisciplinaComProgresso[], horasCumpridas: number): string[] {
  if (d.progresso === "APROVADA" || d.progresso === "CURSANDO") return [];
  const r: string[] = [];
  if (d.chVencidaMinima && horasCumpridas < d.chVencidaMinima) {
    r.push(
      `Exige ${horas(d.chVencidaMinima)} integralizadas (requisito do currículo). Pelas aprovadas na sua matriz, você tem ${horas(horasCumpridas)}.`,
    );
  }
  const n = d.periodosVencidosMinimo;
  const faltam = n
    ? lista.filter((x) => x.id !== d.id && !x.optativa && x.periodo <= n && x.progresso !== "APROVADA").map((x) => x.codigo)
    : [];
  if (n && faltam.length) {
    const quais =
      faltam.length > 3 ? `Faltam ${faltam.length} delas.` : `${faltam.length === 1 ? "Falta" : "Faltam"} ${listaPorExtenso(faltam)}.`;
    r.push(`Exige todas as obrigatórias até o ${n}º período (requisito do currículo). ${quais}`);
  }
  return r;
}

export function visivelNaMatriz(
  d: { optativa: boolean; registro: RegistroAluno | null; porEquivalencia?: Cumprimento | null },
  mostrarOptativas: boolean,
): boolean {
  return !d.optativa || mostrarOptativas || d.registro !== null || Boolean(d.porEquivalencia);
}

export type FiltroStatus = "todas" | "pode-cursar" | "cursando" | "aprovadas" | "reprovadas" | "bloqueadas";

const PROGRESSO_DO_FILTRO: Record<Exclude<FiltroStatus, "todas">, ProgressoDisciplina> = {
  "pode-cursar": "LIBERADA",
  cursando: "CURSANDO",
  aprovadas: "APROVADA",
  reprovadas: "REPROVADA",
  bloqueadas: "BLOQUEADA",
};

export const ROTULO_FILTRO: Record<FiltroStatus, string> = {
  todas: "Todas",
  "pode-cursar": "Pode cursar",
  cursando: "Cursando",
  aprovadas: "Aprovadas",
  reprovadas: "Reprovadas",
  bloqueadas: "Bloqueadas",
};

export const FILTROS_STATUS: FiltroStatus[] = ["todas", "pode-cursar", "cursando", "aprovadas", "reprovadas", "bloqueadas"];

export function lerFiltroStatus(valor: string | null | undefined): FiltroStatus {
  return FILTROS_STATUS.includes(valor as FiltroStatus) ? (valor as FiltroStatus) : "todas";
}

export function passaNoFiltro(d: { progresso: ProgressoDisciplina }, filtro: FiltroStatus): boolean {
  return filtro === "todas" || d.progresso === PROGRESSO_DO_FILTRO[filtro];
}

export function contarPorFiltro(disciplinas: readonly { progresso: ProgressoDisciplina }[]): Record<FiltroStatus, number> {
  const r = Object.fromEntries(FILTROS_STATUS.map((f) => [f, 0])) as Record<FiltroStatus, number>;
  for (const d of disciplinas) {
    r.todas += 1;
    for (const f of FILTROS_STATUS) if (f !== "todas" && passaNoFiltro(d, f)) r[f] += 1;
  }
  return r;
}

export function passaramAPodeCursar(
  antes: readonly DisciplinaComProgresso[],
  depois: readonly DisciplinaComProgresso[],
): string[] {
  const eram = new Set(antes.filter((d) => d.progresso === "LIBERADA").map((d) => d.id));
  return depois.filter((d) => d.progresso === "LIBERADA" && !eram.has(d.id)).map((d) => d.codigo);
}
