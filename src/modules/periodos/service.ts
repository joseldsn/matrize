import {
  Prisma,
  StatusMatriz,
  StatusPeriodo,
  StatusValidacaoDado,
  type CorDisciplina,
  type Curso,
  type DiaSemana,
  type OfertaDisciplina,
  type PeriodoLetivo,
  type Universidade,
} from "@prisma/client";

import { db } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { exigirCoordenacaoDoCurso } from "@/lib/auth/permissoes";
import { detectarConflitosDeRecurso } from "@/lib/conflito-recurso";
import type { AvaliacaoExclusao } from "@/modules/matrizes/exclusao";
import {
  RecursoDuplicado,
  RecursoNaoEncontrado,
  RegraDeNegocio,
} from "@/lib/erros";
import type {
  PeriodoDuplicacaoInput,
  PeriodoEdicaoInput,
  PeriodoInput,
} from "./schemas";
import { avaliarExclusaoPeriodo, type LigacoesPeriodo } from "./exclusao";
import { recusaPorMatrizEmRascunho, resumirPublicacaoPeriodo, sugestaoDuplicacao, type ResumoPublicacaoPeriodo } from "./lista";

export type PeriodoComCurso = PeriodoLetivo & {
  curso: Curso & { universidade: Universidade };
};

export type PeriodoComOfertas = PeriodoComCurso & {
  ofertas: (OfertaDisciplina & {
    disciplina: {
      id: string;
      codigo: string;
      nome: string;
      periodoRecomendado: number;
      cor: CorDisciplina | null;
      matriz: { id: string; nome: string; anoInicio: number; status: StatusMatriz };
    };
    horarios: { id: string; diaSemana: string; horaInicio: string; horaFim: string; sala: string | null }[];
  })[];
};

export async function obterPeriodoParaCoordenador(
  id: string,
  usuarioId: string,
): Promise<PeriodoComOfertas> {
  const periodo = await db.periodoLetivo.findUnique({
    where: { id },
    include: {
      curso: { include: { universidade: true } },
      ofertas: {
        include: {
          disciplina: {
            select: {
              id: true,
              codigo: true,
              nome: true,
              periodoRecomendado: true,
              cor: true,
              matriz: { select: { id: true, nome: true, anoInicio: true, status: true } },
            },
          },
          horarios: {
            orderBy: [{ diaSemana: "asc" }, { horaInicio: "asc" }],
          },
        },
        orderBy: [{ ativa: "desc" }, { disciplina: { codigo: "asc" } }, { turma: "asc" }],
      },
    },
  });
  if (!periodo) throw new RecursoNaoEncontrado("Oferta");
  await exigirCoordenacaoDoCurso(usuarioId, periodo.cursoId);
  return periodo;
}

function normalizarNome(s: string) {
  return s.trim();
}

