import type { EscopoEquivalencia, MotivoEquivalenciaDoSie, StatusEquivalencia, TipoEquivalencia } from "@prisma/client";

import { comPontos, listaPorExtenso, plural } from "@/lib/contagem";
import { rotuloCursoCurriculo } from "@/lib/curso-curriculo";
import { dataCurta } from "@/lib/datas";
import { SEM_CODIGO } from "@/modules/catalogo-externo/codigo-externa";

export type FiltroEquivalencia = "todas" | "aprovadas" | "em-analise" | "rejeitadas";

export const FILTROS_EQUIVALENCIA: readonly FiltroEquivalencia[] = ["todas", "aprovadas", "em-analise", "rejeitadas"];

export const ROTULO_FILTRO_EQUIVALENCIA: Record<FiltroEquivalencia, string> = {
  todas: "Todas",
  aprovadas: "Aprovadas",
  "em-analise": "Em análise",
  rejeitadas: "Rejeitadas",
};

const STATUS_DO_FILTRO: Record<Exclude<FiltroEquivalencia, "todas">, StatusEquivalencia> = {
  aprovadas: "APROVADA",
  "em-analise": "EM_ANALISE",
  rejeitadas: "REJEITADA",
};

export function lerFiltroEquivalencia(valor: string | null | undefined): FiltroEquivalencia {
  const v = (valor ?? "").trim();
  if ((FILTROS_EQUIVALENCIA as readonly string[]).includes(v)) return v as FiltroEquivalencia;
  const doEnum = (Object.keys(STATUS_DO_FILTRO) as Array<keyof typeof STATUS_DO_FILTRO>).find((f) => STATUS_DO_FILTRO[f] === v.toUpperCase());
  return doEnum ?? "todas";
}

export function statusDoFiltroEquivalencia(f: FiltroEquivalencia): StatusEquivalencia | undefined {
  return f === "todas" ? undefined : STATUS_DO_FILTRO[f];
}

export function contarEquivalenciasPorStatus(lista: ReadonlyArray<{ status: StatusEquivalencia }>): Record<FiltroEquivalencia, number> {
  const r: Record<FiltroEquivalencia, number> = { todas: 0, aprovadas: 0, "em-analise": 0, rejeitadas: 0 };
  for (const e of lista) {
    r.todas += 1;
    if (e.status === "APROVADA") r.aprovadas += 1;
    else if (e.status === "EM_ANALISE") r["em-analise"] += 1;
    else r.rejeitadas += 1;
  }
  return r;
}

export function chipsDeStatus(contagem: Record<FiltroEquivalencia, number>, atual: FiltroEquivalencia): FiltroEquivalencia[] {
  return FILTROS_EQUIVALENCIA.filter((f) => f === "todas" || f === atual || contagem[f] > 0);
}

export interface DisciplinaDoLado {
  codigo: string | null;
  nome: string;
  horas: number;
}

const codigoOuNome = (d: DisciplinaDoLado) => d.codigo?.trim() || `${d.nome} ${SEM_CODIGO}`;

export function codigosDoLado(ds: readonly DisciplinaDoLado[]): string {
  return ds.map(codigoOuNome).join(" + ");
}

export function descreverLado(ds: readonly DisciplinaDoLado[]): string {
  const semCodigo = (d: DisciplinaDoLado) => `${d.nome} ${SEM_CODIGO}`;
  if (ds.length !== 1) return ds.map((d) => (d.codigo?.trim() ? d.codigo : semCodigo(d))).join(" + ");
  const d = ds[0]!;
  return d.codigo?.trim() ? `${d.codigo} ${d.nome}` : semCodigo(d);
}

export function verboDaEquivalencia(escopo: EscopoEquivalencia): string {
  return escopo === "EXTERNA" ? "vale como" : "precisa cumprir";
}

export function textoDoOutroLado(escopo: EscopoEquivalencia, ds: readonly DisciplinaDoLado[], contexto?: string | null): string {
  return `${verboDaEquivalencia(escopo)} ${descreverLado(ds)}${contexto ? ` (${contexto})` : ""}`;
}

export function rotuloDaTrilha(escopo: EscopoEquivalencia, precisa: readonly DisciplinaDoLado[], aproveitado: readonly DisciplinaDoLado[]): string {
  return escopo === "EXTERNA"
    ? `${codigosDoLado(aproveitado)} vale como ${codigosDoLado(precisa)}`
    : `Para aproveitar ${listaPorExtenso(precisa.map(codigoOuNome))}, cumprir ${listaPorExtenso(aproveitado.map(codigoOuNome))}`;
}

const horasTexto = (n: number) => `${n.toLocaleString("pt-BR")} h`;

const soma = (ds: readonly { horas: number }[]) => ds.reduce((s, d) => s + d.horas, 0);

