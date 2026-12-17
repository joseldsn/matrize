import type { StatusPeriodo } from "@prisma/client";

import { listaPorExtenso, plural } from "@/lib/contagem";

import type { DisciplinaRef, HorarioPrevia, ItemOfertaPrevia, OfertaExistente, StatusMatch } from "./service";
import { diferencasDaTurma, ordemForaDoRelatorio, type DadosDaTurma, type MudancaDaTurma, type TurmaForaDoRelatorio } from "./sincronizar";

export type ModoImportacaoOfertas = "criar" | "complementar" | "arquivado";

export function modoDaImportacaoOfertas(existente: { status: StatusPeriodo } | null): ModoImportacaoOfertas {
  if (!existente) return "criar";
  return existente.status === "ARQUIVADO" ? "arquivado" : "complementar";
}

export function rotuloAplicarOfertas(modo: ModoImportacaoOfertas, n: number, soAtualizadas = 0): string {
  if (modo === "criar") return n > 0 ? `Criar oferta e importar ${n}` : "Criar oferta e importar";
  if (soAtualizadas > 0) return `Atualizar ${plural(soAtualizadas, "turma", "turmas")}`;
  return n > 0 ? `Complementar oferta com ${n}` : "Complementar oferta";
}

export const rotuloRegistrarRelatorio = (data: string | null) => (data ? `Registrar relatório de ${data}` : "Registrar relatório");

export function resumoDaSelecao(novas: number, atualizadas: number, longo: boolean): string {
  const partes = [
    novas > 0 || atualizadas === 0
      ? plural(novas, longo ? "turma selecionada" : "selecionada", longo ? "turmas selecionadas" : "selecionadas")
      : null,
    atualizadas > 0 ? plural(atualizadas, longo ? "turma a atualizar" : "a atualizar", longo ? "turmas a atualizar" : "a atualizar") : null,
  ];
  return listaPorExtenso(partes.filter((p): p is string => p !== null));
}

export const TURMA_MAX = 20;

export interface TurmaRevisao {
  chave: string;
  turma: string;
  incluir: boolean;
  professor: string | null;
  sala: string | null;
  vagas: number | null;
  vagasOcupadas: number | null;
  escopo: string | null;
  horarios: HorarioPrevia[];
  avisos: string[];
}

export interface DisciplinaRevisao {
  codigo: string;
  nome: string;
  status: StatusMatch;
  vinculo: string;
  automatico: DisciplinaRef | null;
  sugestoes: DisciplinaRef[];
  multiplasGrades: boolean;
  turmas: TurmaRevisao[];
}

export function normalizarTurma(s: string): string {
  return s.toUpperCase().slice(0, TURMA_MAX);
}

export function montarRevisao(itens: readonly ItemOfertaPrevia[]): DisciplinaRevisao[] {
  const porCodigo = new Map<string, DisciplinaRevisao>();
  itens.forEach((i, n) => {
    let d = porCodigo.get(i.codigoPdf);
    if (!d) {
      d = {
        codigo: i.codigoPdf,
        nome: i.nomePdf,
        status: i.status,
        vinculo: i.disciplina?.id ?? i.sugestoes[0]?.id ?? "",
        automatico: i.disciplina,
        sugestoes: i.sugestoes,
        multiplasGrades: i.multiplasGrades,
        turmas: [],
      };
      porCodigo.set(i.codigoPdf, d);
    }
    const porCodigoExato = i.status === "ENCONTRADA" || i.status === "NOME_DIVERGENTE";
    d.turmas.push({
      chave: `${n}-${i.codigoPdf}-${i.turma ?? ""}`,
      turma: normalizarTurma(i.turma ?? ""),
      incluir: porCodigoExato && !i.jaExiste && Boolean(i.turma),
      professor: i.professor,
      sala: i.sala,
      vagas: i.vagas,
      vagasOcupadas: i.vagasOcupadas,
      escopo: i.escopo,
      horarios: i.horarios,
      avisos: i.avisos,
    });
  });
  return [...porCodigo.values()];
}

const chave = (disciplinaId: string, turma: string) => `${disciplinaId}|${turma.trim().toUpperCase()}`;

export type ChavesExistentes = Pick<ReadonlySet<string>, "has">;

