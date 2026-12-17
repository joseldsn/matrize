import {
  Prisma,
  StatusMatriz,
  StatusPeriodo,
  type Disciplina,
  type OfertaDisciplina,
} from "@prisma/client";

import { db } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { exigirCoordenacaoDoCurso } from "@/lib/auth/permissoes";
import {
  RecursoDuplicado,
  RecursoNaoEncontrado,
  RegraDeNegocio,
} from "@/lib/erros";
import { ofertaTemConflitoInterno } from "@/lib/conflito";
import type { OfertaInput } from "./schemas";

export type OfertaCompleta = OfertaDisciplina & {
  disciplina: Disciplina;
  horarios: { id: string; diaSemana: string; horaInicio: string; horaFim: string }[];
};

export type DisciplinaOfertavel = Disciplina & {
  matriz: { id: string; nome: string; anoInicio: number };
};

async function obterPeriodoComPermissao(periodoId: string, usuarioId: string) {
  const periodo = await db.periodoLetivo.findUnique({
    where: { id: periodoId },
    select: { id: true, cursoId: true, status: true },
  });
  if (!periodo) throw new RecursoNaoEncontrado("Oferta");
  await exigirCoordenacaoDoCurso(usuarioId, periodo.cursoId);
  return periodo;
}

export async function obterOfertaParaCoordenador(
  ofertaId: string,
  usuarioId: string,
): Promise<
  OfertaCompleta & {
    disciplina: DisciplinaOfertavel;
    periodo: { id: string; cursoId: string; status: StatusPeriodo; nome: string };
  }
> {
  const oferta = await db.ofertaDisciplina.findUnique({
    where: { id: ofertaId },
    include: {
      disciplina: { include: { matriz: { select: { id: true, nome: true, anoInicio: true } } } },
      horarios: { orderBy: [{ diaSemana: "asc" }, { horaInicio: "asc" }] },
      periodoLetivo: { select: { id: true, cursoId: true, status: true, nome: true } },
    },
  });
  if (!oferta) throw new RecursoNaoEncontrado("Turma");
  await exigirCoordenacaoDoCurso(usuarioId, oferta.periodoLetivo.cursoId);
  return {
    ...oferta,
    periodo: oferta.periodoLetivo,
  };
}

export async function listarDisciplinasOfertaveis(
  periodoId: string,
  usuarioId: string,
): Promise<DisciplinaOfertavel[]> {
  const periodo = await obterPeriodoComPermissao(periodoId, usuarioId);
  return db.disciplina.findMany({
    where: {
      ativa: true,
      matriz: {
        cursoId: periodo.cursoId,
        status: StatusMatriz.PUBLICADA,
      },
    },
    include: { matriz: { select: { id: true, nome: true, anoInicio: true } } },
    orderBy: [
      { matriz: { anoInicio: "desc" } },
      { periodoRecomendado: "asc" },
      { codigo: "asc" },
    ],
  });
}

function validarHorariosOuLancar(input: OfertaInput): void {
  if (ofertaTemConflitoInterno(input.horarios)) {
    throw new RegraDeNegocio(
      "Os horários informados se sobrepõem no mesmo dia. Ajuste antes de salvar.",
      "horarios",
    );
  }
}

function normalizar(d: OfertaInput): OfertaInput {
  return {
    ...d,
    turma: d.turma.trim().toUpperCase(),
    professor: d.professor?.trim() || null,
    sala: d.sala?.trim() || null,
    campus: d.campus?.trim() || null,
    observacoes: d.observacoes?.trim() || null,
  };
}

