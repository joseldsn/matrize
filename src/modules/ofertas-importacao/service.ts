import {
  Prisma,
  StatusEquivalencia,
  StatusMatriz,
  StatusPeriodo,
  StatusValidacaoDado,
  type DiaSemana,
} from "@prisma/client";

import { db } from "@/lib/db";
import { dataCurta } from "@/lib/datas";
import { auditar } from "@/lib/auditoria";
import { RecursoDuplicado, RecursoNaoEncontrado, RegraDeNegocio } from "@/lib/erros";
import { exigirCoordenacaoDoCurso } from "@/lib/auth/permissoes";
import { extrairItensPdf } from "@/lib/pdf/extrair-itens";
import { ehHistoricoVisualGrade } from "@/modules/grade-importacao/parser-pdf";
import { ehRelatorioCurriculoSie } from "@/modules/importacao-sie/parser-curriculo";
import {
  PdfNaoReconhecido,
  resolverCurso,
  type CursoCandidato,
  type FonteImportacao,
} from "@/modules/grade-importacao/service";
import { envioDeOfertasSchema, type AplicarOfertasInput } from "./schemas";
import {
  dedupeMesclarHorarios,
  detectarPeriodoDocumento,
  ehRelatorioOfertasTabular,
  ehRelatorioOfertasUfu,
  parsePdfOfertas,
  parsearCabecalhoOfertas,
  type CabecalhoOfertas,
} from "./parser-pdf";
import {
  atualizacaoDaTurma,
  dataDasVagas,
  SALA_MAX,
  salaDaOferta,
  type AulaDaTurma,
  type DadosDaTurma,
} from "./sincronizar";

export type StatusMatch =
  | "ENCONTRADA"
  | "NOME_DIVERGENTE"
  | "CODIGO_DIVERGENTE"
  | "POSSIVEL_EQUIVALENCIA"
  | "NAO_ENCONTRADA";

export interface DisciplinaRef {
  id: string;
  codigo: string;
  nome: string;
  gradeNome: string;
  gradeAnoInicio: number;
}

export interface HorarioPrevia {
  diaSemana: DiaSemana;
  horaInicio: string;
  horaFim: string;
  sala: string | null;
}

export interface ItemOfertaPrevia {
  codigoPdf: string;
  nomePdf: string;
  turma: string | null;
  professor: string | null;
  sala: string | null;
  vagas: number | null;
  vagasOcupadas: number | null;
  escopo: string | null;
  chTotal: number | null;
  estruturaCurricular: string | null;
  horarios: HorarioPrevia[];
  semHorario: boolean;
  horariosMesclados: boolean;
  status: StatusMatch;
  disciplina: DisciplinaRef | null;
  sugestoes: DisciplinaRef[];
  multiplasGrades: boolean;
  jaExiste: boolean;
  avisos: string[];
}

export interface OfertaExistente extends DadosDaTurma {
  disciplinaId: string;
  codigo: string;
  turma: string;
  ativa: boolean;
  horarios: AulaDaTurma[];
  alunosNaSemana: number;
}

export interface PeriodoExistenteInfo {
  id: string;
  nome: string;
  status: StatusPeriodo;
  qtdeOfertas: number;
}

export interface ResultadoPreviaOfertas {
  cabecalho: CabecalhoOfertas;
  cursoResolvido: CursoCandidato | null;
  cursosCandidatos: CursoCandidato[];
  ano: number | null;
  semestre: number | null;
  nomeSugerido: string;
  periodoExistente: PeriodoExistenteInfo | null;
  ofertasExistentes: OfertaExistente[];
  disciplinasOfertaveis: DisciplinaRef[];
  itens: ItemOfertaPrevia[];
  avisos: string[];
  totais: {
    total: number;
    encontradas: number;
    divergentes: number;
    equivalencias: number;
    naoEncontradas: number;
    semHorario: number;
    jaExistentes: number;
  };
}

export interface OpcoesPreviaOfertas {
  cursoIdForcado?: string;
  anoForcado?: number;
  semestreForcado?: number;
}