export function existentesDe<T extends { disciplinaId: string; turma: string }>(ofertas: readonly T[]): Map<string, T> {
  return new Map(ofertas.map((o) => [chave(o.disciplinaId, o.turma), o]));
}

export type SituacaoTurma = "nova" | "sem-vinculo" | "ja-existe";

export function situacaoDaTurma(d: DisciplinaRevisao, t: TurmaRevisao, existentes: ChavesExistentes): SituacaoTurma {
  if (!d.vinculo) return "sem-vinculo";
  return existentes.has(chave(d.vinculo, t.turma)) ? "ja-existe" : "nova";
}

export function entraNaImportacao(d: DisciplinaRevisao, t: TurmaRevisao, existentes: ChavesExistentes): boolean {
  return t.incluir && t.turma.trim() !== "" && situacaoDaTurma(d, t, existentes) === "nova";
}

export function turmasMarcaveis(d: DisciplinaRevisao, existentes: ChavesExistentes): TurmaRevisao[] {
  return d.turmas.filter((t) => t.turma.trim() !== "" && situacaoDaTurma(d, t, existentes) === "nova");
}

export function marcacaoDaDisciplina(d: DisciplinaRevisao, existentes: ChavesExistentes): "todas" | "algumas" | "nenhuma" | "indisponivel" {
  const marcaveis = turmasMarcaveis(d, existentes);
  if (marcaveis.length === 0) return "indisponivel";
  const n = marcaveis.filter((t) => t.incluir).length;
  return n === 0 ? "nenhuma" : n === marcaveis.length ? "todas" : "algumas";
}

export function marcarDisciplina(d: DisciplinaRevisao, existentes: ChavesExistentes, incluir: boolean): DisciplinaRevisao {
  const marcaveis = new Set(turmasMarcaveis(d, existentes).map((t) => t.chave));
  return { ...d, turmas: d.turmas.map((t) => (marcaveis.has(t.chave) ? { ...t, incluir } : t)) };
}

export function trocarVinculo(d: DisciplinaRevisao, vinculo: string, existentes: ChavesExistentes): DisciplinaRevisao {
  const nova = { ...d, vinculo };
  return d.vinculo || !vinculo ? nova : marcarDisciplina(nova, existentes, true);
}

export function contarSelecionadas(ds: readonly DisciplinaRevisao[], existentes: ChavesExistentes): number {
  return ds.reduce((s, d) => s + d.turmas.filter((t) => entraNaImportacao(d, t, existentes)).length, 0);
}

export function disciplinasDeFora(ds: readonly DisciplinaRevisao[], existentes: ChavesExistentes): number {
  return ds.filter(
    (d) =>
      !d.turmas.some((t) => entraNaImportacao(d, t, existentes)) &&
      !d.turmas.every((t) => situacaoDaTurma(d, t, existentes) === "ja-existe"),
  ).length;
}

const dadosDaRevisao = (t: TurmaRevisao): DadosDaTurma => ({
  professor: t.professor,
  sala: t.sala,
  vagas: t.vagas,
  vagasOcupadas: t.vagasOcupadas,
  escopoMatricula: t.escopo,
  horarios: t.horarios,
});

export function existenteDaTurma<T>(d: DisciplinaRevisao, t: TurmaRevisao, existentes: ReadonlyMap<string, T>): T | undefined {
  return d.vinculo ? existentes.get(chave(d.vinculo, t.turma)) : undefined;
}

export function mudancasDaTurma(d: DisciplinaRevisao, t: TurmaRevisao, existentes: ReadonlyMap<string, DadosDaTurma>): MudancaDaTurma[] {
  const hoje = existenteDaTurma(d, t, existentes);
  return hoje ? diferencasDaTurma(hoje, dadosDaRevisao(t)) : [];
}

export function contarComMudanca(ds: readonly DisciplinaRevisao[], existentes: ReadonlyMap<string, DadosDaTurma>): number {
  return ds.reduce((s, d) => s + d.turmas.filter((t) => mudancasDaTurma(d, t, existentes).length > 0).length, 0);
}

