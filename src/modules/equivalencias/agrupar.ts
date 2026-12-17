import type { MotivoEquivalenciaDoSie, StatusEquivalencia } from "@prisma/client";

import { conjuntoDe } from "@/modules/importacao-sie/equivalencias";

import { compararMatrizes } from "./seletor";
import {
  codigosDoLado,
  descreverInformativa,
  semPeriodo,
  statusDoFiltroEquivalencia,
  type DisciplinaDaLinha,
  type DisciplinaDoLado,
  type FiltroDaLista,
  type MatrizDaLinha,
} from "./visao";

export interface EquivalenciaAgrupavel {
  id: string;
  ativa: boolean;
  precisa: readonly DisciplinaDaLinha[];
  curriculoPrecisa: MatrizDaLinha | null;
  aproveitado: readonly DisciplinaDoLado[];
  curriculoAproveitado: MatrizDaLinha | null;
}

export type EquivalenciaDaLista = EquivalenciaAgrupavel & { status: StatusEquivalencia };

export interface InformativaAgrupavel {
  id: string;
  conjunto: string;
  motivo: MotivoEquivalenciaDoSie;
  campus: string | null;
  itens: readonly { codigo: string; nome: string }[];
  origem: DisciplinaDaLinha;
  matriz: MatrizDaLinha;
  temEquivalencia: boolean;
  decididos: readonly (readonly string[])[];
}

export interface LinhaDoGrupo<E> {
  equivalencia: E;
  juntoCom: DisciplinaDaLinha[];
}

export interface GrupoDaLista<E, I> {
  chave: string;
  origem: DisciplinaDaLinha;
  matriz: MatrizDaLinha;
  linhas: LinhaDoGrupo<E>[];
  informativas: I[];
  informativasAbertas: boolean;
}

export function casaComBusca(textos: readonly string[], busca: string | null | undefined): boolean {
  const termo = busca?.trim().toLocaleLowerCase("pt-BR");
  if (!termo) return true;
  return textos.some((t) => t.toLocaleLowerCase("pt-BR").includes(termo));
}

export function informativaCasaComBusca(i: Pick<InformativaAgrupavel, "itens">, busca: string | null | undefined): boolean {
  return casaComBusca(
    i.itens.flatMap((d) => [d.codigo, d.nome]),
    busca,
  );
}

export function blocoJaDecidido(i: Pick<InformativaAgrupavel, "conjunto" | "decididos">): boolean {
  return i.decididos.some((codigos) => conjuntoDe(codigos) === i.conjunto);
}

type Grupo = Pick<GrupoDaLista<unknown, unknown>, "origem" | "matriz">;

function compararPeriodos(a: DisciplinaDaLinha, b: DisciplinaDaLinha): number {
  const fimA = semPeriodo(a);
  const fimB = semPeriodo(b);
  if (fimA || fimB) return Number(fimA) - Number(fimB);
  return a.periodo - b.periodo;
}

const compararGrupos = (a: Grupo, b: Grupo) =>
  compararMatrizes(a.matriz, b.matriz) ||
  a.matriz.id.localeCompare(b.matriz.id) ||
  compararPeriodos(a.origem, b.origem) ||
  a.origem.codigo.localeCompare(b.origem.codigo, "pt-BR") ||
  a.origem.id.localeCompare(b.origem.id);

const compararCurriculos = (a: MatrizDaLinha | null, b: MatrizDaLinha | null) =>
  a && b ? compararMatrizes(a, b) : Number(!a) - Number(!b);

const compararLinhas = <E extends EquivalenciaAgrupavel>(a: LinhaDoGrupo<E>, b: LinhaDoGrupo<E>) =>
  Number(!a.equivalencia.ativa) - Number(!b.equivalencia.ativa) ||
  Number(a.juntoCom.length > 0) - Number(b.juntoCom.length > 0) ||
  compararCurriculos(a.equivalencia.curriculoAproveitado, b.equivalencia.curriculoAproveitado) ||
  codigosDoLado(a.equivalencia.aproveitado).localeCompare(codigosDoLado(b.equivalencia.aproveitado), "pt-BR");

const compararInformativas = (a: InformativaAgrupavel, b: InformativaAgrupavel) =>
  Number(a.motivo === "OUTRO_CAMPUS") - Number(b.motivo === "OUTRO_CAMPUS") ||
  descreverInformativa(a.itens).localeCompare(descreverInformativa(b.itens), "pt-BR");