function normalizarNome(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

interface MatchDisciplina {
  status: StatusMatch;
  disciplina: DisciplinaRef | null;
  sugestoes: DisciplinaRef[];
  multiplasGrades: boolean;
}

async function classificarDisciplinas(
  cursoId: string,
  pdfPorCodigo: Map<string, string>,
  pool: DisciplinaRef[],
): Promise<Map<string, MatchDisciplina>> {
  const porCodigo = new Map<string, DisciplinaRef[]>();
  const porNome = new Map<string, DisciplinaRef[]>();
  const poolPorId = new Map<string, DisciplinaRef>();
  for (const d of pool) {
    porCodigo.set(d.codigo.toUpperCase(), [
      ...(porCodigo.get(d.codigo.toUpperCase()) ?? []),
      d,
    ]);
    const n = normalizarNome(d.nome);
    porNome.set(n, [...(porNome.get(n) ?? []), d]);
    poolPorId.set(d.id, d);
  }

  const resultado = new Map<string, MatchDisciplina>();
  const pendentesEquivalencia: string[] = [];

  for (const [codigo, nomePdf] of pdfPorCodigo) {
    const candidatas = porCodigo.get(codigo) ?? [];
    if (candidatas.length > 0) {
      const escolhida = candidatas[0]!;
      const nomeBate = normalizarNome(escolhida.nome) === normalizarNome(nomePdf);
      resultado.set(codigo, {
        status: nomeBate ? "ENCONTRADA" : "NOME_DIVERGENTE",
        disciplina: escolhida,
        sugestoes: [],
        multiplasGrades: candidatas.length > 1,
      });
      continue;
    }
    const mesmoNome = porNome.get(normalizarNome(nomePdf)) ?? [];
    if (mesmoNome.length > 0) {
      resultado.set(codigo, {
        status: "CODIGO_DIVERGENTE",
        disciplina: null,
        sugestoes: mesmoNome,
        multiplasGrades: false,
      });
      continue;
    }
    pendentesEquivalencia.push(codigo);
  }

  if (pendentesEquivalencia.length > 0) {
    const eqItens = await db.equivalenciaItem.findMany({
      where: {
        disciplina: { codigo: { in: pendentesEquivalencia } },
        equivalencia: {
          cursoId,
          ativa: true,
          status: StatusEquivalencia.APROVADA,
        },
      },
      select: {
        lado: true,
        disciplina: { select: { codigo: true } },
        equivalencia: {
          select: {
            itens: {
              select: {
                lado: true,
                disciplina: { select: { id: true } },
              },
            },
          },
        },
      },
    });

    const sugestoesPorCodigo = new Map<string, DisciplinaRef[]>();
    for (const item of eqItens) {
      const codigo = item.disciplina?.codigo?.toUpperCase();
      if (!codigo) continue;
      const outros = item.equivalencia.itens
        .filter((i) => i.lado !== item.lado && i.disciplina)
        .map((i) => poolPorId.get(i.disciplina!.id))
        .filter((d): d is DisciplinaRef => !!d);
      if (outros.length === 0) continue;
      const atual = sugestoesPorCodigo.get(codigo) ?? [];
      for (const o of outros) {
        if (!atual.some((s) => s.id === o.id)) atual.push(o);
      }
      sugestoesPorCodigo.set(codigo, atual);
    }

    for (const codigo of pendentesEquivalencia) {
      const sugestoes = sugestoesPorCodigo.get(codigo) ?? [];
      resultado.set(codigo, {
        status: sugestoes.length > 0 ? "POSSIVEL_EQUIVALENCIA" : "NAO_ENCONTRADA",
        disciplina: null,
        sugestoes,
        multiplasGrades: false,
      });
    }
  }

  return resultado;
}

export async function gerarPreviaOfertas(
  usuarioId: string,
  buffer: Buffer,
  opcoes: OpcoesPreviaOfertas = {},
): Promise<ResultadoPreviaOfertas> {
  const paginas = await extrairItensPdf(buffer);

  if (!ehRelatorioOfertasUfu(paginas)) {
    if (ehRelatorioOfertasTabular(paginas)) {
      throw new PdfNaoReconhecido(
        "Este é o relatório de oferta com nomes de professores, que não traz horários nem vagas.",
        "Envie o relatório Oferta de Disciplinas UFU (por Curso), o de matriculados por turma.",
      );
    }
    if (ehRelatorioCurriculoSie(paginas)) {
      throw new PdfNaoReconhecido(
        "Este PDF é o relatório Currículo dos Cursos, com a matriz do curso.",
        "Para importar a matriz, use Importar matriz. Aqui, envie o relatório Oferta de Disciplinas UFU (por Curso).",
      );
    }
    if (ehHistoricoVisualGrade(paginas)) {
      throw new PdfNaoReconhecido(
        "Este PDF é um Histórico Visual, documento de aluno.",
        "Envie o relatório Oferta de Disciplinas UFU (por Curso) do semestre.",
      );
    }
    throw new PdfNaoReconhecido(
      "Este PDF não é o relatório de oferta de disciplinas da UFU.",
      "Envie o relatório Oferta de Disciplinas UFU (por Curso) do semestre.",
    );
  }

  const cabecalho = parsearCabecalhoOfertas(paginas);
  const { ofertas, avisos } = parsePdfOfertas(paginas);
  if (ofertas.length === 0) {
    throw new PdfNaoReconhecido(
      "Nenhuma turma reconhecida no relatório.",
      "Confira se o texto do PDF é selecionável e envie de novo.",
    );
  }

  const periodoDoc = detectarPeriodoDocumento(ofertas);
  cabecalho.ano = periodoDoc?.ano ?? null;
  cabecalho.semestre = periodoDoc?.semestre ?? null;

  const { resolvido, candidatos } = await resolverCurso(
    usuarioId,
    cabecalho,
    opcoes.cursoIdForcado,
  );
  const ano = opcoes.anoForcado ?? cabecalho.ano;
  const semestre = opcoes.semestreForcado ?? cabecalho.semestre;

  const pool: DisciplinaRef[] = resolvido
    ? (
        await db.disciplina.findMany({
          where: {
            ativa: true,
            matriz: { cursoId: resolvido.id, status: StatusMatriz.PUBLICADA },
          },
          select: {
            id: true,
            codigo: true,
            nome: true,
            matriz: { select: { nome: true, anoInicio: true } },
          },
          orderBy: [
            { matriz: { anoInicio: "desc" } },
            { periodoRecomendado: "asc" },
            { codigo: "asc" },
          ],
        })
      ).map((d) => ({
        id: d.id,
        codigo: d.codigo,
        nome: d.nome,
        gradeNome: d.matriz.nome,
        gradeAnoInicio: d.matriz.anoInicio,
      }))
    : [];

  const pdfPorCodigo = new Map<string, string>();
  for (const o of ofertas) {
    if (!pdfPorCodigo.has(o.codigo)) pdfPorCodigo.set(o.codigo, o.nome);
  }
  const matches = resolvido
    ? await classificarDisciplinas(resolvido.id, pdfPorCodigo, pool)
    : new Map<string, MatchDisciplina>();

  const { periodoExistente, ofertasExistentes } =
    resolvido && ano !== null && semestre !== null
      ? await periodoDeDestino(resolvido.id, ano, semestre)
      : { periodoExistente: null, ofertasExistentes: [] };
  const existentesSet = new Set(
    ofertasExistentes.map((o) => `${o.disciplinaId}|${o.turma}`),
  );

  const itens: ItemOfertaPrevia[] = ofertas.map((o) => {
    const match = matches.get(o.codigo) ?? {
      status: "NAO_ENCONTRADA" as const,
      disciplina: null,
      sugestoes: [],
      multiplasGrades: false,
    };
    const jaExiste =
      !!match.disciplina &&
      !!o.turma &&
      existentesSet.has(`${match.disciplina.id}|${o.turma}`);
    return {
      codigoPdf: o.codigo,
      nomePdf: o.nome,
      turma: o.turma,
      professor: o.docentes,
      sala: salaDaOferta(o.horarios),
      vagas: o.vagas,
      vagasOcupadas: o.vagasOcupadas,
      escopo: o.escopo?.slice(0, 255) ?? null,
      chTotal: o.chTotal,
      estruturaCurricular: o.estruturaCurricular,
      horarios: o.horarios.map((h) => ({
        diaSemana: h.diaSemana,
        horaInicio: h.horaInicio,
        horaFim: h.horaFim,
        sala: h.sala?.trim().slice(0, SALA_MAX) || null,
      })),
      semHorario: o.horarios.length === 0,
      horariosMesclados: o.horariosMesclados,
      status: match.status,
      disciplina: match.disciplina,
      sugestoes: match.sugestoes,
      multiplasGrades: match.multiplasGrades,
      jaExiste,
      avisos: o.avisos,
    };
  });

  const nomeSugerido =
    periodoExistente?.nome ??
    (ano !== null && semestre !== null ? `${ano}/${semestre}` : "");

  return {
    cabecalho,
    cursoResolvido: resolvido,
    cursosCandidatos: candidatos,
    ano,
    semestre,
    nomeSugerido,
    periodoExistente,
    ofertasExistentes,
    disciplinasOfertaveis: pool,
    itens,
    avisos,
    totais: {
      total: itens.length,
      encontradas: itens.filter((i) => i.status === "ENCONTRADA").length,
      divergentes: itens.filter(
        (i) => i.status === "NOME_DIVERGENTE" || i.status === "CODIGO_DIVERGENTE",
      ).length,
      equivalencias: itens.filter((i) => i.status === "POSSIVEL_EQUIVALENCIA").length,
      naoEncontradas: itens.filter((i) => i.status === "NAO_ENCONTRADA").length,
      semHorario: itens.filter((i) => i.semHorario).length,
      jaExistentes: itens.filter((i) => i.jaExiste).length,
    },
  };
}

const SELECT_DADOS_DA_TURMA = {
  professor: true,
  sala: true,
  vagas: true,
  vagasOcupadas: true,
  escopoMatricula: true,
  horarios: { select: { diaSemana: true, horaInicio: true, horaFim: true, sala: true } },
} satisfies Prisma.OfertaDisciplinaSelect;

async function periodoDeDestino(
  cursoId: string,
  ano: number,
  semestre: number,
): Promise<{
  periodoExistente: PeriodoExistenteInfo | null;
  ofertasExistentes: OfertaExistente[];
}> {
  const periodo = await db.periodoLetivo.findUnique({
    where: { cursoId_ano_semestre: { cursoId, ano, semestre } },
    select: {
      id: true,
      nome: true,
      status: true,
      _count: { select: { ofertas: true } },
      ofertas: {
        select: {
          ...SELECT_DADOS_DA_TURMA,
          disciplinaId: true,
          turma: true,
          ativa: true,
          disciplina: { select: { codigo: true } },
          _count: { select: { planejamentos: true } },
        },
      },
    },
  });
  if (!periodo) return { periodoExistente: null, ofertasExistentes: [] };
  return {
    periodoExistente: { id: periodo.id, nome: periodo.nome, status: periodo.status, qtdeOfertas: periodo._count.ofertas },
    ofertasExistentes: periodo.ofertas.map(({ disciplina, _count, ...o }) => ({
      ...o,
      turma: o.turma.toUpperCase(),
      codigo: disciplina.codigo,
      alunosNaSemana: _count.planejamentos,
    })),
  };
}

export async function checarPeriodoDestino(usuarioId: string, cursoId: string, ano: number, semestre: number) {
  await exigirCoordenacaoDoCurso(usuarioId, cursoId);
  return periodoDeDestino(cursoId, ano, semestre);
}

export type PayloadAplicarOfertas = AplicarOfertasInput;

export interface ResultadoAplicarOfertas {
  periodoId: string;
  criado: boolean;
  ofertasCriadas: number;
  ofertasIgnoradas: number;
  turmasAtualizadas: number;
  horariosCriados: number;
  vagasDe: string | null;
}

export const DATASET_PDF_OFERTAS = "pdf-oferta-disciplinas";

export async function aplicarImportacaoOfertas(
  usuarioId: string,
  payload: PayloadAplicarOfertas,
  fonte?: FonteImportacao,
): Promise<ResultadoAplicarOfertas> {
  await exigirCoordenacaoDoCurso(usuarioId, payload.cursoId);

  const parsed = envioDeOfertasSchema.safeParse(payload);
  if (!parsed.success) {
    throw new RegraDeNegocio(
      parsed.error.issues[0]?.message ?? "Dados de importação inválidos.",
    );
  }
  const dados = parsed.data;

  const curso = await db.curso.findUnique({ where: { id: dados.cursoId } });
  if (!curso) throw new RecursoNaoEncontrado("Curso");
  if (!curso.ativo) {
    throw new RegraDeNegocio("Não é possível criar oferta em curso inativo.");
  }

  const porChave = new Map<string, (typeof dados.itens)[number]>();
  for (const item of dados.itens) {
    const chave = `${item.disciplinaId}|${item.turma}`;
    if (!porChave.has(chave)) {
      porChave.set(chave, {
        ...item,
        horarios: dedupeMesclarHorarios(
          item.horarios.map((h) => ({ ...h, tipo: null })),
        ).horarios.map((h) => ({
          diaSemana: h.diaSemana,
          horaInicio: h.horaInicio,
          horaFim: h.horaFim,
          sala: h.sala,
        })),
      });
    }
  }
  const itens = [...porChave.values()];

  const disciplinas = await db.disciplina.findMany({
    where: { id: { in: itens.map((i) => i.disciplinaId) } },
    select: {
      id: true,
      codigo: true,
      ativa: true,
      matriz: { select: { cursoId: true, status: true } },
    },
  });
  const disciplinaPorId = new Map(disciplinas.map((d) => [d.id, d]));
  for (const item of itens) {
    const d = disciplinaPorId.get(item.disciplinaId);
    if (!d || d.matriz.cursoId !== dados.cursoId) {
      throw new RecursoNaoEncontrado("Disciplina");
    }
    if (d.matriz.status !== StatusMatriz.PUBLICADA) {
      throw new RegraDeNegocio(
        `Só é possível ofertar disciplinas de uma grade publicada (${d.codigo}).`,
      );
    }
    if (!d.ativa) {
      throw new RegraDeNegocio(`Disciplina ${d.codigo} está inativa.`);
    }
  }

  const coletadoEm = new Date();
  const resultado = await db.$transaction(
    async (tx) => {
      const lote = fonte
        ? await tx.importacaoLote.create({
            data: {
              dataset: DATASET_PDF_OFERTAS,
              versao: fonte.sha256.slice(0, 12),
              executor: usuarioId,
              resumo: { status: "em_andamento" },
            },
            select: { id: true },
          })
        : null;
      const proveniencia = lote
        ? {
            statusValidacao: StatusValidacaoDado.PENDENTE_CONFERENCIA,
            fonteDocumento: fonte!.documento,
            coletadoEm,
            importacaoLoteId: lote.id,
          }
        : {};

      let periodo = await tx.periodoLetivo.findUnique({
        where: {
          cursoId_ano_semestre: {
            cursoId: dados.cursoId,
            ano: dados.ano,
            semestre: dados.semestre,
          },
        },
        select: { id: true, status: true },
      });
      let criado = false;

      if (!periodo) {
        try {
          periodo = await tx.periodoLetivo.create({
            data: {
              cursoId: dados.cursoId,
              nome: dados.nome,
              ano: dados.ano,
              semestre: dados.semestre,
              ...proveniencia,
            },
            select: { id: true, status: true },
          });
          criado = true;
        } catch (e) {
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
            throw new RecursoDuplicado(
              `Já existe uma oferta ${dados.ano}/${dados.semestre} para este curso. ` +
                "Reabra a prévia para complementá-la.",
            );
          }
          throw e;
        }
      } else {
        if (periodo.status === StatusPeriodo.ARQUIVADO) {
          throw new RegraDeNegocio(
            "Esta oferta está arquivada e é somente leitura. Duplique-a ou " +
              "importe para outro ano/semestre.",
          );
        }
        if (dados.modo === "criar") {
          throw new RecursoDuplicado(
            `A oferta ${dados.ano}/${dados.semestre} já existe. Reabra a prévia ` +
              "para revisar o que será complementado.",
          );
        }
      }

      const existentes = await tx.ofertaDisciplina.findMany({
        where: { periodoLetivoId: periodo.id },
        select: { ...SELECT_DADOS_DA_TURMA, id: true, disciplinaId: true, turma: true },
      });
      const porChaveExistente = new Map<string, (typeof existentes)[number] | "nova">(
        existentes.map((o) => [`${o.disciplinaId}|${o.turma.toUpperCase()}`, o]),
      );

      let ofertasCriadas = 0;
      let ofertasIgnoradas = 0;
      let turmasAtualizadas = 0;
      let conferenciasReabertas = 0;
      let horariosCriados = 0;
      const aulasNovas = new Map<string, AulaDaTurma[]>();

      for (const item of itens) {
        const chave = `${item.disciplinaId}|${item.turma}`;
        const existente = porChaveExistente.get(chave);
        if (existente) {
          const relatorio: DadosDaTurma = {
            professor: item.professor,
            sala: item.sala,
            vagas: item.vagas,
            vagasOcupadas: item.vagasOcupadas,
            escopoMatricula: item.escopo,
            horarios: item.horarios,
          };
          const a =
            existente !== "nova" && dados.atualizarExistentes
              ? atualizacaoDaTurma(existente, relatorio)
              : null;
          if (!a || existente === "nova") {
            ofertasIgnoradas++;
            continue;
          }
          await tx.ofertaDisciplina.update({
            where: { id: existente.id },
            data: { ...a.oferta, ...(a.voltaParaConferencia ? proveniencia : {}) },
          });
          if (a.horarios) aulasNovas.set(existente.id, a.horarios);
          turmasAtualizadas++;
          if (a.voltaParaConferencia) conferenciasReabertas++;
          continue;
        }
        try {
          await tx.ofertaDisciplina.create({
            data: {
              periodoLetivoId: periodo.id,
              disciplinaId: item.disciplinaId,
              turma: item.turma,
              professor: item.professor,
              sala: item.sala,
              campus: dados.campus,
              vagas: item.vagas,
              vagasOcupadas: item.vagasOcupadas,
              escopoMatricula: item.escopo,
              horarios: { create: item.horarios },
              ...proveniencia,
            },
          });
          porChaveExistente.set(chave, "nova");
          ofertasCriadas++;
          horariosCriados += item.horarios.length;
        } catch (e) {
          // Se outro pedido gravou a mesma turma antes, pula a linha em vez de derrubar o lote.
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
            ofertasIgnoradas++;
            continue;
          }
          throw e;
        }
      }

      if (aulasNovas.size) {
        await tx.horarioAula.deleteMany({
          where: { ofertaDisciplinaId: { in: [...aulasNovas.keys()] } },
        });
        await tx.horarioAula.createMany({
          data: [...aulasNovas].flatMap(([id, aulas]) =>
            aulas.map((h) => ({ ofertaDisciplinaId: id, ...h })),
          ),
        });
      }

      const vagasEm =
        criado || dados.atualizarExistentes ? dataDasVagas(dados.dataRelatorio, coletadoEm) : null;
      if (vagasEm) {
        await tx.periodoLetivo.update({
          where: { id: periodo.id },
          data: { vagasAtualizadasEm: vagasEm },
        });
      }

      if (lote) {
        if (!criado && ofertasCriadas === 0 && conferenciasReabertas === 0) {
          await tx.importacaoLote.delete({ where: { id: lote.id } });
        } else {
          if (!criado) await tx.periodoLetivo.update({ where: { id: periodo.id }, data: proveniencia });
          await tx.importacaoLote.update({
            where: { id: lote.id },
            data: {
              resumo: {
                status: "concluido",
                origem: "tela da coordenacao",
                arquivo: fonte!.documento,
                sha256: fonte!.sha256,
                bytes: fonte!.bytes,
                cursoId: dados.cursoId,
                ano: dados.ano,
                semestre: dados.semestre,
                periodoId: periodo.id,
                criado,
                ofertasCriadas,
                ofertasIgnoradas,
                turmasAtualizadas,
                conferenciasReabertas,
                dataRelatorio: dados.dataRelatorio,
              },
            },
          });
        }
      }

      return {
        periodoId: periodo.id,
        criado,
        ofertasCriadas,
        ofertasIgnoradas,
        turmasAtualizadas,
        horariosCriados,
        vagasDe: vagasEm ? dataCurta(vagasEm) : null,
      };
    },
    { timeout: 30000, maxWait: 10000 },
  );

  await auditar({
    usuarioId,
    acao: "periodo.importar_pdf",
    entidade: "PeriodoLetivo",
    entidadeId: resultado.periodoId,
    cursoId: dados.cursoId,
    depois: {
      criado: resultado.criado,
      ano: dados.ano,
      semestre: dados.semestre,
      modo: dados.modo,
      ofertasCriadas: resultado.ofertasCriadas,
      ofertasIgnoradas: resultado.ofertasIgnoradas,
      ofertasAtualizadas: resultado.turmasAtualizadas,
      horariosCriados: resultado.horariosCriados,
      dataRelatorio: dados.dataRelatorio,
      vagasDe: resultado.vagasDe,
      nomeArquivo: dados.nomeArquivo,
    },
  });

  return resultado;
}