export function coberturaDeCarga(
  precisa: readonly { horas: number }[],
  aproveitado: readonly { horas: number }[],
): { percentual: number; texto: string } | null {
  const total = soma(precisa);
  if (total <= 0) return null;
  const outro = soma(aproveitado);
  return { percentual: Math.min(100, (outro / total) * 100), texto: `Cumpre ${horasTexto(outro)} para aproveitar ${horasTexto(total)}.` };
}

/**
 * A regra de aproveitamento pede carga igual ou maior e 80% da ementa. A ementa é conferida pela
 * coordenação, e carga menor só gera aviso, porque a decisão é dela.
 */
export function avisoDeCarga(
  escopo: EscopoEquivalencia,
  precisa: readonly { horas: number }[],
  aproveitado: readonly { horas: number }[],
): string | null {
  const aproveitada = soma(precisa);
  const aCumprir = soma(aproveitado);
  if (aproveitada <= 0 || aCumprir <= 0 || aCumprir >= aproveitada) return null;
  const [menor, maior] = escopo === "EXTERNA" ? ["A carga cursada fora", "a da UFU"] : ["A carga a cumprir", "a aproveitada"];
  return `${menor} (${horasTexto(aCumprir)}) é menor que ${maior} (${horasTexto(aproveitada)}). A regra pede carga igual ou maior e 80% da ementa.`;
}

export function rotulosDaComparacao(escopo: EscopoEquivalencia): { primeiro: string; segundo: string; seta: string } {
  return escopo === "EXTERNA"
    ? { primeiro: "Cursado fora", segundo: "Na UFU", seta: "vale como" }
    : { primeiro: "Para aproveitar", segundo: "O aluno precisa cumprir", seta: "exige" };
}

export function avisoDeEmenta(externas: ReadonlyArray<DisciplinaDoLado & { ementa: string | null }>): string | null {
  const sem = externas.filter((d) => !d.ementa?.trim()).map(codigoOuNome);
  if (sem.length === 0) return null;
  return sem.length === 1 ? `Ementa de ${sem[0]} não cadastrada.` : `Ementas de ${listaPorExtenso(sem)} não cadastradas.`;
}

export function tituloDasObservacoes(escopo: EscopoEquivalencia): string {
  return escopo === "EXTERNA" ? "Observações (só a coordenação vê)" : "Observações (os alunos veem)";
}

interface Analise {
  escopo: EscopoEquivalencia;
  status: StatusEquivalencia;
  ativa: boolean;
  analisadoEm: Date | null;
}

const DECIDIDA: Record<Exclude<StatusEquivalencia, "EM_ANALISE">, string> = { APROVADA: "aprovada", REJEITADA: "rejeitada" };

export function contextoDaAnalise(eq: Analise & { criadoEm: Date }, curso: string): string {
  const decisao = eq.status !== "EM_ANALISE" && eq.analisadoEm ? `${DECIDIDA[eq.status]} em ${dataCurta(eq.analisadoEm)}` : null;
  return comPontos([curso, `cadastrada em ${dataCurta(eq.criadoEm)}`, decisao]);
}

export function dataDaAnalise(eq: { status: StatusEquivalencia; analisadoEm: Date | null; criadoEm: Date }): string {
  return dataCurta(eq.status !== "EM_ANALISE" && eq.analisadoEm ? eq.analisadoEm : eq.criadoEm);
}

export type EstadoDecisao =
  | { tipo: "inativa"; texto: string }
  | { tipo: "em-analise" }
  | { tipo: "decidida"; status: Exclude<StatusEquivalencia, "EM_ANALISE">; texto: string };

export function estadoDaDecisao(eq: Analise, quem?: string | null): EstadoDecisao {
  if (!eq.ativa) {
    return { tipo: "inativa", texto: `${eq.escopo === "EXTERNA" ? "Análise inativa" : "Equivalência inativa"}: reative para decidir.` };
  }
  if (eq.status === "EM_ANALISE") return { tipo: "em-analise" };
  const quando = eq.analisadoEm ? ` em ${dataCurta(eq.analisadoEm)}` : "";
  const status = eq.status;
  return { tipo: "decidida", status, texto: `${status === "APROVADA" ? "Aprovada" : "Rejeitada"}${quando}${quem ? ` por ${quem}` : ""}` };
}

export function rotuloDoParecer(status: StatusEquivalencia): string {
  return status === "EM_ANALISE" ? "Parecer da última decisão" : "Parecer";
}

export function avisoDeReabertura(escopo: EscopoEquivalencia, status: StatusEquivalencia): string | null {
  if (status === "EM_ANALISE") return null;
  const consulta = escopo === "INTERNA" && status === "APROVADA" ? " e a tira da consulta dos alunos" : "";
  return `Mudar as disciplinas volta a análise para Em análise${consulta}; mudar só as observações não altera o status.`;
}

