import { listaPorExtenso } from "./contagem";
import { marcaDoDocumento, type ProgressoDisciplina } from "./historico-derivacao";

export type StatusCumprido = "APROVADA" | "CURSANDO";

export interface DisciplinaDaEquivalencia {
  id: string;
  codigo: string;
  nome: string;
  cursoId: string;
  cargaHoraria: number;
}

export interface EquivalenciaDaMatriz {
  id: string;
  tipo: "TOTAL" | "PARCIAL";
  origem: DisciplinaDaEquivalencia[];
  equivalentes: DisciplinaDaEquivalencia[];
}

export interface RegistroParaEquivalencia {
  status: "APROVADA" | "REPROVADA" | "CURSANDO";
  periodoCursado: string | null;
  situacaoDocumento?: string | null;
}

export interface Cursada {
  id: string;
  codigo: string;
  nome: string;
  status: StatusCumprido;
  periodoCursado: string | null;
}

export interface Cumprimento {
  status: StatusCumprido;
  equivalenciaId: string;
  via: Cursada[];
}

export type MotivoAviso = "parcial" | "outro-curso" | "incompleta" | "ja-usada";

export interface AvisoEquivalencia {
  equivalenciaId: string;
  motivo: MotivoAviso;
  cursadas: Cursada[];
  faltam: Array<{ codigo: string; nome: string }>;
  aproveita: string[];
}

export interface SituacaoPorEquivalencia {
  cumpridas: Record<string, Cumprimento>;
  avisos: Record<string, AvisoEquivalencia[]>;
}

function cursada(
  d: DisciplinaDaEquivalencia,
  r: RegistroParaEquivalencia | undefined,
): Cursada | null {
  if (!r || r.status === "REPROVADA") return null;
  return {
    id: d.id,
    codigo: d.codigo,
    nome: d.nome,
    status: r.status,
    periodoCursado: r.periodoCursado,
  };
}

export function podeCumprir(e: EquivalenciaDaMatriz, origem: DisciplinaDaEquivalencia): boolean {
  return e.tipo === "TOTAL" && e.equivalentes.every((d) => d.cursoId === origem.cursoId);
}

function motivoDoAviso(
  e: EquivalenciaDaMatriz,
  origem: DisciplinaDaEquivalencia,
  completa: boolean,
): MotivoAviso | null {
  if (e.tipo !== "TOTAL") return "parcial";
  if (!podeCumprir(e, origem)) return "outro-curso";
  return completa ? null : "incompleta";
}

interface Disputa {
  equivalenciaId: string;
  via: Cursada[];
  status: StatusCumprido;
  abertas: DisciplinaDaEquivalencia[];
}

const horasDe = (ds: readonly DisciplinaDaEquivalencia[]) =>
  ds.reduce((soma, d) => soma + d.cargaHoraria, 0);
const menorCodigo = (ds: readonly DisciplinaDaEquivalencia[]) =>
  ds.map((d) => d.codigo).sort()[0] ?? "";

function ordemDaDisputa(a: Disputa, b: Disputa): number {
  return (
    Number(b.status === "APROVADA") - Number(a.status === "APROVADA") ||
    horasDe(b.abertas) - horasDe(a.abertas) ||
    menorCodigo(a.abertas).localeCompare(menorCodigo(b.abertas)) ||
    a.equivalenciaId.localeCompare(b.equivalenciaId)
  );
}

function resolvidaNoRegistro(r: RegistroParaEquivalencia | undefined, status: StatusCumprido) {
  return r?.status === "APROVADA" || (r?.status === "CURSANDO" && status === "CURSANDO");
}

export function cumpridasPorEquivalencia(
  equivalencias: readonly EquivalenciaDaMatriz[],
  registros: Readonly<Record<string, RegistroParaEquivalencia>>,
): SituacaoPorEquivalencia {
  const cumpridas: Record<string, Cumprimento> = {};
  const avisos: Record<string, AvisoEquivalencia[]> = {};
  const disputas: Disputa[] = [];
  const lancadas: Array<{ origem: DisciplinaDaEquivalencia; via: Cursada[] }> = [];
  for (const e of equivalencias) {
    const lidas = e.equivalentes.map((d) => cursada(d, registros[d.id]));
    const via = lidas.filter((c): c is Cursada => c !== null);
    if (!via.length) continue;
    const completa = via.length === e.equivalentes.length;
    const status: StatusCumprido = via.every((c) => c.status === "APROVADA")
      ? "APROVADA"
      : "CURSANDO";
    const abertas: DisciplinaDaEquivalencia[] = [];
    for (const o of e.origem) {
      const motivo = motivoDoAviso(e, o, completa);
      if (motivo) {
        const faltam = motivo === "incompleta" ? e.equivalentes.filter((_, i) => !lidas[i]) : [];
        (avisos[o.id] ??= []).push({
          equivalenciaId: e.id,
          motivo,
          cursadas: via,
          faltam: faltam.map(({ codigo, nome }) => ({ codigo, nome })),
          aproveita: [],
        });
        continue;
      }
      const registro = registros[o.id];
      const lancada =
        registro?.status === "APROVADA" &&
        marcaDoDocumento(registro.situacaoDocumento) === "equivalencia";
      if (lancada) lancadas.push({ origem: o, via });
      else if (!resolvidaNoRegistro(registro, status)) abertas.push(o);
    }
    if (abertas.length) disputas.push({ equivalenciaId: e.id, via, status, abertas });
  }

  const gastas = new Map<string, string[]>();
  const gastar = (via: readonly Cursada[], codigos: readonly string[]) => {
    for (const c of via) gastas.set(c.id, [...(gastas.get(c.id) ?? []), ...codigos]);
  };
  const vistas = new Set<string>();
  for (const { origem, via } of lancadas) {
    if (vistas.has(origem.id)) continue;
    vistas.add(origem.id);
    gastar(via, [origem.codigo]);
  }

  const sobras: Array<{ origemId: string; aviso: AvisoEquivalencia }> = [];
  for (const { equivalenciaId, via, status, abertas } of [...disputas].sort(ordemDaDisputa)) {
    const livres = abertas.filter((o) => !cumpridas[o.id]);
    if (!livres.length) continue;
    const ocupadas = via.filter((c) => gastas.has(c.id));
    if (ocupadas.length) {
      const aproveita = [...new Set(ocupadas.flatMap((c) => gastas.get(c.id) ?? []))];
      for (const o of livres)
        sobras.push({
          origemId: o.id,
          aviso: { equivalenciaId, motivo: "ja-usada", cursadas: ocupadas, faltam: [], aproveita },
        });
      continue;
    }
    for (const o of livres) cumpridas[o.id] = { status, equivalenciaId, via };
    gastar(
      via,
      livres.map((o) => o.codigo),
    );
  }
  for (const { origemId, aviso } of sobras)
    if (!cumpridas[origemId]) (avisos[origemId] ??= []).push(aviso);
  return { cumpridas, avisos };
}

