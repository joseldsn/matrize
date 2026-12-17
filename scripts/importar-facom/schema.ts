import { z } from "zod";

import { limparTextoControle } from "../../src/lib/texto-controle";

export const METODOS_COLETA = [
  "pdf-texto",
  "ocr",
  "transcricao-manual",
  "pagina-web",
  "imagem",
] as const;

/**
 * Siglas de unidades vistas nas grades da FACOM. Uma sigla fora da lista gera aviso, e não erro,
 * porque o dado oficial é registrado como está; a lista só protege contra erro de digitação.
 */
export const UNIDADES_CONHECIDAS = new Set([
  "FACOM",
  "FAMAT",
  "INFIS",
  "IQUFU",
  "FAGEN",
  "IERI",
  "IEUFU",
  "FEELT",
  "FEMEC",
  "FACED",
  "ILEEL",
  "INBIO",
  "IPUFU",
  "ICIAG",
  "IGUFU",
  "ICENP",
  "FADIR",
  "FACIC",
  "IME",
]);

/** Mesmo padrão de código que o parser de grade (parser-pdf.ts) aceita. */
export const REGEX_CODIGO_DISCIPLINA = /^[A-Z]{2,7}\d{2,6}[A-Z]?$/;

const REGEX_SLUG = /^[a-z0-9][a-z0-9-]*$/;
const REGEX_DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

export { limparTextoControle };

const textoOpcional = z
  .string()
  .transform(limparTextoControle)
  .optional()
  .nullable()
  .transform((v) => {
    if (v === undefined || v === null) return null;
    const t = v.trim();
    return t.length === 0 ? null : t;
  });

export const statusValidacaoDatasetSchema = z.enum([
  "OFICIAL_CONFERIDO",
  "PENDENTE_CONFERENCIA",
]);

export const fonteSchema = z.object({
  url: z.string().url("fonte.url precisa ser uma URL válida."),
  documento: textoOpcional,
  coletadoEm: z
    .string()
    .regex(REGEX_DATA_ISO, "fonte.coletadoEm deve ser data ISO (AAAA-MM-DD)."),
  metodo: z.enum(METODOS_COLETA),
});

const codigoDisciplinaSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(REGEX_CODIGO_DISCIPLINA, "Código de disciplina fora do padrão UFU.");

const codigoFichaSchema = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z]{2,7}\d{2,6}[A-Za-z]?(@[a-z0-9-]+)?$/,
    'codigoFicha deve ser um código UFU, opcionalmente com "@versao".',
  )
  .transform((s) => {
    const [codigo, versao] = s.split("@");
    return versao ? `${codigo.toUpperCase()}@${versao}` : codigo.toUpperCase();
  });

export const fichaSchema = z
  .object({
    codigo: codigoDisciplinaSchema,
    versao: z.string().regex(REGEX_SLUG).optional().nullable(),
    nome: z.string().trim().min(2).max(255),
    unidadeOfertante: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2,12}$/, "unidadeOfertante deve ser a sigla da unidade.")
      .optional()
      .nullable()
      .transform((v) => v ?? null),
    chTeorica: z.number().int().min(0).max(999).optional().nullable().transform((v) => v ?? null),
    chPratica: z.number().int().min(0).max(999).optional().nullable().transform((v) => v ?? null),
    chTotal: z.number().int().min(1).max(999).optional().nullable().transform((v) => v ?? null),
    nucleoFormacao: textoOpcional,
    preRequisitosTexto: textoOpcional,
    coRequisitosTexto: textoOpcional,
    ementa: textoOpcional,
    objetivos: textoOpcional,
    programa: textoOpcional,
    bibliografiaBasica: textoOpcional,
    bibliografiaComplementar: textoOpcional,
    statusValidacao: statusValidacaoDatasetSchema,
    statusValidacaoConteudo: statusValidacaoDatasetSchema.optional().nullable().transform((v) => v ?? null),
    observacoesColeta: textoOpcional,
    fonte: fonteSchema,
  })
  .strict();

export type FichaDataset = z.infer<typeof fichaSchema>;

export function chaveFicha(f: Pick<FichaDataset, "codigo" | "versao">): string {
  return f.versao ? `${f.codigo}@${f.versao}` : f.codigo;
}

export function codigoDaChave(chave: string): string {
  return chave.split("@")[0];
}

export function fichaTemConteudo(f: FichaDataset): boolean {
  return (
    f.ementa !== null ||
    f.objetivos !== null ||
    f.programa !== null ||
    f.bibliografiaBasica !== null ||
    f.bibliografiaComplementar !== null ||
    f.nucleoFormacao !== null ||
    f.preRequisitosTexto !== null ||
    f.coRequisitosTexto !== null ||
    f.statusValidacaoConteudo !== null
  );
}

const preRequisitoRefSchema = z
  .object({
    codigo: codigoDisciplinaSchema,
    tipo: z.enum(["OBRIGATORIO", "RECOMENDADO", "CO_REQUISITO"]).default("OBRIGATORIO"),
  })
  .strict();

const gradeItemSchema = z
  .object({
    codigoFicha: codigoFichaSchema,
    periodo: z.number().int().min(1).max(20).optional().nullable().transform((v) => v ?? null),
    tipo: z.enum(["OBRIGATORIA", "OPTATIVA"]),
    preRequisitos: z.array(preRequisitoRefSchema).default([]),
    codigosAnteriores: z.array(codigoDisciplinaSchema).min(1).optional(),
    requisitos: z
      .object({
        chVencida: z.number().int().min(1).max(20000).optional(),
        periodosVencidos: z.number().int().min(1).max(20).optional(),
      })
      .strict()
      .refine(
        (r) => r.chVencida !== undefined || r.periodosVencidos !== undefined,
        "requisitos sem valor.",
      )
      .optional(),
  })
  .strict()
  .superRefine((item, ctx) => {
    if (item.tipo === "OBRIGATORIA" && item.periodo === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${item.codigoFicha}: disciplina OBRIGATORIA precisa de periodo.`,
      });
    }
    if (item.tipo === "OPTATIVA" && item.periodo !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${item.codigoFicha}: OPTATIVA deve ter periodo null (convenção do dataset).`,
      });
    }
  });

