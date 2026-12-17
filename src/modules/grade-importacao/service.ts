import {
  Prisma,
  StatusMatriz,
  StatusValidacaoDado,
  TipoPreRequisito,
  type TipoDisciplina as TipoDisciplinaT,
} from "@prisma/client";

import { db } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { RecursoDuplicado, RegraDeNegocio } from "@/lib/erros";
import {
  exigirCoordenacaoDoCurso,
  listarCursosCoordenadosPor,
} from "@/lib/auth/permissoes";
import { erroDaDivisao } from "@/modules/disciplinas/carga";
import { disciplinaSchema } from "@/modules/disciplinas/schemas";
import { matrizDoCurriculo, type MatrizDoCurriculo } from "@/modules/importacao-sie/curriculo";
import { ehRelatorioCurriculoSie, parsearCurriculoSie } from "@/modules/importacao-sie/parser-curriculo";
import { duplicarMatriz } from "@/modules/matrizes/service";
import { ehRelatorioOfertasTabular, ehRelatorioOfertasUfu } from "@/modules/ofertas-importacao/parser-pdf";
import { extrairItensPdf } from "@/lib/pdf/extrair-itens";
import { ehHistoricoVisualGrade } from "./parser-pdf";
import { arestasDaImportacao, arestasDoCurriculo } from "./pre-requisitos";
import { PERIODO_MAX, periodosDaImportacao } from "./revisao";

export class PdfNaoReconhecido extends RegraDeNegocio {
  constructor(
    motivo: string,
    public readonly oQueFazer: string,
  ) {
    super(motivo);
  }
}

export interface CursoCandidato {
  id: string;
  nome: string;
  codigo: string | null;
  sigla: string;
}

export interface GradeExistente {
  id: string;
  nome: string;
  status: StatusMatriz;
  anoInicio: number;
  qtdePeriodos: number;
  qtdeDisciplinas: number;
}

export interface DestinoGrade {
  gradeExistente: GradeExistente | null;
  codigosExistentes: string[];
  anosOcupados: number[];
  nomesDoCurso: string[];
}

export interface CabecalhoCurriculoGrade {
  cursoCodigo: string | null;
  cursoNome: string | null;
  versao: string | null;
  anoInicio: number | null;
  situacaoVersao: string | null;
}

export interface ItemGradePrevia {
  codigo: string;
  nome: string;
  cargaHoraria: number;
  chTeorica: number | null;
  chPratica: number | null;
  tipo: TipoDisciplinaT;
  periodoRecomendado: number | null;
  secao: "OBRIG" | "OPT";
  jaExiste: boolean;
  chSuspeita: boolean;
  preRequisitos: string[];
  requisitoTexto: string | null;
}

export interface ResultadoPreviaGrade {
  cabecalho: CabecalhoCurriculoGrade;
  cursoResolvido: CursoCandidato | null;
  cursosCandidatos: CursoCandidato[];
  anoInicio: number | null;
  gradeExistente: GradeExistente | null;
  anosOcupados: number[];
  nomesDoCurso: string[];
  itens: ItemGradePrevia[];
  carga: MatrizDoCurriculo["carga"];
  avisos: string[];
  totais: {
    obrig: number;
    opt: number;
    novas: number;
    jaExistentes: number;
    preRequisitos: number;
  };
}

const STOPWORDS = new Set([
  "graduacao",
  "bacharelado",
  "licenciatura",
  "noturno",
  "diurno",
  "integral",
  "demonstracao",
  "curso",
  "tecnologia",
  "the",
]);

function tokensSignificativos(texto: string): Set<string> {
  return new Set(
    texto
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3 && !STOPWORDS.has(t)),
  );
}

function overlap(a: Set<string>, b: Set<string>): number {
  let n = 0;
  for (const t of a) if (b.has(t)) n++;
  return n;
}