export function turmasForaDoRelatorio(ds: readonly DisciplinaRevisao[], ofertas: readonly OfertaExistente[]): TurmaForaDoRelatorio[] {
  const noRelatorio = new Set(ds.flatMap((d) => (d.vinculo ? d.turmas.map((t) => chave(d.vinculo, t.turma)) : [])));
  return ofertas
    .filter((o) => o.ativa && !noRelatorio.has(chave(o.disciplinaId, o.turma)))
    .map((o) => ({ codigo: o.codigo, turma: o.turma, alunosNaSemana: o.alunosNaSemana }))
    .sort(ordemForaDoRelatorio);
}

export interface ItemAplicar {
  disciplinaId: string;
  turma: string;
  professor: string | null;
  sala: string | null;
  vagas: number | null;
  vagasOcupadas: number | null;
  escopo: string | null;
  horarios: HorarioPrevia[];
}

export function itensParaAplicar(
  ds: readonly DisciplinaRevisao[],
  existentes: ReadonlyMap<string, DadosDaTurma>,
  atualizarExistentes: boolean,
): ItemAplicar[] {
  const itens: ItemAplicar[] = [];
  for (const d of ds) {
    for (const t of d.turmas) {
      const vai = entraNaImportacao(d, t, existentes) || (atualizarExistentes && mudancasDaTurma(d, t, existentes).length > 0);
      if (!vai) continue;
      itens.push({
        disciplinaId: d.vinculo,
        turma: t.turma.trim().toUpperCase(),
        professor: t.professor,
        sala: t.sala,
        vagas: t.vagas,
        vagasOcupadas: t.vagasOcupadas,
        escopo: t.escopo,
        horarios: t.horarios,
      });
    }
  }
  return itens;
}

export type FiltroOfertas = "todas" | "encontradas" | "divergentes" | "fora" | "equivalencia" | "sem-horario" | "mudancas";

export const FILTROS_OFERTAS: FiltroOfertas[] = ["todas", "encontradas", "divergentes", "fora", "equivalencia", "sem-horario", "mudancas"];

export const ROTULO_FILTRO_OFERTAS: Record<FiltroOfertas, string> = {
  todas: "Todas",
  encontradas: "Encontradas",
  divergentes: "Divergentes",
  fora: "Fora da matriz",
  equivalencia: "Com equivalência",
  "sem-horario": "Sem horário",
  mudancas: "Com mudanças",
};

const NENHUMA_EXISTENTE: ReadonlyMap<string, DadosDaTurma> = new Map();

function passaNoFiltro(d: DisciplinaRevisao, t: TurmaRevisao, f: FiltroOfertas, existentes: ReadonlyMap<string, DadosDaTurma>): boolean {
  switch (f) {
    case "todas":
      return true;
    case "encontradas":
      return d.status === "ENCONTRADA";
    case "divergentes":
      return d.status === "NOME_DIVERGENTE" || d.status === "CODIGO_DIVERGENTE";
    case "fora":
      return d.status === "NAO_ENCONTRADA";
    case "equivalencia":
      return d.status === "POSSIVEL_EQUIVALENCIA";
    case "sem-horario":
      return t.horarios.length === 0;
    case "mudancas":
      return mudancasDaTurma(d, t, existentes).length > 0;
  }
}

export function contarFiltrosOfertas(
  ds: readonly DisciplinaRevisao[],
  existentes: ReadonlyMap<string, DadosDaTurma> = NENHUMA_EXISTENTE,
): Record<FiltroOfertas, number> {
  const r = Object.fromEntries(FILTROS_OFERTAS.map((f) => [f, 0])) as Record<FiltroOfertas, number>;
  for (const d of ds) for (const t of d.turmas) for (const f of FILTROS_OFERTAS) if (passaNoFiltro(d, t, f, existentes)) r[f] += 1;
  return r;
}

export function filtrarRevisao(
  ds: readonly DisciplinaRevisao[],
  f: FiltroOfertas,
  existentes: ReadonlyMap<string, DadosDaTurma> = NENHUMA_EXISTENTE,
): DisciplinaRevisao[] {
  if (f === "todas") return [...ds];
  return ds.map((d) => ({ ...d, turmas: d.turmas.filter((t) => passaNoFiltro(d, t, f, existentes)) })).filter((d) => d.turmas.length > 0);
}

export type SituacaoDisciplinaPdf = "encontrada" | "divergente" | "fora-da-matriz" | "com-equivalencia";

