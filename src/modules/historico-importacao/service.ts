import { Role, StatusHistorico, type Disciplina } from "@prisma/client";

import { db } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { RecursoNaoEncontrado, RegraDeNegocio } from "@/lib/erros";
import { prepararPdfjs } from "@/lib/pdf/extrair-itens";
import { naFilaDoPdf } from "@/lib/pdf/fila";
import {
  exigirCoordenacaoDoCurso,
  listarCursosCoordenadosPor,
} from "@/lib/auth/permissoes";
import {
  parseTextoHistorico,
  type LinhaHistoricoParseada,
} from "./parser";
import { linhasImportacaoSchema, type LinhaAplicarImportacao } from "./schemas";

async function gravacoes(alunoId: string, linhas: readonly LinhaAplicarImportacao[]) {
  const atuais = await db.historicoAlunoDisciplina.findMany({
    where: { alunoId, disciplinaId: { in: linhas.map((l) => l.disciplinaId) } },
    select: { disciplinaId: true, status: true },
  });
  const statusAtual = new Map(atuais.map((r) => [r.disciplinaId, r.status]));
  return linhas.map((l) => {
    const valores = {
      status: l.status,
      nota: l.nota,
      frequencia: l.frequencia,
      periodoCursado: l.periodoCursado,
    };
    const mudou = statusAtual.has(l.disciplinaId) && statusAtual.get(l.disciplinaId) !== l.status;
    return db.historicoAlunoDisciplina.upsert({
      where: { alunoId_disciplinaId: { alunoId, disciplinaId: l.disciplinaId } },
      create: { alunoId, disciplinaId: l.disciplinaId, ...valores },
      update: { ...valores, ...(mudou ? { situacaoDocumento: null } : {}) },
    });
  });
}

function validarLinhas(linhas: unknown): LinhaAplicarImportacao[] {
  const parsed = linhasImportacaoSchema.safeParse(linhas);
  if (!parsed.success) {
    throw new RegraDeNegocio("Dados da importação inválidos. Gere a prévia de novo.");
  }
  return parsed.data;
}

export type StatusLinhaImportacao = "matched" | "partial" | "unmatched";

export interface LinhaImportacao extends LinhaHistoricoParseada {
  statusLinha: StatusLinhaImportacao;
  disciplinaId: string | null;
  motivo: string | null;
}

export interface MatrizCandidata {
  id: string;
  nome: string;
  cursoNome: string;
  totalDisciplinas: number;
  totalMatches: number;
}

export interface ResultadoPreviaImportacao {
  totalReconhecidas: number;
  matrizSelecionada: MatrizCandidata | null;
  matrizesAlternativas: MatrizCandidata[];
  linhas: LinhaImportacao[];
}

export function extrairTextoPdf(buffer: Buffer): Promise<string> {
  return naFilaDoPdf(() => lerTextoPdf(buffer));
}

async function lerTextoPdf(buffer: Buffer): Promise<string> {
  await prepararPdfjs();
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const r = await parser.getText();
    return r.text || "";
  } finally {
    await parser.destroy().catch(() => {});
  }
}

export async function rankearMatrizes(
  usuarioId: string,
  linhas: LinhaHistoricoParseada[],
): Promise<MatrizCandidata[]> {
  const vinculos = await db.coordenacaoCurso.findMany({
    where: { usuarioId, ativa: true },
    select: { cursoId: true },
  });
  const cursoIds = vinculos.map((v) => v.cursoId);
  if (cursoIds.length === 0) return [];

  const matrizes = await db.matrizCurricular.findMany({
    where: { cursoId: { in: cursoIds }, ativa: true },
    include: {
      curso: { select: { nome: true, universidade: { select: { sigla: true } } } },
      disciplinas: { select: { codigo: true } },
    },
  });

  const codigosPdf = new Set(linhas.map((l) => l.codigo));
  const candidatas: MatrizCandidata[] = matrizes.map((m) => {
    const codigosMatriz = new Set(m.disciplinas.map((d) => d.codigo));
    let matches = 0;
    for (const c of codigosPdf) if (codigosMatriz.has(c)) matches++;
    return {
      id: m.id,
      nome: m.nome,
      cursoNome: `${m.curso.universidade.sigla} - ${m.curso.nome}`,
      totalDisciplinas: codigosMatriz.size,
      totalMatches: matches,
    };
  });

  candidatas.sort((a, b) => b.totalMatches - a.totalMatches);
  return candidatas;
}