export async function resolverCurso(
  usuarioId: string,
  cabecalho: Pick<CabecalhoCurriculoGrade, "cursoCodigo" | "cursoNome">,
  cursoIdForcado?: string,
): Promise<{ resolvido: CursoCandidato | null; candidatos: CursoCandidato[] }> {
  const cursoIds = await listarCursosCoordenadosPor(usuarioId);
  if (cursoIds.length === 0) return { resolvido: null, candidatos: [] };

  const cursos = await db.curso.findMany({
    where: { id: { in: cursoIds }, ativo: true },
    select: {
      id: true,
      nome: true,
      codigo: true,
      universidade: { select: { sigla: true } },
    },
    orderBy: { nome: "asc" },
  });
  const candidatos: CursoCandidato[] = cursos.map((c) => ({
    id: c.id,
    nome: c.nome,
    codigo: c.codigo,
    sigla: c.universidade.sigla,
  }));

  if (cursoIdForcado) {
    const forc = candidatos.find((c) => c.id === cursoIdForcado);
    if (forc) return { resolvido: forc, candidatos };
  }

  if (cabecalho.cursoCodigo) {
    const alvo = cabecalho.cursoCodigo.toUpperCase();
    const m = candidatos.find((c) => c.codigo?.toUpperCase() === alvo);
    if (m) return { resolvido: m, candidatos };
  }

  if (cabecalho.cursoNome) {
    const alvo = tokensSignificativos(cabecalho.cursoNome);
    let melhor: CursoCandidato | null = null;
    let melhorScore = 0;
    for (const c of candidatos) {
      const s = overlap(alvo, tokensSignificativos(c.nome));
      if (s > melhorScore) {
        melhorScore = s;
        melhor = c;
      }
    }
    if (melhor && melhorScore >= 2) return { resolvido: melhor, candidatos };
  }

  if (candidatos.length === 1) return { resolvido: candidatos[0]!, candidatos };

  return { resolvido: null, candidatos };
}

export interface OpcoesPreviaGrade {
  cursoIdForcado?: string;
  anoForcado?: number;
}

export async function lerCurriculoDoPdf(buffer: Buffer): Promise<MatrizDoCurriculo> {
  const paginas = await extrairItensPdf(buffer);
  if (!ehRelatorioCurriculoSie(paginas)) {
    if (ehHistoricoVisualGrade(paginas)) {
      throw new PdfNaoReconhecido(
        "Este PDF é um Histórico Visual, documento de aluno.",
        "Para a matriz, envie o relatório Currículo dos Cursos (11.02.01.99.13).",
      );
    }
    if (ehRelatorioOfertasUfu(paginas) || ehRelatorioOfertasTabular(paginas)) {
      throw new PdfNaoReconhecido(
        "Este PDF é um relatório de oferta de disciplinas.",
        "As turmas se importam na oferta. Aqui, envie o Currículo dos Cursos (11.02.01.99.13).",
      );
    }
    throw new PdfNaoReconhecido(
      "Este PDF não é o relatório Currículo dos Cursos (11.02.01.99.13).",
      "Emita o relatório no sistema acadêmico da UFU e envie o PDF original, com texto selecionável.",
    );
  }
  const matriz = matrizDoCurriculo(parsearCurriculoSie(paginas));
  if (matriz.impedimentos.length) {
    throw new PdfNaoReconhecido(
      matriz.impedimentos.join(" "),
      "Confira se o texto do PDF é selecionável e envie de novo.",
    );
  }
  return matriz;
}

export async function gerarPreviaGrade(
  usuarioId: string,
  buffer: Buffer,
  opcoes: OpcoesPreviaGrade = {},
): Promise<ResultadoPreviaGrade> {
  const curriculo = await lerCurriculoDoPdf(buffer);
  const cabecalho: CabecalhoCurriculoGrade = {
    cursoCodigo: curriculo.curso.codigo,
    cursoNome: curriculo.curso.nome,
    versao: curriculo.versao,
    anoInicio: curriculo.anoInicio,
    situacaoVersao: curriculo.situacaoVersao,
  };

  const { resolvido, candidatos } = await resolverCurso(
    usuarioId,
    cabecalho,
    opcoes.cursoIdForcado,
  );
  const anoInicio = opcoes.anoForcado ?? cabecalho.anoInicio;

  const destino: DestinoGrade = resolvido
    ? await consultarDestino(resolvido.id, anoInicio)
    : { gradeExistente: null, codigosExistentes: [], anosOcupados: [], nomesDoCurso: [] };
  const gradeExistente = destino.gradeExistente;
  const codigosExistentes = new Set(destino.codigosExistentes);

  const itens: ItemGradePrevia[] = curriculo.disciplinas.map((d) => ({
    codigo: d.codigo,
    nome: d.nome,
    cargaHoraria: d.cargaHoraria,
    chTeorica: d.chTeorica,
    chPratica: d.chPratica,
    tipo: d.tipo,
    periodoRecomendado: d.periodo,
    secao: d.periodo === null ? "OPT" : "OBRIG",
    chSuspeita: erroDaDivisao(d) !== null,
    jaExiste: codigosExistentes.has(d.codigo.toUpperCase()),
    preRequisitos: d.preRequisitos,
    requisitoTexto: d.requisitoTexto,
  }));

  const novas = itens.filter((i) => !i.jaExiste).length;
  return {
    cabecalho,
    cursoResolvido: resolvido,
    cursosCandidatos: candidatos,
    anoInicio,
    gradeExistente,
    anosOcupados: destino.anosOcupados,
    nomesDoCurso: destino.nomesDoCurso,
    itens,
    carga: curriculo.carga,
    avisos: curriculo.avisos,
    totais: {
      obrig: itens.filter((i) => i.secao === "OBRIG").length,
      opt: itens.filter((i) => i.secao === "OPT").length,
      novas,
      jaExistentes: itens.length - novas,
      preRequisitos: itens.reduce((n, i) => n + i.preRequisitos.length, 0),
    },
  };
}