function ordenar<E extends EquivalenciaAgrupavel, I extends InformativaAgrupavel>(grupos: GrupoDaLista<E, I>[]): GrupoDaLista<E, I>[] {
  for (const g of grupos) {
    g.linhas.sort(compararLinhas);
    g.informativas.sort(compararInformativas);
  }
  return grupos.sort(compararGrupos);
}

function porOrigem<I extends InformativaAgrupavel>(informativas: readonly I[]): Map<string, I[]> {
  const mapa = new Map<string, I[]>();
  for (const i of informativas) {
    if (blocoJaDecidido(i)) continue;
    mapa.set(i.origem.id, [...(mapa.get(i.origem.id) ?? []), i]);
  }
  return mapa;
}

export function agruparEquivalencias<E extends EquivalenciaAgrupavel, I extends InformativaAgrupavel>(
  equivalencias: readonly E[],
  informativas: readonly I[],
): GrupoDaLista<E, I>[] {
  const grupos = new Map<string, GrupoDaLista<E, I>>();
  for (const e of equivalencias) {
    const matriz = e.curriculoPrecisa;
    if (!matriz) continue;
    for (const origem of e.precisa) {
      const grupo = grupos.get(origem.id) ?? { chave: origem.id, origem, matriz, linhas: [], informativas: [], informativasAbertas: false };
      grupo.linhas.push({ equivalencia: e, juntoCom: e.precisa.filter((d) => d.id !== origem.id) });
      grupos.set(origem.id, grupo);
    }
  }
  const informativasPorOrigem = porOrigem(informativas);
  for (const g of grupos.values()) g.informativas.push(...(informativasPorOrigem.get(g.chave) ?? []));
  return ordenar([...grupos.values()]);
}

function gruposDeInformativas<E extends EquivalenciaAgrupavel, I extends InformativaAgrupavel>(
  informativas: readonly I[],
  entra: (daOrigem: readonly I[]) => boolean,
): GrupoDaLista<E, I>[] {
  const grupos: GrupoDaLista<E, I>[] = [];
  for (const [chave, daOrigem] of porOrigem(informativas)) {
    const primeira = daOrigem[0];
    if (!primeira || !entra(daOrigem)) continue;
    grupos.push({ chave, origem: primeira.origem, matriz: primeira.matriz, linhas: [], informativas: daOrigem, informativasAbertas: true });
  }
  return ordenar(grupos);
}

export function gruposSoInformativas<E extends EquivalenciaAgrupavel, I extends InformativaAgrupavel>(
  informativas: readonly I[],
  busca?: string | null,
): GrupoDaLista<E, I>[] {
  return gruposDeInformativas<E, I>(
    informativas,
    (daOrigem) =>
      !daOrigem.some((i) => i.temEquivalencia) &&
      daOrigem.some((i) => casaComBusca([i.origem.codigo, i.origem.nome, i.matriz.cursoNome], busca) || informativaCasaComBusca(i, busca)),
  );
}

function gruposPelaBusca<E extends EquivalenciaAgrupavel, I extends InformativaAgrupavel>(
  todas: readonly E[],
  informativas: readonly I[],
  busca: string,
): GrupoDaLista<E, I>[] {
  const naBusca = new Set(todas.flatMap((e) => e.precisa.map((d) => d.id)));
  return gruposDeInformativas<E, I>(
    informativas,
    (daOrigem) =>
      daOrigem.some((i) => i.temEquivalencia) &&
      !daOrigem.some((i) => naBusca.has(i.origem.id)) &&
      daOrigem.some((i) => informativaCasaComBusca(i, busca)),
  );
}

export function montarLista<E extends EquivalenciaDaLista, I extends InformativaAgrupavel>(
  todas: readonly E[],
  informativas: readonly I[],
  { filtro, busca }: { filtro: FiltroDaLista; busca?: string | null },
): { grupos: GrupoDaLista<E, I>[]; soInformativas: number } {
  const so = gruposSoInformativas<E, I>(informativas, busca);
  if (filtro === "so-informativas") return { grupos: so, soInformativas: so.length };
  const status = statusDoFiltroEquivalencia(filtro);
  const grupos = agruparEquivalencias(status ? todas.filter((e) => e.status === status) : todas, informativas);
  const termo = busca?.trim();
  const achados = termo && !status ? gruposPelaBusca<E, I>(todas, informativas, termo) : [];
  return { grupos: [...grupos, ...achados].sort(compararGrupos), soInformativas: so.length };
}