export function equivalentesQueCumprem(equivalencias: readonly EquivalenciaDaMatriz[]): Array<{
  id: string;
  codigo: string;
  nome: string;
  valePara: Array<{ codigo: string; nome: string }>;
}> {
  const porId = new Map<
    string,
    { id: string; codigo: string; nome: string; valePara: Array<{ codigo: string; nome: string }> }
  >();
  for (const e of equivalencias) {
    const origem = e.origem
      .filter((o) => podeCumprir(e, o))
      .map(({ codigo, nome }) => ({ codigo, nome }));
    if (!origem.length) continue;
    for (const q of e.equivalentes) {
      const atual = porId.get(q.id) ?? { id: q.id, codigo: q.codigo, nome: q.nome, valePara: [] };
      for (const o of origem)
        if (!atual.valePara.some((x) => x.codigo === o.codigo)) atual.valePara.push(o);
      porId.set(q.id, atual);
    }
  }
  return [...porId.values()];
}

export function comTurmasEquivalentes<T extends { ofertaId: string; como?: string }>(
  turmas: Readonly<Record<string, T[]>>,
  equivalencias: readonly EquivalenciaDaMatriz[],
): Record<string, T[]> {
  const r: Record<string, T[]> = { ...turmas };
  for (const e of equivalencias)
    for (const o of e.origem) {
      if (!podeCumprir(e, o)) continue;
      for (const q of e.equivalentes) {
        if (q.codigo === o.codigo) continue;
        const ja = new Set((r[o.codigo] ?? []).map((t) => t.ofertaId));
        const novas = (turmas[q.codigo] ?? []).filter((t) => !ja.has(t.ofertaId));
        if (novas.length)
          r[o.codigo] = [...(r[o.codigo] ?? []), ...novas.map((t) => ({ ...t, como: q.codigo }))];
      }
    }
  return r;
}

export interface ValeComo {
  progresso: ProgressoDisciplina;
  origem: Array<{ codigo: string; nome: string }>;
  junto: string[];
  alternativas: boolean;
}

const PRIORIDADE: ProgressoDisciplina[] = [
  "LIBERADA",
  "REPROVADA",
  "PENDENTE",
  "CURSANDO",
  "BLOQUEADA",
  "APROVADA",
];

export function situacaoDasEquivalentes(
  derivadas: readonly {
    id: string;
    codigo: string;
    nome: string;
    progresso: ProgressoDisciplina;
  }[],
  equivalencias: readonly EquivalenciaDaMatriz[],
): Record<string, ValeComo> {
  const porId = new Map(derivadas.map((d) => [d.id, d]));
  const r: Record<string, ValeComo> = {};
  for (const e of equivalencias) {
    const origem = e.origem.flatMap((o) => {
      const d = porId.get(o.id);
      return d && podeCumprir(e, o) ? [d] : [];
    });
    if (!origem.length) continue;
    for (const q of e.equivalentes) {
      const atual = r[q.codigo];
      const progressos = [...origem.map((d) => d.progresso), ...(atual ? [atual.progresso] : [])];
      const nomes = [
        ...(atual?.origem ?? []),
        ...origem.map(({ codigo, nome }) => ({ codigo, nome })),
      ];
      r[q.codigo] = {
        progresso: PRIORIDADE.find((p) => progressos.includes(p)) ?? "PENDENTE",
        origem: nomes.filter((n, i) => nomes.findIndex((x) => x.codigo === n.codigo) === i),
        junto: [
          ...new Set([
            ...(atual?.junto ?? []),
            ...e.equivalentes.filter((x) => x.id !== q.id).map((x) => x.codigo),
          ]),
        ],
        alternativas:
          Boolean(atual?.alternativas) ||
          Boolean(atual && origem.some((o) => !atual.origem.some((x) => x.codigo === o.codigo))),
      };
    }
  }
  return r;
}

export function textoValeComo(
  v: Pick<ValeComo, "origem" | "junto"> & Partial<Pick<ValeComo, "alternativas">>,
): string {
  const nomes = v.origem.map((o) => `${o.codigo} ${o.nome}`);
  const origem = v.alternativas ? nomes.join(" ou ") : listaPorExtenso(nomes);
  return `Vale como ${origem}${v.junto.length ? `, junto com ${listaPorExtenso(v.junto)}` : ""}.`;
}