async function consultarDestino(cursoId: string, anoInicio: number | null): Promise<DestinoGrade> {
  const matrizes = await db.matrizCurricular.findMany({
    where: { cursoId },
    select: { anoInicio: true, nome: true },
    orderBy: { anoInicio: "asc" },
  });
  const anosOcupados = matrizes.map((m) => m.anoInicio);
  const nomesDoCurso = matrizes.map((m) => m.nome).reverse();
  if (anoInicio === null) return { gradeExistente: null, codigosExistentes: [], anosOcupados, nomesDoCurso };
  const matriz = await db.matrizCurricular.findUnique({
    where: { cursoId_anoInicio: { cursoId, anoInicio } },
    select: {
      id: true,
      nome: true,
      status: true,
      anoInicio: true,
      qtdePeriodos: true,
      _count: { select: { disciplinas: true } },
      disciplinas: { select: { codigo: true } },
    },
  });
  if (!matriz) return { gradeExistente: null, codigosExistentes: [], anosOcupados, nomesDoCurso };
  return {
    gradeExistente: {
      id: matriz.id,
      nome: matriz.nome,
      status: matriz.status,
      anoInicio: matriz.anoInicio,
      qtdePeriodos: matriz.qtdePeriodos,
      qtdeDisciplinas: matriz._count.disciplinas,
    },
    codigosExistentes: matriz.disciplinas.map((d) => d.codigo.toUpperCase()),
    anosOcupados,
    nomesDoCurso,
  };
}

export async function checarDestinoGrade(
  usuarioId: string,
  cursoId: string,
  anoInicio: number,
): Promise<DestinoGrade> {
  await exigirCoordenacaoDoCurso(usuarioId, cursoId);
  return consultarDestino(cursoId, anoInicio);
}

export interface ItemAplicarGrade {
  codigo: string;
  nome: string;
  cargaHoraria: number;
  chTeorica?: number | null;
  chPratica?: number | null;
  tipo: TipoDisciplinaT;
  periodoRecomendado: number | null;
}

export interface PayloadAplicarGrade {
  cursoId: string;
  anoInicio: number;
  nome: string;
  itens: ItemAplicarGrade[];
}

export interface ResultadoAplicarGrade {
  matrizId: string;
  criada: boolean;
  adicionadas: number;
  ignoradas: number;
  preRequisitos: number;
}

export interface FonteImportacao {
  documento: string;
  sha256: string;
  bytes: number;
}

export const DATASET_PDF_GRADE = "pdf-sie-coordenacao";

function validarItensGrade(payload: PayloadAplicarGrade) {
  const qtdePeriodos = periodosDaImportacao(payload.itens);
  const periodoOptativa = Math.min(PERIODO_MAX, qtdePeriodos + 1);

  const itensValidados = payload.itens.map((item) => {
    const ehOpcional = item.periodoRecomendado === null;
    const periodo = item.periodoRecomendado ?? periodoOptativa;
    const r = disciplinaSchema.safeParse({
      codigo: item.codigo,
      nome: item.nome,
      cargaHoraria: item.cargaHoraria,
      chTeorica: item.chTeorica ?? null,
      chPratica: item.chPratica ?? null,
      periodoRecomendado: periodo,
      tipo: ehOpcional ? "OPTATIVA" : item.tipo,
    });
    if (!r.success) {
      throw new RegraDeNegocio(
        `Disciplina ${item.codigo}: ${r.error.issues[0]?.message ?? "dados inválidos"}`,
      );
    }
    const carga = { cargaHoraria: r.data.cargaHoraria, chTeorica: r.data.chTeorica ?? null, chPratica: r.data.chPratica ?? null };
    const divisao = erroDaDivisao(carga);
    if (divisao) throw new RegraDeNegocio(`Disciplina ${item.codigo}: ${divisao.mensagem}`);
    return { ...r.data, ...carga };
  });
  return { qtdePeriodos, itensValidados };
}