export function situacaoDaDisciplinaPdf(status: StatusMatch): SituacaoDisciplinaPdf {
  if (status === "ENCONTRADA") return "encontrada";
  if (status === "NOME_DIVERGENTE" || status === "CODIGO_DIVERGENTE") return "divergente";
  return status === "POSSIVEL_EQUIVALENCIA" ? "com-equivalencia" : "fora-da-matriz";
}

export function divergenciaDaDisciplina(d: DisciplinaRevisao): string | null {
  const sugestao = d.sugestoes[0];
  if (d.status === "NOME_DIVERGENTE" && d.automatico) return `Na matriz o nome é ${d.automatico.nome}.`;
  if (d.status === "CODIGO_DIVERGENTE" && sugestao) return `Código diferente: na matriz, o mesmo nome é ${sugestao.codigo}.`;
  if (d.status === "POSSIVEL_EQUIVALENCIA" && sugestao) return `Equivale a ${sugestao.codigo} por uma equivalência aprovada.`;
  if (d.multiplasGrades && d.automatico) {
    return `O código está em mais de uma matriz publicada; vale a mais recente (${d.automatico.gradeNome}).`;
  }
  return null;
}

export interface OpcaoCorrespondencia {
  valor: string;
  rotulo: string;
}

const rotuloRef = (r: DisciplinaRef) => `${r.codigo} ${r.nome} (${r.gradeNome})`;

export function opcoesCorrespondencia(
  d: DisciplinaRevisao,
  pool: readonly DisciplinaRef[],
): { opcoes: OpcaoCorrespondencia[]; grupos: Array<{ rotulo: string; opcoes: OpcaoCorrespondencia[] }> } {
  const vistos = new Set<string>();
  const sugestao: DisciplinaRef[] = [];
  for (const s of [d.automatico, ...d.sugestoes]) {
    if (!s || vistos.has(s.id)) continue;
    vistos.add(s.id);
    sugestao.push(s);
  }
  const porMatriz = new Map<string, OpcaoCorrespondencia[]>();
  for (const r of pool) {
    if (vistos.has(r.id)) continue;
    const lista = porMatriz.get(r.gradeNome) ?? [];
    lista.push({ valor: r.id, rotulo: `${r.codigo} ${r.nome}` });
    porMatriz.set(r.gradeNome, lista);
  }
  return {
    opcoes: [{ valor: "", rotulo: "Não importar" }],
    grupos: [
      ...(sugestao.length ? [{ rotulo: "Sugestão do sistema", opcoes: sugestao.map((s) => ({ valor: s.id, rotulo: rotuloRef(s) })) }] : []),
      ...[...porMatriz.entries()].map(([nome, opcoes]) => ({ rotulo: `Matriz ${nome}`, opcoes })),
    ],
  };
}

export function textoDoResultadoOfertas(r: {
  modo: Exclude<ModoImportacaoOfertas, "arquivado">;
  nome: string;
  criadas: number;
  deFora: number;
  turmasAtualizadas: number;
  vagasDe?: string | null;
}): { titulo: string; texto?: string } {
  const fora = r.deFora > 0 ? plural(r.deFora, "disciplina ficou de fora", "disciplinas ficaram de fora") : null;
  if (r.modo === "criar") {
    return {
      titulo: `Oferta ${r.nome} criada em rascunho com ${plural(r.criadas, "turma", "turmas")}${fora ? `; ${fora}` : ""}.`,
    };
  }
  const atualizadas =
    r.turmasAtualizadas > 0
      ? `${plural(r.turmasAtualizadas, "turma que já existia foi atualizada", "turmas que já existiam foram atualizadas")}.`
      : null;
  const titulo =
    r.criadas > 0
      ? `${plural(r.criadas, "turma adicionada", "turmas adicionadas")} à oferta ${r.nome}.`
      : `Nenhuma turma nova na oferta ${r.nome}.`;
  const vagas = r.vagasDe ? `Vagas de ${r.vagasDe} registradas.` : null;
  const texto = [atualizadas, vagas, fora ? `${fora.charAt(0).toUpperCase()}${fora.slice(1)}.` : null].filter(Boolean).join(" ");
  return texto ? { titulo, texto } : { titulo };
}
