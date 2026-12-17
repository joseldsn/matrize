import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

export const NOME_DATASET = "quadro-horarios";
export const PASTA_QUADROS = path.join("dados", "ufu", "facom", "quadros");
export const ARQUIVOS_PADRAO = ["ofertas-bsi-2026-2.json", "ofertas-bsi-mc-2026-2.json"].map((a) => path.join(PASTA_QUADROS, a));

export const DIAS = ["SEGUNDA", "TERCA", "QUARTA", "QUINTA", "SEXTA", "SABADO"] as const;
export type Dia = (typeof DIAS)[number];

const REGEX_CODIGO = /^[A-Z]{2,7}\d{2,6}[A-Z]?$/;
const REGEX_DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const REGEX_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

const textoVisivel = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((t) => !t.includes("—"), "Sem travessão em texto visível; use vírgula, dois-pontos ou parênteses.");

export const horarioSchema = z
  .object({
    dia: z.enum(DIAS),
    inicio: z.string().regex(REGEX_HORA, "Hora no formato HH:MM."),
    fim: z.string().regex(REGEX_HORA, "Hora no formato HH:MM."),
  })
  .strict()
  .refine((h) => h.inicio < h.fim, { message: "O fim precisa ser depois do início.", path: ["fim"] });

export const ofertaSchema = z
  .object({
    codigo: z.string().regex(REGEX_CODIGO, "Código de disciplina fora do padrão UFU."),
    nome: z.string().trim().min(2).max(255),
    turma: z.string().regex(/^[A-Z0-9]{1,20}$/, "Turma em maiúsculas, sem espaço, até 20 caracteres."),
    professor: textoVisivel(255).nullable(),
    sala: textoVisivel(60).nullable(),
    observacoes: textoVisivel(1000).nullable(),
    horarios: z.array(horarioSchema),
    fonte: z.string().min(1),
    pagina: z.number().int().min(1).nullable(),
  })
  .strict();

export const fonteSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]*$/),
    url: z.string().url(),
    documento: textoVisivel(255),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    bytes: z.number().int().min(1),
    dataDocumento: z.string().regex(REGEX_DATA_ISO),
    coletadoEm: z.string().regex(REGEX_DATA_ISO),
  })
  .strict();

export const quadroSchema = z
  .object({
    curso: z.string().min(1),
    periodo: z.object({ ano: z.number().int().min(2000).max(2100), semestre: z.union([z.literal(1), z.literal(2)]) }).strict(),
    documento: textoVisivel(255),
    campus: textoVisivel(120),
    modalidade: z.enum(["PRESENCIAL", "REMOTA", "HIBRIDA"]).nullable(),
    fontes: z.array(fonteSchema).min(1),
    statusValidacao: z.enum(["OFICIAL_CONFERIDO", "PENDENTE_CONFERENCIA"]),
    criterio: z.string().min(1),
    divergencias: z.array(z.string().min(1)),
    ofertas: z.array(ofertaSchema).min(1),
  })
  .strict()
  .superRefine((q, ctx) => {
    const ids = new Set(q.fontes.map((f) => f.id));
    if (ids.size !== q.fontes.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["fontes"], message: "id de fonte repetido." });
    }
    const turmas = new Set<string>();
    q.ofertas.forEach((o, i) => {
      const chave = `${o.codigo} ${o.turma}`;
      if (turmas.has(chave)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["ofertas", i], message: `Turma repetida: ${chave}.` });
      }
      turmas.add(chave);
      if (!ids.has(o.fonte)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["ofertas", i, "fonte"], message: `Fonte desconhecida: ${o.fonte}.` });
      }
      o.horarios.forEach((h, j) => {
        for (const outro of o.horarios.slice(j + 1)) {
          if (outro.dia === h.dia && outro.inicio < h.fim && h.inicio < outro.fim) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["ofertas", i, "horarios", j],
              message: `${chave}: horários sobrepostos na ${h.dia.toLowerCase()}.`,
            });
          }
        }
      });
    });
  });

export type Quadro = z.infer<typeof quadroSchema>;
export type OfertaQuadro = z.infer<typeof ofertaSchema>;
export type FonteQuadro = z.infer<typeof fonteSchema>;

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

export function carregarQuadro(caminho: string): { quadro: Quadro; sha256: string } {
  let conteudo: string;
  try {
    conteudo = readFileSync(caminho, "utf8");
  } catch {
    throw new ErroQuadro(`Arquivo do quadro não encontrado: ${caminho}`);
  }
  return { quadro: lerQuadro(conteudo), sha256: createHash("sha256").update(conteudo).digest("hex") };
}