export async function criarPeriodo(
  usuarioId: string,
  dados: PeriodoInput,
): Promise<PeriodoComCurso> {
  await exigirCoordenacaoDoCurso(usuarioId, dados.cursoId);

  const curso = await db.curso.findUnique({ where: { id: dados.cursoId } });
  if (!curso) throw new RecursoNaoEncontrado("Curso");
  if (!curso.ativo) {
    throw new RegraDeNegocio("Não é possível criar oferta em curso inativo.");
  }

  let criado: PeriodoComCurso;
  try {
    criado = await db.periodoLetivo.create({
      data: {
        cursoId: dados.cursoId,
        nome: normalizarNome(dados.nome),
        ano: dados.ano,
        semestre: dados.semestre,
      },
      include: { curso: { include: { universidade: true } } },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new RecursoDuplicado(
        `Já existe uma oferta ${dados.ano}/${dados.semestre} para este curso.`,
        "semestre",
      );
    }
    throw e;
  }
  await auditar({
    usuarioId,
    acao: "periodo.criar",
    entidade: "PeriodoLetivo",
    entidadeId: criado.id,
    cursoId: criado.cursoId,
    depois: { nome: criado.nome, ano: criado.ano, semestre: criado.semestre },
  });
  return criado;
}

export async function atualizarMetaPeriodo(
  id: string,
  usuarioId: string,
  dados: PeriodoEdicaoInput,
): Promise<PeriodoComCurso> {
  const periodo = await obterPeriodoParaCoordenador(id, usuarioId);

  if (periodo.status === StatusPeriodo.ARQUIVADO) {
    throw new RegraDeNegocio("Oferta arquivada é somente leitura.");
  }

  let atualizado: PeriodoComCurso;
  try {
    atualizado = await db.periodoLetivo.update({
      where: { id },
      data: {
        nome: normalizarNome(dados.nome),
        ano: dados.ano,
        semestre: dados.semestre,
      },
      include: { curso: { include: { universidade: true } } },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new RecursoDuplicado(
        `Já existe uma oferta ${dados.ano}/${dados.semestre} para este curso.`,
        "semestre",
      );
    }
    throw e;
  }
  await auditar({
    usuarioId,
    acao: "periodo.atualizar",
    entidade: "PeriodoLetivo",
    entidadeId: id,
    cursoId: atualizado.cursoId,
    antes: { nome: periodo.nome, ano: periodo.ano, semestre: periodo.semestre },
    depois: { nome: atualizado.nome, ano: atualizado.ano, semestre: atualizado.semestre },
  });
  return atualizado;
}

export async function publicarPeriodo(
  id: string,
  usuarioId: string,
): Promise<PeriodoComCurso> {
  const periodo = await obterPeriodoParaCoordenador(id, usuarioId);

  if (periodo.status === StatusPeriodo.PUBLICADO) {
    throw new RegraDeNegocio("Oferta já está publicada.");
  }
  if (periodo.status === StatusPeriodo.ARQUIVADO) {
    throw new RegraDeNegocio("Oferta arquivada não pode ser republicada.");
  }

  const ofertasAtivas = periodo.ofertas.filter((o) => o.ativa).length;
  if (ofertasAtivas === 0) {
    throw new RegraDeNegocio("Adicione ao menos uma turma ativa antes de publicar.");
  }
  const recusaMatriz = recusaPorMatrizEmRascunho(matrizesEmRascunho(periodo.ofertas));
  if (recusaMatriz) throw new RegraDeNegocio(recusaMatriz);

  const publicado = await db.periodoLetivo.update({
    where: { id },
    data: { status: StatusPeriodo.PUBLICADO, publicadoEm: new Date() },
    include: { curso: { include: { universidade: true } } },
  });
  await auditar({
    usuarioId,
    acao: "periodo.publicar",
    entidade: "PeriodoLetivo",
    entidadeId: id,
    cursoId: publicado.cursoId,
    depois: { status: publicado.status, publicadoEm: publicado.publicadoEm },
  });
  return publicado;
}

export async function arquivarPeriodo(
  id: string,
  usuarioId: string,
): Promise<PeriodoComCurso> {
  const periodo = await obterPeriodoParaCoordenador(id, usuarioId);
  if (periodo.status === StatusPeriodo.ARQUIVADO) {
    throw new RegraDeNegocio("Oferta já está arquivada.");
  }
  const arquivado = await db.periodoLetivo.update({
    where: { id },
    data: { status: StatusPeriodo.ARQUIVADO },
    include: { curso: { include: { universidade: true } } },
  });
  await auditar({
    usuarioId,
    acao: "periodo.arquivar",
    entidade: "PeriodoLetivo",
    entidadeId: id,
    cursoId: arquivado.cursoId,
    antes: { status: periodo.status },
    depois: { status: arquivado.status },
  });
  return arquivado;
}

export async function verificarExclusaoPeriodo(
  id: string,
  status: StatusPeriodo,
): Promise<{ ligacoes: LigacoesPeriodo; avaliacao: AvaliacaoExclusao }> {
  const [planejamentos, ofertasPlanejadas, alunosNaFila, ofertas, horarios] = await Promise.all([
    db.planejamentoAluno.count({ where: { periodoLetivoId: id } }),
    db.planejamentoAlunoOferta.count({ where: { oferta: { periodoLetivoId: id } } }),
    db.filaEspera.findMany({ where: { oferta: { periodoLetivoId: id } }, distinct: ["alunoId"], select: { alunoId: true } }),
    db.ofertaDisciplina.count({ where: { periodoLetivoId: id } }),
    db.horarioAula.count({ where: { oferta: { periodoLetivoId: id } } }),
  ]);
  const ligacoes = { planejamentos, ofertasPlanejadas, naFila: alunosNaFila.length, ofertas, horarios };
  return { ligacoes, avaliacao: avaliarExclusaoPeriodo(ligacoes, status) };
}

export async function excluirPeriodo(
  id: string,
  usuarioId: string,
): Promise<{ nome: string; cursoId: string }> {
  const periodo = await obterPeriodoParaCoordenador(id, usuarioId);

  const { avaliacao } = await verificarExclusaoPeriodo(id, periodo.status);
  if (!avaliacao.permitido) throw new RegraDeNegocio(avaliacao.recusa);

  try {
    await db.periodoLetivo.delete({ where: { id } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003") {
      throw new RegraDeNegocio(
        "Não é possível excluir esta oferta: existem dados vinculados a ela. " +
          "Arquive a oferta em vez de excluí-la.",
      );
    }
    throw e;
  }

  await auditar({
    usuarioId,
    acao: "periodo.excluir",
    entidade: "PeriodoLetivo",
    entidadeId: id,
    cursoId: periodo.cursoId,
    antes: {
      nome: periodo.nome,
      status: periodo.status,
      ano: periodo.ano,
      semestre: periodo.semestre,
      ofertas: periodo.ofertas.length,
    },
  });

  return { nome: periodo.nome, cursoId: periodo.cursoId };
}

// Cada oferta copiada grava duas vezes (a oferta e os horários), e com banco remoto os 5 s padrão da
// transação do Prisma não bastam (P2028).
const TRANSACAO_DA_DUPLICACAO = { timeout: 30000, maxWait: 10000 };

export async function duplicarPeriodo(
  origemId: string,
  usuarioId: string,
  dados: PeriodoDuplicacaoInput,
): Promise<PeriodoComCurso> {
  const origem = await obterPeriodoParaCoordenador(origemId, usuarioId);

  return db.$transaction(async (tx) => {
    let novo;
    try {
      novo = await tx.periodoLetivo.create({
        data: {
          cursoId: origem.cursoId,
          nome: normalizarNome(dados.novoNome),
          ano: dados.novoAno,
          semestre: dados.novoSemestre,
        },
        include: { curso: { include: { universidade: true } } },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new RecursoDuplicado(
          `Já existe uma oferta ${dados.novoAno}/${dados.novoSemestre} para este curso.`,
          "novoSemestre",
        );
      }
      throw e;
    }

    for (const oferta of origem.ofertas) {
      if (!oferta.ativa) continue;
      const ofertaCopia = await tx.ofertaDisciplina.create({
        data: {
          periodoLetivoId: novo.id,
          disciplinaId: oferta.disciplinaId,
          turma: oferta.turma,
          professor: oferta.professor,
          sala: oferta.sala,
          escopoMatricula: oferta.escopoMatricula,
          campus: oferta.campus,
          modalidade: oferta.modalidade,
          observacoes: oferta.observacoes,
        },
      });
      if (oferta.horarios.length > 0) {
        await tx.horarioAula.createMany({
          data: oferta.horarios.map((h) => ({
            ofertaDisciplinaId: ofertaCopia.id,
            diaSemana: h.diaSemana as "SEGUNDA" | "TERCA" | "QUARTA" | "QUINTA" | "SEXTA" | "SABADO",
            horaInicio: h.horaInicio,
            horaFim: h.horaFim,
            sala: h.sala,
          })),
        });
      }
    }

    return novo;
  }, TRANSACAO_DA_DUPLICACAO).then(async (novo) => {
    await auditar({
      usuarioId,
      acao: "periodo.duplicar",
      entidade: "PeriodoLetivo",
      entidadeId: novo.id,
      cursoId: novo.cursoId,
      antes: { origemId: origem.id, origemNome: origem.nome },
      depois: { nome: novo.nome, ano: novo.ano, semestre: novo.semestre },
    });
    return novo;
  });
}

export async function prepararPublicacaoPeriodo(id: string, usuarioId: string): Promise<ResumoPublicacaoPeriodo> {
  const periodo = await obterPeriodoParaCoordenador(id, usuarioId);
  const ativas = periodo.ofertas.filter((o) => o.ativa);
  const conflitos = detectarConflitosDeRecurso(
    ativas.map((o) => ({
      ofertaId: o.id,
      ofertaRotulo: `${o.disciplina.codigo} Turma ${o.turma}`,
      professor: o.professor,
      sala: o.sala,
      campus: o.campus,
      horarios: o.horarios.map((h) => ({
        diaSemana: h.diaSemana as DiaSemana,
        horaInicio: h.horaInicio,
        horaFim: h.horaFim,
      })),
    })),
  );
  return resumirPublicacaoPeriodo({
    status: periodo.status,
    ofertasAtivas: ativas.length,
    conflitos: conflitos.length,
    matrizesEmRascunho: matrizesEmRascunho(periodo.ofertas),
  });
}

function matrizesEmRascunho(ofertas: PeriodoComOfertas["ofertas"]): string[] {
  const nomes = ofertas
    .filter((o) => o.ativa && o.disciplina.matriz.status === StatusMatriz.RASCUNHO)
    .map((o) => o.disciplina.matriz.nome);
  return [...new Set(nomes)].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export async function prepararDuplicacaoPeriodo(
  id: string,
  usuarioId: string,
): Promise<{ nome: string; ano: number; semestre: 1 | 2; ofertasAtivas: number; cursoNome: string }> {
  const origem = await obterPeriodoParaCoordenador(id, usuarioId);
  const ocupados = await db.periodoLetivo.findMany({
    where: { cursoId: origem.cursoId },
    select: { ano: true, semestre: true },
  });
  return {
    ...sugestaoDuplicacao(origem, ocupados),
    ofertasAtivas: origem.ofertas.filter((o) => o.ativa).length,
    cursoNome: origem.curso.nome,
  };
}

export async function marcarPeriodoComoConferido(id: string, usuarioId: string): Promise<void> {
  const periodo = await obterPeriodoParaCoordenador(id, usuarioId);
  if (periodo.status === StatusPeriodo.ARQUIVADO) {
    throw new RegraDeNegocio("Oferta arquivada é somente leitura.");
  }
  if (periodo.statusValidacao !== StatusValidacaoDado.PENDENTE_CONFERENCIA) {
    throw new RegraDeNegocio("Esta oferta não está pendente de conferência.");
  }
  await db.$transaction([
    db.periodoLetivo.update({ where: { id }, data: { statusValidacao: StatusValidacaoDado.OFICIAL_CONFERIDO } }),
    db.ofertaDisciplina.updateMany({
      where: { periodoLetivoId: id, statusValidacao: StatusValidacaoDado.PENDENTE_CONFERENCIA },
      data: { statusValidacao: StatusValidacaoDado.OFICIAL_CONFERIDO },
    }),
  ]);
  await auditar({
    usuarioId,
    acao: "periodo.conferir",
    entidade: "PeriodoLetivo",
    entidadeId: id,
    cursoId: periodo.cursoId,
    antes: { nome: periodo.nome, statusValidacao: periodo.statusValidacao },
    depois: { nome: periodo.nome, statusValidacao: StatusValidacaoDado.OFICIAL_CONFERIDO },
  });
}