export async function classificarLinhas(
  matrizId: string,
  linhas: LinhaHistoricoParseada[],
): Promise<LinhaImportacao[]> {
  const disciplinas = await db.disciplina.findMany({
    where: { matrizCurricularId: matrizId },
    select: { id: true, codigo: true, cargaHoraria: true },
  });
  const porCodigo = new Map<string, Disciplina | { id: string; codigo: string; cargaHoraria: number }>();
  for (const d of disciplinas) porCodigo.set(d.codigo, d);

  return linhas.map((l): LinhaImportacao => {
    const disc = porCodigo.get(l.codigo);
    if (!disc) {
      return {
        ...l,
        statusLinha: "unmatched",
        disciplinaId: null,
        motivo: "Código não encontrado nesta matriz.",
      };
    }
    const motivos: string[] = [];
    if (l.cargaHoraria !== null && l.cargaHoraria !== disc.cargaHoraria) {
      motivos.push(
        `Carga horária do PDF (${l.cargaHoraria}h) difere da matriz (${disc.cargaHoraria}h).`,
      );
    }
    if (l.status === null) {
      motivos.push("Status não identificado - selecione na coluna 'Status'.");
    }
    if (l.nota !== null && (l.nota < 0 || l.nota > 100)) {
      motivos.push("Nota fora de 0 a 100.");
    }
    return {
      ...l,
      statusLinha: motivos.length === 0 ? "matched" : "partial",
      disciplinaId: disc.id,
      motivo: motivos.length === 0 ? null : motivos.join(" "),
    };
  });
}

export async function aplicarImportacao(
  usuarioCoordenadorId: string,
  matrizId: string,
  alunoId: string,
  linhas: Array<{
    disciplinaId: string;
    status: StatusHistorico;
    nota: number | null;
    frequencia: number | null;
    periodoCursado: string | null;
  }>,
): Promise<{ aplicadas: number }> {
  const linhasValidas = validarLinhas(linhas);
  const matriz = await db.matrizCurricular.findUnique({
    where: { id: matrizId },
    select: { cursoId: true },
  });
  if (!matriz) throw new RecursoNaoEncontrado("Matriz");
  await exigirCoordenacaoDoCurso(usuarioCoordenadorId, matriz.cursoId);

  const aluno = await db.usuario.findUnique({
    where: { id: alunoId },
    include: { matrizCurricular: { select: { cursoId: true } } },
  });
  if (!aluno) throw new RecursoNaoEncontrado("Aluno");
  if (aluno.role !== Role.ALUNO) {
    throw new RegraDeNegocio("O usuário selecionado não é um aluno.");
  }
  const alunoDoCurso =
    aluno.cursoAtualId === matriz.cursoId ||
    aluno.matrizCurricular?.cursoId === matriz.cursoId;
  if (!alunoDoCurso) {
    throw new RegraDeNegocio("Este aluno não está vinculado ao curso desta grade.");
  }

  // Confere se todas as disciplinas pertencem à matriz, para barrar um envio manipulado.
  const ids = linhasValidas.map((l) => l.disciplinaId);
  const validos = await db.disciplina.findMany({
    where: { id: { in: ids }, matrizCurricularId: matrizId },
    select: { id: true },
  });
  const setValidos = new Set(validos.map((d) => d.id));
  const filtradas = linhasValidas.filter((l) => setValidos.has(l.disciplinaId));

  await db.$transaction(await gravacoes(alunoId, filtradas));

  await auditar({
    usuarioId: usuarioCoordenadorId,
    acao: "historico.importar_pdf",
    entidade: "HistoricoAlunoDisciplina",
    entidadeId: alunoId,
    cursoId: matriz.cursoId,
    depois: { aplicadas: filtradas.length, alunoId, matrizId },
  });

  return { aplicadas: filtradas.length };
}

export async function aplicarImportacaoAluno(
  alunoId: string,
  matrizId: string,
  linhas: Array<{
    disciplinaId: string;
    status: StatusHistorico;
    nota: number | null;
    frequencia: number | null;
    periodoCursado: string | null;
  }>,
): Promise<{ aplicadas: number }> {
  const linhasValidas = validarLinhas(linhas);
  const matriz = await db.matrizCurricular.findUnique({
    where: { id: matrizId },
    select: { id: true, cursoId: true },
  });
  if (!matriz) throw new RecursoNaoEncontrado("Matriz");

  const aluno = await db.usuario.findUnique({ where: { id: alunoId } });
  if (!aluno) throw new RecursoNaoEncontrado("Aluno");
  if (aluno.role !== Role.ALUNO) {
    throw new RegraDeNegocio("O usuário não é um aluno.");
  }

  const ids = linhasValidas.map((l) => l.disciplinaId);
  const validos = await db.disciplina.findMany({
    where: { id: { in: ids }, matrizCurricularId: matrizId },
    select: { id: true },
  });
  const setValidos = new Set(validos.map((d) => d.id));
  const filtradas = linhasValidas.filter((l) => setValidos.has(l.disciplinaId));

  await db.$transaction(await gravacoes(alunoId, filtradas));

  await auditar({
    usuarioId: alunoId,
    acao: "historico.importar_pdf_self",
    entidade: "HistoricoAlunoDisciplina",
    entidadeId: alunoId,
    cursoId: matriz.cursoId,
    depois: { aplicadas: filtradas.length, matrizId },
  });

  return { aplicadas: filtradas.length };
}