export const gradeSchema = z
  .object({
    curso: z.string().regex(REGEX_SLUG, "curso deve ser um slug de cursos.json."),
    anoInicio: z.number().int().min(1990).max(2100),
    nomeMatriz: z.string().trim().min(2).max(255),
    qtdePeriodos: z.number().int().min(1).max(20),
    cargaHoraria: z
      .object({
        total: z.number().int().min(1).max(20000),
        optativas: z.number().int().min(0).max(20000),
        complementares: z.number().int().min(0).max(20000),
      })
      .strict()
      .optional(),
    limitesSemestre: z
      .object({
        chMaxima: z.number().int().min(1).max(2000),
      })
      .strict()
      .optional(),
    statusValidacao: statusValidacaoDatasetSchema,
    observacoesColeta: textoOpcional,
    fonte: fonteSchema,
    itens: z.array(gradeItemSchema).min(1),
  })
  .strict()
  .superRefine((grade, ctx) => {
    const codigosVistos = new Set<string>();
    for (const item of grade.itens) {
      const codigo = codigoDaChave(item.codigoFicha);
      if (codigosVistos.has(codigo)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Código duplicado na grade: ${codigo}.`,
        });
      }
      codigosVistos.add(codigo);
      if (item.tipo === "OBRIGATORIA" && item.periodo !== null && item.periodo > grade.qtdePeriodos) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${item.codigoFicha}: periodo ${item.periodo} > qtdePeriodos (${grade.qtdePeriodos}).`,
        });
      }
    }
    const anteriores = new Set<string>();
    for (const item of grade.itens) {
      for (const anterior of item.codigosAnteriores ?? []) {
        if (codigosVistos.has(anterior) || anteriores.has(anterior)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${item.codigoFicha}: código anterior ${anterior} já é de outro item da grade.`,
          });
        }
        anteriores.add(anterior);
      }
    }
    const carga = grade.cargaHoraria;
    if (carga && carga.optativas + carga.complementares > carga.total) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `cargaHoraria: optativas e complementares passam do total (${carga.total} h).`,
      });
    }
    for (const item of grade.itens) {
      const codigo = codigoDaChave(item.codigoFicha);
      for (const pre of item.preRequisitos) {
        if (pre.codigo === codigo) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${codigo}: pré-requisito não pode apontar para a própria disciplina.`,
          });
        } else if (!grade.itens.some((i) => codigoDaChave(i.codigoFicha) === pre.codigo)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${codigo}: pré-requisito ${pre.codigo} não é item desta grade.`,
          });
        }
      }
    }
  });

export type GradeDataset = z.infer<typeof gradeSchema>;
export type GradeItemDataset = GradeDataset["itens"][number];

export const cursoDatasetSchema = z
  .object({
    slug: z.string().regex(REGEX_SLUG),
    nome: z.string().trim().min(2).max(255),
    codigo: textoOpcional,
    grau: textoOpcional,
    turno: textoOpcional,
    campus: textoOpcional,
    observacoesColeta: textoOpcional,
    fonte: fonteSchema,
  })
  .strict();

export const cursosArquivoSchema = z.array(cursoDatasetSchema).min(1);
export type CursoDataset = z.infer<typeof cursoDatasetSchema>;

const refDisciplinaSchema = z
  .object({
    grade: z.string().regex(REGEX_SLUG),
    codigo: codigoDisciplinaSchema,
  })
  .strict();

const equivalenciaItemDatasetSchema = z
  .object({
    tipo: z.enum(["TOTAL", "PARCIAL"]),
    origem: z.array(refDisciplinaSchema).min(1),
    equivalentes: z.array(refDisciplinaSchema).min(1),
    cargaHoraria: z.number().int().min(1).max(999).optional().nullable().transform((v) => v ?? null),
    observacoes: textoOpcional,
    statusValidacao: statusValidacaoDatasetSchema,
    fonte: fonteSchema,
  })
  .strict();

export const equivalenciasArquivoSchema = z
  .object({
    cursoOrigem: z.string().regex(REGEX_SLUG),
    /** Uma lista vazia é válida e registra que a fonte foi procurada sem achar nada. Nunca invente equivalências. */
    itens: z.array(equivalenciaItemDatasetSchema),
  })
  .strict();

export type EquivalenciasArquivo = z.infer<typeof equivalenciasArquivoSchema>;
export type EquivalenciaItemDataset = z.infer<typeof equivalenciaItemDatasetSchema>;

export function chaveEquivalencia(dataset: string, item: EquivalenciaItemDataset): string {
  const lado = (refs: { grade: string; codigo: string }[]) =>
    refs
      .map((r) => `${r.grade}/${r.codigo}`)
      .sort()
      .join("+");
  return `${dataset}:eq:${lado(item.origem)}=${lado(item.equivalentes)}`;
}

export const fonteLockSchema = z.array(
  z
    .object({
      arquivo: z.string().min(1),
      url: z.string().url(),
      sha256: z.string().regex(/^[a-f0-9]{64}$/),
      coletadoEm: z.string().regex(REGEX_DATA_ISO),
    })
    .strict(),
);