export const recusaDeExclusao = (chaveImportacao: string | null) =>
  chaveImportacao ? "Esta equivalência veio de um relatório e voltaria na próxima importação. Inative-a: a inativa não volta." : null;

export function mudouASubstancia(
  antes: { origem: ReadonlySet<string>; equivalente: ReadonlySet<string>; tipo: TipoEquivalencia },
  novo: { origem: ReadonlySet<string>; equivalente: ReadonlySet<string> },
): boolean {
  const igual = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((x) => b.has(x));
  return !igual(antes.origem, novo.origem) || !igual(antes.equivalente, novo.equivalente) || antes.tipo !== "TOTAL";
}

export type AcaoAnalise = "aprovar" | "rejeitar" | "reabrir" | "inativar" | "reativar" | "excluir";

const VERBO: Record<AcaoAnalise, string> = {
  aprovar: "Aprovar",
  rejeitar: "Rejeitar",
  reabrir: "Reabrir",
  inativar: "Inativar",
  reativar: "Reativar",
  excluir: "Excluir",
};

function objeto(acao: AcaoAnalise, escopo: EscopoEquivalencia): string {
  return acao === "reabrir" || escopo === "EXTERNA" ? "análise" : "equivalência";
}

export function tituloDaAcao(
  acao: AcaoAnalise,
  escopo: EscopoEquivalencia,
  precisa: readonly DisciplinaDoLado[],
  aproveitado: readonly DisciplinaDoLado[],
): string {
  const codigos = codigosDoLado(escopo === "EXTERNA" ? aproveitado : precisa);
  return `${VERBO[acao]} a ${objeto(acao, escopo)} de ${codigos}?`;
}

export function rotuloDaAcao(acao: AcaoAnalise, escopo: EscopoEquivalencia): string {
  return `${VERBO[acao]} ${objeto(acao, escopo)}`;
}

export function consequenciasDaAcao(acao: AcaoAnalise, eq: { escopo: EscopoEquivalencia; status: StatusEquivalencia }): string[] {
  const externa = eq.escopo === "EXTERNA";
  const quem = externa ? "a análise" : "a equivalência";
  switch (acao) {
    case "aprovar":
      return [
        `${quem} passa a Aprovada`,
        externa ? "outros cursos veem a aprovação no catálogo" : "os alunos passam a ver a equivalência na consulta",
        "dá para reabrir a análise depois",
      ];
    case "rejeitar":
      return [
        `${quem} passa a Rejeitada`,
        externa ? "outros cursos veem a rejeição no catálogo" : "o parecer fica registrado como precedente",
        "dá para reabrir a análise depois",
      ];
    case "reabrir":
      return [
        `${quem} volta para Em análise`,
        !externa && eq.status === "APROVADA" ? "sai da consulta dos alunos até a nova decisão" : null,
        "o parecer da última decisão continua guardado",
      ].filter((c): c is string => Boolean(c));
    case "inativar":
      if (externa) return ["sai da lista ativa de precedentes externos", "continua acessível à coordenação e pode ser reativada"];
      return [
        eq.status === "APROVADA"
          ? "deixa de aparecer na consulta de equivalências dos alunos"
          : "sai da lista ativa e não pode ser decidida enquanto estiver inativa",
        "continua acessível à coordenação e pode ser reativada",
      ];
    case "reativar":
      if (externa) return ["volta para a lista ativa de precedentes externos"];
      if (eq.status === "APROVADA") return ["volta a aparecer na consulta de equivalências dos alunos"];
      return [eq.status === "EM_ANALISE" ? "volta para a lista ativa e pode ser decidida" : "volta para a lista ativa como rejeitada"];
    case "excluir":
      return externa
        ? ["a análise sai da lista e dos precedentes do catálogo", "o registro da decisão (status e parecer) é apagado", "o catálogo externo não é alterado"]
        : ["a equivalência sai da coordenação e da consulta dos alunos", "o registro da análise (status e parecer) é apagado"];
  }
}

export function resumoDoFormulario(
  escopo: EscopoEquivalencia,
  precisa: readonly DisciplinaDoLado[],
  aproveitado: readonly DisciplinaDoLado[],
): string {
  if (precisa.length === 0 || aproveitado.length === 0) return "Escolha as disciplinas dos dois lados.";
  return `${rotuloDaTrilha(escopo, precisa, aproveitado)}.`;
}

export function somaDaOrigem(precisa: readonly { horas: number }[]): number {
  return soma(precisa);
}

export function totalDoLado(ds: readonly { horas: number }[]): string | null {
  if (ds.length < 2) return null;
  return comPontos([plural(ds.length, "disciplina", "disciplinas"), horasTexto(soma(ds))]);
}