export async function aplicarImportacaoGrade(
  usuarioId: string,
  payload: PayloadAplicarGrade,
  fonte?: FonteImportacao,
  curriculo?: MatrizDoCurriculo,
): Promise<ResultadoAplicarGrade> {
  await exigirCoordenacaoDoCurso(usuarioId, payload.cursoId);

  const nomeMatriz = payload.nome.trim() || `Matriz importada ${payload.anoInicio}`;
  const coletadoEm = new Date();

  const { qtdePeriodos, itensValidados } = validarItensGrade(payload);
  const doRelatorio = new Map(curriculo?.disciplinas.map((d) => [d.codigo.toUpperCase(), d]) ?? []);
  const cargaExigida = curriculo
    ? {
        chExigida: curriculo.carga.total,
        chOptativas: curriculo.carga.optativas,
        chComplementares: curriculo.carga.complementares,
        chMaximaSemestre: curriculo.chMaximaSemestre,
      }
    : null;

  const resultado = await db.$transaction(
    async (tx) => {
      const lote = fonte
        ? await tx.importacaoLote.create({
            data: {
              dataset: DATASET_PDF_GRADE,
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

      const camposMatriz = {
        id: true,
        status: true,
        chExigida: true,
        chOptativas: true,
        chComplementares: true,
        chMaximaSemestre: true,
      } as const;
      let matriz = await tx.matrizCurricular.findUnique({
        where: {
          cursoId_anoInicio: { cursoId: payload.cursoId, anoInicio: payload.anoInicio },
        },
        select: camposMatriz,
      });
      let criada = false;

      if (!matriz) {
        try {
          const nova = await tx.matrizCurricular.create({
            data: {
              cursoId: payload.cursoId,
              nome: nomeMatriz,
              anoInicio: payload.anoInicio,
              qtdePeriodos,
              ...(cargaExigida ?? {}),
              ...proveniencia,
            },
            select: camposMatriz,
          });
          matriz = nova;
          criada = true;
        } catch (e) {
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
            throw new RecursoDuplicado(
              `Já existe uma matriz deste curso com início em ${payload.anoInicio}.`,
              "anoInicio",
            );
          }
          throw e;
        }
      } else if (matriz.status !== StatusMatriz.RASCUNHO) {
        throw new RegraDeNegocio(
          "Esta matriz está publicada ou arquivada e não recebe disciplinas. " +
            "Crie uma cópia em rascunho e importe nela.",
        );
      }

      const existentes = await tx.disciplina.findMany({
        where: { matrizCurricularId: matriz.id },
        select: { id: true, codigo: true, periodoVisual: true, ordemVisual: true },
      });
      const setExistentes = new Set(existentes.map((d) => d.codigo.toUpperCase()));
      const idPorCodigo = new Map(existentes.map((d) => [d.codigo.toUpperCase(), d.id]));
      const novas = new Set<string>();
      const ordemPorColuna = new Map<number, number>();
      for (const d of existentes) {
        ordemPorColuna.set(
          d.periodoVisual,
          Math.max(ordemPorColuna.get(d.periodoVisual) ?? -1, d.ordemVisual),
        );
      }

      let adicionadas = 0;
      let ignoradas = 0;
      for (const item of itensValidados) {
        if (setExistentes.has(item.codigo.toUpperCase())) {
          ignoradas++;
          continue;
        }
        const coluna = item.periodoRecomendado;
        const proxOrdem = (ordemPorColuna.get(coluna) ?? -1) + 1;
        ordemPorColuna.set(coluna, proxOrdem);
        const codigo = item.codigo.toUpperCase();
        const lida = doRelatorio.get(codigo);
        try {
          const nova = await tx.disciplina.create({
            data: {
              matrizCurricularId: matriz.id,
              codigo: item.codigo,
              nome: item.nome,
              periodoRecomendado: coluna,
              periodoVisual: coluna,
              ordemVisual: proxOrdem,
              cargaHoraria: item.cargaHoraria,
              chTeorica: item.chTeorica,
              chPratica: item.chPratica,
              tipo: item.tipo,
              unidadeOfertante: lida?.unidade ?? null,
              chVencidaMinima: lida?.chVencidaMinima ?? null,
              periodosVencidosMinimo: lida?.periodosVencidosMinimo ?? null,
              ...proveniencia,
            },
            select: { id: true },
          });
          if (lida?.requisitoTexto) {
            await tx.disciplinaDetalhe.create({
              data: {
                disciplinaId: nova.id,
                preRequisitosTexto: lida.requisitoTexto,
                ...(lote ? { statusValidacao: StatusValidacaoDado.PENDENTE_CONFERENCIA } : {}),
              },
            });
          }
          setExistentes.add(codigo);
          idPorCodigo.set(codigo, nova.id);
          novas.add(codigo);
          adicionadas++;
        } catch (e) {
          // Se outro pedido gravou o mesmo código antes, pula a linha em vez de derrubar o lote.
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
            ignoradas++;
            continue;
          }
          throw e;
        }
      }

      let preRequisitos = 0;
      let preRequisitosEmCiclo = 0;
      if (curriculo && novas.size) {
        const atuais = criada
          ? []
          : await tx.preRequisitoDisciplina.findMany({
              where: { matrizCurricularId: matriz.id },
              select: { disciplinaOrigemId: true, disciplinaDestinoId: true },
            });
        const { criar, emCiclo } = arestasDaImportacao(
          arestasDoCurriculo(curriculo.disciplinas),
          idPorCodigo,
          novas,
          atuais.map((a) => ({ origem: a.disciplinaOrigemId, destino: a.disciplinaDestinoId })),
        );
        if (criar.length) {
          await tx.preRequisitoDisciplina.createMany({
            data: criar.map((a) => ({
              matrizCurricularId: matriz.id,
              disciplinaOrigemId: a.origem,
              disciplinaDestinoId: a.destino,
              tipo: TipoPreRequisito.OBRIGATORIO,
            })),
          });
        }
        preRequisitos = criar.length;
        preRequisitosEmCiclo = emCiclo;
      }

      if (!criada && adicionadas > 0 && cargaExigida) {
        const falta = {
          ...(matriz.chExigida === null ? { chExigida: cargaExigida.chExigida } : {}),
          ...(matriz.chOptativas === null ? { chOptativas: cargaExigida.chOptativas } : {}),
          ...(matriz.chComplementares === null
            ? { chComplementares: cargaExigida.chComplementares }
            : {}),
          ...(matriz.chMaximaSemestre === null
            ? { chMaximaSemestre: cargaExigida.chMaximaSemestre }
            : {}),
        };
        if (Object.keys(falta).length) await tx.matrizCurricular.update({ where: { id: matriz.id }, data: falta });
      }

      if (lote) {
        if (!criada && adicionadas === 0) {
          await tx.importacaoLote.delete({ where: { id: lote.id } });
        } else {
          if (!criada) await tx.matrizCurricular.update({ where: { id: matriz.id }, data: proveniencia });
          await tx.importacaoLote.update({
            where: { id: lote.id },
            data: {
              resumo: {
                status: "concluido",
                origem: "tela da coordenacao",
                arquivo: fonte!.documento,
                sha256: fonte!.sha256,
                bytes: fonte!.bytes,
                cursoId: payload.cursoId,
                anoInicio: payload.anoInicio,
                matrizId: matriz.id,
                criada,
                adicionadas,
                ignoradas,
                preRequisitos,
                preRequisitosEmCiclo,
              },
            },
          });
        }
      }

      return { matrizId: matriz.id, criada, adicionadas, ignoradas, preRequisitos };
    },
    { timeout: 20000, maxWait: 10000 },
  );

  await auditar({
    usuarioId,
    acao: "grade.importar_pdf",
    entidade: "MatrizCurricular",
    entidadeId: resultado.matrizId,
    cursoId: payload.cursoId,
    depois: {
      nome: nomeMatriz,
      criada: resultado.criada,
      anoInicio: payload.anoInicio,
      adicionadas: resultado.adicionadas,
      ignoradas: resultado.ignoradas,
      preRequisitos: resultado.preRequisitos,
      ...(fonte ? { arquivo: fonte.documento, sha256: fonte.sha256 } : {}),
    },
  });

  return resultado;
}

export async function importarGradeEmCopia(
  usuarioId: string,
  origemMatrizId: string,
  payload: PayloadAplicarGrade,
  fonte?: FonteImportacao,
  curriculo?: MatrizDoCurriculo,
): Promise<ResultadoAplicarGrade> {
  validarItensGrade(payload);
  const nova = await duplicarMatriz(origemMatrizId, usuarioId, {
    novoNome: payload.nome,
    novoAnoInicio: payload.anoInicio,
  });
  return aplicarImportacaoGrade(
    usuarioId,
    { ...payload, cursoId: nova.cursoId, anoInicio: nova.anoInicio },
    fonte,
    curriculo,
  );
}