export async function criarOferta(
  periodoId: string,
  usuarioId: string,
  dados: OfertaInput,
): Promise<OfertaCompleta> {
  const periodo = await obterPeriodoComPermissao(periodoId, usuarioId);
  if (periodo.status === StatusPeriodo.ARQUIVADO) {
    throw new RegraDeNegocio("Oferta arquivada é somente leitura.");
  }

  const disciplina = await db.disciplina.findUnique({
    where: { id: dados.disciplinaId },
    include: { matriz: { select: { cursoId: true, status: true } } },
  });
  if (!disciplina || disciplina.matriz.cursoId !== periodo.cursoId) {
    throw new RecursoNaoEncontrado("Disciplina");
  }
  if (disciplina.matriz.status !== StatusMatriz.PUBLICADA) {
    throw new RegraDeNegocio(
      "Só é possível ofertar disciplinas de uma grade curricular publicada.",
      "disciplinaId",
    );
  }
  if (!disciplina.ativa) {
    throw new RegraDeNegocio("Disciplina selecionada está inativa.", "disciplinaId");
  }

  const norm = normalizar(dados);
  validarHorariosOuLancar(norm);

  let criada: OfertaCompleta;
  try {
    criada = await db.ofertaDisciplina.create({
      data: {
        periodoLetivoId: periodoId,
        disciplinaId: norm.disciplinaId,
        turma: norm.turma,
        professor: norm.professor,
        sala: norm.sala,
        campus: norm.campus,
        modalidade: norm.modalidade ?? null,
        observacoes: norm.observacoes,
        horarios: { create: norm.horarios },
      },
      include: {
        disciplina: true,
        horarios: { orderBy: [{ diaSemana: "asc" }, { horaInicio: "asc" }] },
      },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new RecursoDuplicado(
        `Já existe a turma ${norm.turma} desta disciplina nesta oferta.`,
        "turma",
      );
    }
    throw e;
  }
  await auditar({
    usuarioId,
    acao: "oferta.criar",
    entidade: "OfertaDisciplina",
    entidadeId: criada.id,
    cursoId: periodo.cursoId,
    depois: {
      disciplinaId: criada.disciplinaId,
      turma: criada.turma,
      professor: criada.professor,
      sala: criada.sala,
      horarios: criada.horarios.length,
    },
  });
  return criada;
}

export async function atualizarOferta(
  ofertaId: string,
  usuarioId: string,
  dados: OfertaInput,
): Promise<OfertaCompleta> {
  const oferta = await obterOfertaParaCoordenador(ofertaId, usuarioId);
  if (oferta.periodo.status === StatusPeriodo.ARQUIVADO) {
    throw new RegraDeNegocio("Oferta arquivada é somente leitura.");
  }

  const disciplina = await db.disciplina.findUnique({
    where: { id: dados.disciplinaId },
    include: { matriz: { select: { cursoId: true, status: true } } },
  });
  if (!disciplina || disciplina.matriz.cursoId !== oferta.periodo.cursoId) {
    throw new RecursoNaoEncontrado("Disciplina");
  }
  if (disciplina.matriz.status !== StatusMatriz.PUBLICADA) {
    throw new RegraDeNegocio(
      "Só é possível ofertar disciplinas de uma grade curricular publicada.",
      "disciplinaId",
    );
  }
  if (!disciplina.ativa) {
    throw new RegraDeNegocio("Disciplina selecionada está inativa.", "disciplinaId");
  }

  const norm = normalizar(dados);
  validarHorariosOuLancar(norm);

  let atualizada: OfertaCompleta;
  try {
    atualizada = await db.$transaction(async (tx) => {
      const atualizada = await tx.ofertaDisciplina.update({
        where: { id: ofertaId },
        data: {
          disciplinaId: norm.disciplinaId,
          turma: norm.turma,
          professor: norm.professor,
          sala: norm.sala,
          campus: norm.campus,
          modalidade: norm.modalidade ?? null,
          observacoes: norm.observacoes,
        },
      });
      const salaDaAula = new Map(
        (
          await tx.horarioAula.findMany({
            where: { ofertaDisciplinaId: ofertaId, sala: { not: null } },
            select: { diaSemana: true, horaInicio: true, horaFim: true, sala: true },
          })
        ).map((h) => [`${h.diaSemana}|${h.horaInicio}|${h.horaFim}`, h.sala]),
      );
      await tx.horarioAula.deleteMany({ where: { ofertaDisciplinaId: ofertaId } });
      if (norm.horarios.length > 0) {
        await tx.horarioAula.createMany({
          data: norm.horarios.map((h) => ({
            ofertaDisciplinaId: ofertaId,
            diaSemana: h.diaSemana,
            horaInicio: h.horaInicio,
            horaFim: h.horaFim,
            sala: salaDaAula.get(`${h.diaSemana}|${h.horaInicio}|${h.horaFim}`) ?? null,
          })),
        });
      }
      const completa = await tx.ofertaDisciplina.findUniqueOrThrow({
        where: { id: atualizada.id },
        include: {
          disciplina: true,
          horarios: { orderBy: [{ diaSemana: "asc" }, { horaInicio: "asc" }] },
        },
      });
      return completa;
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new RecursoDuplicado(
        `Já existe a turma ${norm.turma} desta disciplina nesta oferta.`,
        "turma",
      );
    }
    throw e;
  }
  await auditar({
    usuarioId,
    acao: "oferta.atualizar",
    entidade: "OfertaDisciplina",
    entidadeId: ofertaId,
    cursoId: oferta.periodo.cursoId,
    antes: {
      turma: oferta.turma,
      professor: oferta.professor,
      sala: oferta.sala,
      horarios: oferta.horarios.length,
    },
    depois: {
      turma: atualizada.turma,
      professor: atualizada.professor,
      sala: atualizada.sala,
      horarios: atualizada.horarios.length,
    },
  });
  return atualizada;
}

export async function alternarAtivacaoOferta(
  ofertaId: string,
  usuarioId: string,
): Promise<OfertaCompleta> {
  const oferta = await obterOfertaParaCoordenador(ofertaId, usuarioId);
  if (oferta.periodo.status === StatusPeriodo.ARQUIVADO) {
    throw new RegraDeNegocio("Oferta arquivada é somente leitura.");
  }
  const atualizada = await db.ofertaDisciplina.update({
    where: { id: ofertaId },
    data: { ativa: !oferta.ativa },
    include: {
      disciplina: true,
      horarios: { orderBy: [{ diaSemana: "asc" }, { horaInicio: "asc" }] },
    },
  });
  await auditar({
    usuarioId,
    acao: atualizada.ativa ? "oferta.ativar" : "oferta.desativar",
    entidade: "OfertaDisciplina",
    entidadeId: ofertaId,
    cursoId: oferta.periodo.cursoId,
    antes: { ativa: oferta.ativa },
    depois: { ativa: atualizada.ativa },
  });
  return atualizada;
}