/** Disciplina da UFU na lista. O agrupamento usa o id, porque o mesmo código se repete entre matrizes (GBC043). */
export interface DisciplinaDaLinha extends DisciplinaDoLado {
  id: string;
  codigo: string;
  periodo: number;
  optativa: boolean;
}

export interface MatrizDaLinha {
  id: string;
  nome: string;
  anoInicio: number;
  cursoNome: string;
}

export function cursoECurriculo(m: MatrizDaLinha | null): string | null {
  return m ? rotuloCursoCurriculo(m.cursoNome, m.nome) : null;
}

export const semPeriodo = (d: Pick<DisciplinaDaLinha, "periodo" | "optativa">) => d.optativa || d.periodo <= 0;

export function contextoDaOrigem(d: Pick<DisciplinaDaLinha, "periodo" | "optativa">, m: MatrizDaLinha): string {
  return comPontos([cursoECurriculo(m), d.optativa ? "Optativa" : d.periodo > 0 ? `${d.periodo}º período` : null]);
}

export function textoJuntoCom(outras: readonly DisciplinaDoLado[]): string | null {
  return outras.length ? `Para aproveitar junto com ${listaPorExtenso(outras.map(codigoOuNome))}` : null;
}

export const ROTULO_PRECISA_CUMPRIR = "Precisa cumprir";

export const precisaCumprir = (texto: string) => `${ROTULO_PRECISA_CUMPRIR} ${texto}`;

export const semEquivalenciaNaBusca = (inativas: boolean) =>
  inativas ? "Nenhuma equivalência desta disciplina casa com a busca." : "Nenhuma equivalência ativa desta disciplina casa com a busca.";

export type FiltroDaLista = FiltroEquivalencia | "so-informativas";

export const ROTULO_FILTRO_DA_LISTA: Record<FiltroDaLista, string> = {
  ...ROTULO_FILTRO_EQUIVALENCIA,
  "so-informativas": "Só informativas",
};

export function lerFiltroDaLista(valor: string | null | undefined): FiltroDaLista {
  return (valor ?? "").trim() === "so-informativas" ? "so-informativas" : lerFiltroEquivalencia(valor);
}

export function contagemDaLista(
  lista: ReadonlyArray<{ status: StatusEquivalencia }>,
  soInformativas: number,
): Record<FiltroDaLista, number> {
  return { ...contarEquivalenciasPorStatus(lista), "so-informativas": soInformativas };
}

export function chipsDaLista(contagem: Record<FiltroDaLista, number>, atual: FiltroDaLista): FiltroDaLista[] {
  const status: FiltroDaLista[] = chipsDeStatus(contagem, atual === "so-informativas" ? "todas" : atual);
  return contagem["so-informativas"] > 0 || atual === "so-informativas" ? [...status, "so-informativas"] : status;
}

export const ROTULO_MOTIVO_DO_SIE: Record<MotivoEquivalenciaDoSie, string> = {
  SEM_MATRIZ: "Sem matriz cadastrada",
  OUTRO_CAMPUS: "Outro campus",
  MATRIZES_DIFERENTES: "Em matrizes diferentes",
  ORIGEM_EM_RASCUNHO: "Matriz em rascunho: vira equivalência ao publicar",
};

export function motivoDaInformativa(motivo: MotivoEquivalenciaDoSie, campus: string | null): string {
  const local = campus?.trim();
  return motivo === "OUTRO_CAMPUS" && local ? `${ROTULO_MOTIVO_DO_SIE.OUTRO_CAMPUS} (${local})` : ROTULO_MOTIVO_DO_SIE[motivo];
}

export function descreverInformativa(itens: readonly { codigo: string; nome: string }[]): string {
  return itens.map((i) => `${i.codigo} ${i.nome}`).join(" + ");
}

export const rotuloDasInformativas = (n: number) => `Outras do currículo, só informativas (${n.toLocaleString("pt-BR")})`;

const VAZIO_DO_STATUS: Record<StatusEquivalencia, string> = { APROVADA: "aprovada", EM_ANALISE: "em análise", REJEITADA: "rejeitada" };

export function textoDaListaVazia({
  busca,
  filtro,
  curso,
}: {
  busca?: string | null;
  filtro: FiltroDaLista;
  curso?: string | null;
}): string {
  const termo = busca?.trim();
  const em = curso ? ` em ${curso}` : "";
  if (filtro === "so-informativas") {
    return termo ? `Nenhuma disciplina só com informativas casa com "${termo}".` : `Nenhuma disciplina só com informativas${em}.`;
  }
  if (termo) return `Nenhuma equivalência com "${termo}".`;
  const status = statusDoFiltroEquivalencia(filtro);
  if (status) return `Nenhuma equivalência ${VAZIO_DO_STATUS[status]}${em}.`;
  return curso ? `Nenhuma equivalência em ${curso}.` : "Nenhuma equivalência cadastrada.";
}