export async function gerarPreviaImportacaoAluno(
  alunoId: string,
  textoOuBuffer: string | Buffer,
  matrizId: string,
): Promise<ResultadoPreviaImportacao> {
  const texto =
    typeof textoOuBuffer === "string"
      ? textoOuBuffer
      : await extrairTextoPdf(textoOuBuffer);

  const linhasParseadas = parseTextoHistorico(texto);

  const matriz = await db.matrizCurricular.findUnique({
    where: { id: matrizId },
    select: {
      id: true,
      nome: true,
      curso: { select: { nome: true } },
      disciplinas: {
        where: { ativa: true },
        select: { id: true, codigo: true, nome: true },
      },
    },
  });

  if (!matriz) {
    return {
      totalReconhecidas: linhasParseadas.length,
      matrizSelecionada: null,
      matrizesAlternativas: [],
      linhas: linhasParseadas.map((l) => ({
        ...l,
        statusLinha: "unmatched",
        disciplinaId: null,
        motivo: "Matriz não encontrada",
      })),
    };
  }

  const porCodigo = new Map(matriz.disciplinas.map((d) => [d.codigo.toUpperCase(), d]));

  const linhas: LinhaImportacao[] = linhasParseadas.map((l) => {
    const cod = l.codigo?.toUpperCase() ?? "";
    const disciplina = porCodigo.get(cod);
    if (disciplina) {
      return {
        ...l,
        statusLinha: "matched",
        disciplinaId: disciplina.id,
        motivo: null,
      };
    }
    return {
      ...l,
      statusLinha: "unmatched",
      disciplinaId: null,
      motivo: `Código ${l.codigo ?? "?"} não está nesta matriz`,
    };
  });

  const totalMatches = linhas.filter((l) => l.statusLinha === "matched").length;

  return {
    totalReconhecidas: linhasParseadas.length,
    matrizSelecionada: {
      id: matriz.id,
      nome: matriz.nome,
      cursoNome: matriz.curso.nome,
      totalDisciplinas: matriz.disciplinas.length,
      totalMatches,
    },
    matrizesAlternativas: [],
    linhas,
  };
}

export async function buscarAlunos(
  usuarioCoordenadorId: string,
  termo: string,
): Promise<Array<{ id: string; nome: string; email: string }>> {
  const t = termo.trim();
  if (!t) return [];
  const cursoIds = await listarCursosCoordenadosPor(usuarioCoordenadorId);
  if (cursoIds.length === 0) return [];
  return db.usuario.findMany({
    where: {
      role: Role.ALUNO,
      ativo: true,
      AND: [
        {
          OR: [
            { cursoAtualId: { in: cursoIds } },
            { matrizCurricular: { cursoId: { in: cursoIds } } },
          ],
        },
        {
          OR: [
            { nome: { contains: t, mode: "insensitive" } },
            { email: { contains: t, mode: "insensitive" } },
          ],
        },
      ],
    },
    select: { id: true, nome: true, email: true },
    orderBy: { nome: "asc" },
    take: 20,
  });
}

export async function gerarPreviaImportacao(
  usuarioId: string,
  textoOuBuffer: string | Buffer,
  matrizPreferida: string | null = null,
): Promise<ResultadoPreviaImportacao> {
  const texto =
    typeof textoOuBuffer === "string"
      ? textoOuBuffer
      : await extrairTextoPdf(textoOuBuffer);

  const linhasParseadas = parseTextoHistorico(texto);
  if (linhasParseadas.length === 0) {
    return {
      totalReconhecidas: 0,
      matrizSelecionada: null,
      matrizesAlternativas: [],
      linhas: [],
    };
  }

  const ranking = await rankearMatrizes(usuarioId, linhasParseadas);
  let escolhida: MatrizCandidata | null = null;
  if (matrizPreferida) {
    escolhida = ranking.find((m) => m.id === matrizPreferida) ?? null;
  }
  if (
    (!escolhida || escolhida.totalMatches === 0) &&
    ranking.length > 0 &&
    ranking[0]!.totalMatches > 0
  ) {
    escolhida = ranking[0]!;
  }

  const linhas: LinhaImportacao[] = escolhida
    ? await classificarLinhas(escolhida.id, linhasParseadas)
    : linhasParseadas.map((l) => ({
        ...l,
        statusLinha: "unmatched" as const,
        disciplinaId: null,
        motivo: "Nenhuma matriz selecionada. Escolha uma manualmente.",
      }));

  return {
    totalReconhecidas: linhasParseadas.length,
    matrizSelecionada: escolhida,
    matrizesAlternativas: ranking.filter((m) => m.id !== escolhida?.id),
    linhas,
  };
}