export function dataDoArquivo(iso: string): Date {
  return new Date(`${iso}T12:00:00-03:00`);
}

export function rotuloPeriodo(p: { ano: number; semestre: number }): string {
  return `${p.ano}/${p.semestre}`;
}

export interface HorarioDesejado {
  diaSemana: Dia;
  horaInicio: string;
  horaFim: string;
}

export interface OfertaDesejada {
  professor: string | null;
  sala: string | null;
  campus: string;
  modalidade: "PRESENCIAL" | "REMOTA" | "HIBRIDA" | null;
  observacoes: string | null;
  fonteUrl: string;
  fonteDocumento: string;
  coletadoEm: Date;
  horarios: HorarioDesejado[];
}

export interface OfertaExistente {
  professor: string | null;
  sala: string | null;
  campus: string | null;
  modalidade: string | null;
  observacoes: string | null;
  fonteUrl: string | null;
  fonteDocumento: string | null;
  coletadoEm: Date | null;
  datasetDoLote: string | null;
  horarios: ReadonlyArray<{ diaSemana: string; horaInicio: string; horaFim: string }>;
}

export type Acao = "criar" | "atualizar" | "manter" | "conflito";

export interface Decisao {
  acao: Acao;
  diferencas: string[];
  horariosMudam: boolean;
}

export function ofertaDesejada(oferta: OfertaQuadro, quadro: Quadro): OfertaDesejada {
  const fonte = quadro.fontes.find((f) => f.id === oferta.fonte)!;
  return {
    professor: oferta.professor,
    sala: oferta.sala,
    campus: quadro.campus,
    modalidade: quadro.modalidade,
    observacoes: oferta.observacoes,
    fonteUrl: fonte.url,
    fonteDocumento: oferta.pagina ? `${fonte.documento}, p. ${oferta.pagina}` : fonte.documento,
    coletadoEm: dataDoArquivo(fonte.coletadoEm),
    horarios: oferta.horarios.map((h) => ({ diaSemana: h.dia, horaInicio: h.inicio, horaFim: h.fim })),
  };
}

function chavesDeHorario(hs: ReadonlyArray<{ diaSemana: string; horaInicio: string; horaFim: string }>): string[] {
  return hs.map((h) => `${h.diaSemana} ${h.horaInicio}-${h.horaFim}`).sort();
}

export function decidirAcao(existente: OfertaExistente | null, desejada: OfertaDesejada): Decisao {
  if (!existente) return { acao: "criar", diferencas: [], horariosMudam: true };
  if (existente.datasetDoLote !== NOME_DATASET) {
    const origem = existente.datasetDoLote ? `veio do lote ${existente.datasetDoLote}` : "foi cadastrada na tela";
    return { acao: "conflito", diferencas: [`a turma já existe e ${origem}`], horariosMudam: false };
  }
  const diferencas: string[] = [];
  if (existente.professor !== desejada.professor) diferencas.push("professor");
  if (existente.sala !== desejada.sala) diferencas.push("sala");
  if (existente.campus !== desejada.campus) diferencas.push("campus");
  if (existente.modalidade !== desejada.modalidade) diferencas.push("modalidade");
  if (existente.observacoes !== desejada.observacoes) diferencas.push("observacoes");
  if (existente.fonteUrl !== desejada.fonteUrl) diferencas.push("fonteUrl");
  if (existente.fonteDocumento !== desejada.fonteDocumento) diferencas.push("fonteDocumento");
  if (existente.coletadoEm?.getTime() !== desejada.coletadoEm.getTime()) diferencas.push("coletadoEm");
  const atual = chavesDeHorario(existente.horarios);
  const alvo = chavesDeHorario(desejada.horarios);
  const horariosMudam = atual.length !== alvo.length || atual.some((h, i) => h !== alvo[i]);
  if (horariosMudam) diferencas.push("horarios");
  return { acao: diferencas.length ? "atualizar" : "manter", diferencas, horariosMudam };
}

export function horariosPorExtenso(hs: ReadonlyArray<HorarioDesejado>): string {
  const abrev: Record<Dia, string> = { SEGUNDA: "seg", TERCA: "ter", QUARTA: "qua", QUINTA: "qui", SEXTA: "sex", SABADO: "sáb" };
  return hs.map((h) => `${abrev[h.diaSemana]} ${h.horaInicio}–${h.horaFim}`).join(", ") || "sem horário";
}
