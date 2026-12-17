import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

export const NOME_DATASET = "quadro-bsi-antigo";
export const CAMINHO_PADRAO = path.join("dados", "ufu", "facom", "quadros", "equivalencias-bsi-antigo.json");

const REGEX_CODIGO = /^[A-Z]{2,7}\d{2,6}[A-Z]?$/;
const REGEX_DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

const codigo = z.string().regex(REGEX_CODIGO, "Código de disciplina fora do padrão UFU.");
const nome = z.string().trim().min(2).max(255);
const cargaHoraria = z.number().int().min(1).max(999).nullable();

export const itemQuadroSchema = z
  .object({
    origem: codigo,
    nomeOrigem: nome,
    chOrigem: cargaHoraria,
    alternativa: z.number().int().min(1).max(50),
    linha: z.number().int().min(1),
    equivalente: codigo,
    nomeEquivalente: nome,
    chEquivalente: cargaHoraria,
    cursoNaFonte: z.string().trim().min(1).nullable(),
  })
  .strict();

export const quadroSchema = z
  .object({
    fonte: z
      .object({
        url: z.string().url(),
        documento: z.string().trim().min(2),
        sha256: z.string().regex(/^[a-f0-9]{64}$/),
        bytes: z.number().int().min(1),
        dataDocumento: z.string().regex(REGEX_DATA_ISO),
        coletadoEm: z.string().regex(REGEX_DATA_ISO),
      })
      .strict(),
    derivadoDe: z
      .object({
        arquivo: z.string().min(1),
        sha256: z.string().regex(/^[a-f0-9]{64}$/),
        observacao: z.string().min(1),
      })
      .strict(),
    statusValidacao: z.enum(["OFICIAL_CONFERIDO", "PENDENTE_CONFERENCIA"]),
    criterio: z.string().min(1),
    itens: z.array(itemQuadroSchema).min(1),
  })
  .strict()
  .superRefine((q, ctx) => {
    const pares = new Set<string>();
    const linhas = new Set<number>();
    q.itens.forEach((item, i) => {
      const par = `${item.origem}=${item.equivalente}`;
      if (pares.has(par)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["itens", i], message: `Par repetido: ${par}.` });
      }
      if (linhas.has(item.linha)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["itens", i, "linha"], message: `Linha repetida: ${item.linha}.` });
      }
      if (item.origem === item.equivalente) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["itens", i], message: `Origem igual ao equivalente: ${par}.` });
      }
      pares.add(par);
      linhas.add(item.linha);
    });
  });

export type Quadro = z.infer<typeof quadroSchema>;
export type ItemQuadro = z.infer<typeof itemQuadroSchema>;

export class ErroQuadro extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroQuadro";
  }
}

export function lerQuadro(conteudo: string): Quadro {
  let bruto: unknown;
  try {
    bruto = JSON.parse(conteudo);
  } catch (e) {
    throw new ErroQuadro(`O arquivo do quadro não é um JSON válido: ${e instanceof Error ? e.message : String(e)}`);
  }
  const r = quadroSchema.safeParse(bruto);
  if (!r.success) {
    const problemas = r.error.issues.map((i) => `  - ${i.path.join(".") || "(raiz)"}: ${i.message}`);
    throw new ErroQuadro(`O arquivo do quadro não passou na validação:\n${problemas.join("\n")}`);
  }
  return r.data;
}

export function carregarQuadro(caminho: string = CAMINHO_PADRAO): { quadro: Quadro; sha256: string } {
  let conteudo: string;
  try {
    conteudo = readFileSync(caminho, "utf8");
  } catch {
    throw new ErroQuadro(`Arquivo do quadro não encontrado: ${caminho}`);
  }
  return { quadro: lerQuadro(conteudo), sha256: createHash("sha256").update(conteudo).digest("hex") };
}

export function chaveEquivalencia(item: Pick<ItemQuadro, "origem" | "equivalente">): string {
  return `${NOME_DATASET}:eq:bsi-2016-1/${item.origem}=bcc/${item.equivalente}`;
}

export function dataBr(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

export function observacaoDoItem(item: Pick<ItemQuadro, "alternativa">, quadro: Pick<Quadro, "fonte">): string {
  return (
    `Quadro de equivalências do BSI, currículo antigo (FACOM/UFU, ${dataBr(quadro.fonte.dataDocumento)}), ` +
    `alternativa ${item.alternativa}.`
  );
}

export interface CabecalhoDesejado {
  cursoId: string;
  tipo: "TOTAL";
  escopo: "INTERNA";
  cargaHoraria: number | null;
  observacoes: string;
  statusValidacao: "OFICIAL_CONFERIDO" | "PENDENTE_CONFERENCIA";
  fonteUrl: string;
  coletadoEm: Date;
}

export interface ItemDesejado {
  disciplinaId: string;
  lado: "ORIGEM" | "EQUIVALENTE";
}

export interface EquivalenciaExistente {
  cursoId: string;
  tipo: string;
  escopo: string;
  cargaHoraria: number | null;
  observacoes: string | null;
  statusValidacao: string | null;
  fonteUrl: string | null;
  coletadoEm: Date | null;
  itens: ReadonlyArray<{ disciplinaId: string | null; disciplinaExternaId: string | null; lado: string }>;
}

export type Acao = "criar" | "atualizar" | "manter" | "conflito";

export interface Decisao {
  acao: Acao;
  diferencas: string[];
  itensMudam: boolean;
}

export function decidirAcao(
  existente: EquivalenciaExistente | null,
  desejado: CabecalhoDesejado,
  itens: readonly ItemDesejado[],
): Decisao {
  if (!existente) return { acao: "criar", diferencas: [], itensMudam: true };
  if (existente.cursoId !== desejado.cursoId) {
    return { acao: "conflito", diferencas: ["a chave já existe em outro curso de origem"], itensMudam: false };
  }
  const diferencas: string[] = [];
  if (existente.tipo !== desejado.tipo) diferencas.push("tipo");
  if (existente.escopo !== desejado.escopo) diferencas.push("escopo");
  if (existente.cargaHoraria !== desejado.cargaHoraria) diferencas.push("cargaHoraria");
  if (existente.observacoes !== desejado.observacoes) diferencas.push("observacoes");
  if (existente.statusValidacao !== desejado.statusValidacao) diferencas.push("statusValidacao");
  if (existente.fonteUrl !== desejado.fonteUrl) diferencas.push("fonteUrl");
  if (existente.coletadoEm?.getTime() !== desejado.coletadoEm.getTime()) diferencas.push("coletadoEm");

  const atual = new Set(existente.itens.map((i) => `${i.lado}:${i.disciplinaId ?? `externa:${i.disciplinaExternaId}`}`));
  const alvo = new Set(itens.map((i) => `${i.lado}:${i.disciplinaId}`));
  const itensMudam = atual.size !== alvo.size || [...alvo].some((c) => !atual.has(c));
  if (itensMudam) diferencas.push("itens");

  return { acao: diferencas.length ? "atualizar" : "manter", diferencas, itensMudam };
}

export function rotuloPeriodo(p: { ano: number; semestre: number }): string {
  return `${p.ano}/${p.semestre}`;
}
