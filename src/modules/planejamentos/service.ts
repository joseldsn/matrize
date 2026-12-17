import { EscopoEquivalencia, LadoEquivalencia, Prisma, StatusPeriodo } from "@prisma/client";

import { corDsDaDisciplina } from "@/lib/cor-disciplina";
import { db } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { MODALIDADE_ROTULOS } from "@/lib/rotulos";
import type { TurmaDaSemana } from "@/modules/aluno/semana";
import { vagasParaOAluno } from "@/modules/ofertas/visao";
import {
  AcessoNegado,
  RecursoDuplicado,
  RecursoNaoEncontrado,
  RegraDeNegocio,
} from "@/lib/erros";

import {
  conferirEquivalencia,
  conferirLugarNaSemana,
  conferirSemana,
  conferirTurmaNaSemana,
  equivalenciaDaTurma,
  equivalenciaVale,
  lugarNaSemana,
  procuraEquivalencia,
  umaParaUma,
  type ParDoCurso,
  type TurmaParaLugar,
} from "./entrada";

const duplicado = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

async function ofertaParaSemana(ofertaId: string) {
  const oferta = await db.ofertaDisciplina.findUnique({
    where: { id: ofertaId },
    select: {
      id: true,
      ativa: true,
      turma: true,
      disciplinaId: true,
      periodoLetivoId: true,
      disciplina: { select: { matrizCurricularId: true } },
      periodoLetivo: { select: { status: true, ano: true, semestre: true } },
    },
  });
  if (!oferta) throw new RecursoNaoEncontrado("Turma");
  if (!oferta.ativa) {
    throw new RegraDeNegocio("Esta turma não está disponível.");
  }
  if (oferta.periodoLetivo.status !== StatusPeriodo.PUBLICADO) {
    throw new RegraDeNegocio(
      "Só é possível adicionar turmas de ofertas publicadas.",
    );
  }
  return oferta;
}

type OfertaParaSemana = Awaited<ReturnType<typeof ofertaParaSemana>>;

const SELECAO_PLANO = {
  id: true,
  alunoId: true,
  periodoLetivoId: true,
  periodoLetivo: { select: { cursoId: true, ano: true, semestre: true, status: true } },
  aluno: { select: { matrizCurricularId: true, cursoAtualId: true } },
  ofertas: {
    select: {
      id: true,
      oferta: {
        select: {
          id: true,
          turma: true,
          disciplinaId: true,
          periodoLetivoId: true,
          disciplina: { select: { nome: true, matrizCurricularId: true } },
        },
      },
    },
  },
} satisfies Prisma.PlanejamentoAlunoSelect;

type Plano = Prisma.PlanejamentoAlunoGetPayload<{ select: typeof SELECAO_PLANO }>;

type PlanoDaEntrada = Omit<Plano, "id"> & { id: string | null };

async function planoParaEntrada(alunoId: string, periodoLetivoId: string): Promise<PlanoDaEntrada> {
  const plano = await db.planejamentoAluno.findUnique({
    where: { alunoId_periodoLetivoId: { alunoId, periodoLetivoId } },
    select: SELECAO_PLANO,
  });
  if (plano) return plano;
  const periodo = conferirSemana(
    await db.periodoLetivo.findUnique({
      where: { id: periodoLetivoId },
      select: { cursoId: true, ano: true, semestre: true, status: true },
    }),
  );
  return {
    id: null,
    alunoId,
    periodoLetivoId,
    periodoLetivo: periodo,
    aluno: { matrizCurricularId: null, cursoAtualId: null },
    ofertas: [],
  };
}

async function carregarPlano(planejamentoId: string, alunoId: string): Promise<Plano> {
  const plano = await db.planejamentoAluno.findUnique({
    where: { id: planejamentoId },
    select: SELECAO_PLANO,
  });
  if (!plano) throw new RecursoNaoEncontrado("Planejamento");
  if (plano.alunoId !== alunoId) throw new AcessoNegado();
  return plano;
}

const ITENS_DA_EQUIVALENCIA = {
  select: {
    lado: true,
    disciplina: {
      select: { id: true, codigo: true, nome: true, matrizCurricularId: true, matriz: { select: { cursoId: true } } },
    },
  },
} satisfies Prisma.EquivalenciaItemFindManyArgs;

interface EquivalenciaDoVinculo {
  equivalenciaId: string;
  origem: { id: string; codigo: string; nome: string };
  vale: boolean;
}

interface VinculoParaLugar {
  id: string;
  oferta: { disciplinaId: string; periodoLetivoId: string; disciplina: { matrizCurricularId: string } };
}

async function equivalentesNoPlano(
  plano: Pick<PlanoDaEntrada, "periodoLetivoId" | "periodoLetivo" | "aluno">,
  vinculos: readonly VinculoParaLugar[],
): Promise<Map<string, EquivalenciaDoVinculo>> {
  const mapa = new Map<string, EquivalenciaDoVinculo>();
  const cursoId = plano.periodoLetivo.cursoId;
  const matriz = plano.aluno.cursoAtualId === cursoId ? plano.aluno.matrizCurricularId : null;
  const turmaDe = (v: VinculoParaLugar): TurmaParaLugar => ({
    disciplinaId: v.oferta.disciplinaId,
    matrizCurricularId: v.oferta.disciplina.matrizCurricularId,
    deFora: v.oferta.periodoLetivoId !== plano.periodoLetivoId,
  });
  const candidatas = vinculos.filter((v) => procuraEquivalencia(turmaDe(v), matriz));
  if (!candidatas.length) return mapa;

  const linhas = await db.equivalencia.findMany({
    where: {
      escopo: EscopoEquivalencia.INTERNA,
      AND: [
        {
          itens: {
            some: { lado: LadoEquivalencia.EQUIVALENTE, disciplinaId: { in: [...new Set(candidatas.map((v) => v.oferta.disciplinaId))] } },
          },
        },
        { itens: { some: { lado: LadoEquivalencia.ORIGEM, disciplina: { matriz: { cursoId } } } } },
      ],
    },
    select: { id: true, ativa: true, status: true, tipo: true, itens: ITENS_DA_EQUIVALENCIA },
  });
  const pares = linhas.flatMap((eq): ParDoCurso[] => {
    const par = umaParaUma(eq.itens);
    return par && par.origem.matriz.cursoId === cursoId ? [{ id: eq.id, vale: equivalenciaVale(eq), ...par }] : [];
  });
  for (const v of candidatas) {
    const melhor = equivalenciaDaTurma(turmaDe(v), pares, matriz);
    if (melhor) {
      const { id, codigo, nome } = melhor.origem;
      mapa.set(v.id, { equivalenciaId: melhor.id, origem: { id, codigo, nome }, vale: melhor.vale });
    }
  }
  return mapa;
}

async function equivalenciaDaEntrada(plano: PlanoDaEntrada, oferta: OfertaParaSemana, equivalenciaId: string | null) {
  const semana = conferirSemana(plano.periodoLetivo);
  conferirTurmaNaSemana(
    { periodoLetivoId: plano.periodoLetivoId, ano: semana.ano, semestre: semana.semestre },
    { periodoLetivoId: oferta.periodoLetivoId, ano: oferta.periodoLetivo.ano, semestre: oferta.periodoLetivo.semestre },
    equivalenciaId,
  );
  if (!equivalenciaId) return null;
  const eq = await db.equivalencia.findUnique({
    where: { id: equivalenciaId },
    select: { id: true, ativa: true, status: true, escopo: true, tipo: true, itens: ITENS_DA_EQUIVALENCIA },
  });
  return conferirEquivalencia(eq, oferta.disciplinaId, semana.cursoId);
}

interface Entrada {
  ofertaId: string;
  disciplinaId: string;
  matrizCurricularId: string;
  periodoLetivoId: string;
  origemId: string | null;
}

const entradaDa = (oferta: OfertaParaSemana, equivalencia: { origem: { id: string } } | null): Entrada => ({
  ofertaId: oferta.id,
  disciplinaId: oferta.disciplinaId,
  matrizCurricularId: oferta.disciplina.matrizCurricularId,
  periodoLetivoId: oferta.periodoLetivoId,
  origemId: equivalencia?.origem.id ?? null,
});

const CHAVE_DA_ENTRADA = "entrada";

async function conferirLugar(plano: PlanoDaEntrada, entra: Entrada, saiId: string | null): Promise<Map<string, EquivalenciaDoVinculo>> {
  const outras = plano.ofertas.filter((v) => v.id !== saiId);
  const lugares = await equivalentesNoPlano(plano, [
    ...plano.ofertas,
    ...(entra.origemId || !outras.length
      ? []
      : [
          {
            id: CHAVE_DA_ENTRADA,
            oferta: {
              disciplinaId: entra.disciplinaId,
              periodoLetivoId: entra.periodoLetivoId,
              disciplina: { matrizCurricularId: entra.matrizCurricularId },
            },
          },
        ]),
  ]);
  if (!outras.length) return lugares;
  conferirLugarNaSemana(
    plano.ofertas.map((v) => ({
      vinculoId: v.id,
      ofertaId: v.oferta.id,
      disciplinaId: v.oferta.disciplinaId,
      nome: v.oferta.disciplina.nome,
      turma: v.oferta.turma,
      origem: lugares.get(v.id)?.origem ?? null,
    })),
    {
      ofertaId: entra.ofertaId,
      disciplinaId: entra.disciplinaId,
      lugar: entra.origemId ?? lugares.get(CHAVE_DA_ENTRADA)?.origem.id ?? entra.disciplinaId,
    },
    saiId,
  );
  return lugares;
}

/**
 * Sem plano, o planejamento e o vínculo saem numa escrita aninhada, que o Prisma faz numa
 * transação. Se dois cliques na primeira turma chegam juntos e o outro pedido cria o planejamento
 * antes, o lugar é conferido de novo no plano dele.
 */
async function gravarEntrada(
  alunoId: string,
  plano: PlanoDaEntrada,
  entra: Entrada,
): Promise<{ planejamentoId: string; vinculoId: string }> {
  let planejamentoId = plano.id;
  if (planejamentoId === null) {
    try {
      const criado = await db.planejamentoAluno.create({
        data: { alunoId, periodoLetivoId: plano.periodoLetivoId, ofertas: { create: { ofertaDisciplinaId: entra.ofertaId } } },
        select: { id: true, ofertas: { select: { id: true } } },
      });
      return { planejamentoId: criado.id, vinculoId: criado.ofertas[0]!.id };
    } catch (e) {
      if (!duplicado(e)) throw e;
      const dele = await planoParaEntrada(alunoId, plano.periodoLetivoId);
      if (dele.id === null) throw e;
      await conferirLugar(dele, entra, null);
      planejamentoId = dele.id;
    }
  }
  try {
    const vinculo = await db.planejamentoAlunoOferta.create({
      data: { planejamentoAlunoId: planejamentoId, ofertaDisciplinaId: entra.ofertaId },
      select: { id: true },
    });
    return { planejamentoId, vinculoId: vinculo.id };
  } catch (e) {
    if (duplicado(e)) throw new RecursoDuplicado("Esta turma já está no planejamento.");
    throw e;
  }
}

export async function adicionarOfertaNaSemana(
  alunoId: string,
  ofertaId: string,
  semana: { periodoLetivoId?: string | null; equivalenciaId?: string | null } = {},
): Promise<{ vinculoId: string; periodoLetivoId: string }> {
  const oferta = await ofertaParaSemana(ofertaId);
  const periodoLetivoId = semana.periodoLetivoId ?? oferta.periodoLetivoId;
  const plano = await planoParaEntrada(alunoId, periodoLetivoId);
  const equivalencia = await equivalenciaDaEntrada(plano, oferta, semana.equivalenciaId ?? null);
  const entra = entradaDa(oferta, equivalencia);
  await conferirLugar(plano, entra, null);

  const { planejamentoId, vinculoId } = await gravarEntrada(alunoId, plano, entra);
  await auditar({
    usuarioId: alunoId,
    acao: "planejamento.adicionar_oferta",
    entidade: "PlanejamentoAlunoOferta",
    entidadeId: vinculoId,
    depois: { planejamentoId, ofertaId, ...(equivalencia ? { equivalenciaId: equivalencia.id } : {}) },
  });
  return { vinculoId, periodoLetivoId };
}

export async function trocarNaSemana(
  alunoId: string,
  vinculoId: string,
  ofertaId: string,
  equivalenciaId: string | null = null,
): Promise<{ vinculoId: string; ofertaAnteriorId: string; equivalenciaAnteriorId: string | null }> {
  const sai = await db.planejamentoAlunoOferta.findUnique({
    where: { id: vinculoId },
    select: { planejamentoAlunoId: true },
  });
  if (!sai) throw new RegraDeNegocio("Esta turma não está mais na sua semana.");
  const plano = await carregarPlano(sai.planejamentoAlunoId, alunoId);
  const anterior = plano.ofertas.find((v) => v.id === vinculoId);
  if (!anterior) throw new RegraDeNegocio("Esta turma não está mais na sua semana.");
  if (anterior.oferta.id === ofertaId) throw new RecursoDuplicado("Esta turma já está na sua semana.");

  const oferta = await ofertaParaSemana(ofertaId);
  const equivalencia = await equivalenciaDaEntrada(plano, oferta, equivalenciaId);
  const lugares = await conferirLugar(plano, entradaDa(oferta, equivalencia), vinculoId);
  const equivalenciaAnteriorId = lugares.get(vinculoId)?.equivalenciaId ?? null;

  const [, vinculo] = await db.$transaction([
    db.planejamentoAlunoOferta.delete({ where: { id: vinculoId } }),
    db.planejamentoAlunoOferta.create({
      data: { planejamentoAlunoId: plano.id, ofertaDisciplinaId: ofertaId },
    }),
  ]);
  await auditar({
    usuarioId: alunoId,
    acao: equivalencia ? "planejamento.trocar_por_equivalente" : "planejamento.trocar_turma",
    entidade: "PlanejamentoAlunoOferta",
    entidadeId: vinculo.id,
    antes: {
      planejamentoId: plano.id,
      ofertaId: anterior.oferta.id,
      ...(equivalenciaAnteriorId ? { equivalenciaId: equivalenciaAnteriorId } : {}),
    },
    depois: { planejamentoId: plano.id, ofertaId, ...(equivalencia ? { equivalenciaId: equivalencia.id } : {}) },
  });
  return { vinculoId: vinculo.id, ofertaAnteriorId: anterior.oferta.id, equivalenciaAnteriorId };
}

export async function removerOferta(
  vinculoId: string,
  alunoId: string,
): Promise<{ ofertaId: string; periodoLetivoId: string; equivalenciaId: string | null }> {
  const v = await db.planejamentoAlunoOferta.findUnique({
    where: { id: vinculoId },
    select: { planejamentoAlunoId: true },
  });
  if (!v) throw new RecursoNaoEncontrado("Vínculo");
  const plano = await carregarPlano(v.planejamentoAlunoId, alunoId);
  const vinculo = plano.ofertas.find((x) => x.id === vinculoId);
  if (!vinculo) throw new RecursoNaoEncontrado("Vínculo");
  const equivalenciaId = (await equivalentesNoPlano(plano, [vinculo])).get(vinculoId)?.equivalenciaId ?? null;

  await db.planejamentoAlunoOferta.delete({ where: { id: vinculoId } });
  await auditar({
    usuarioId: alunoId,
    acao: "planejamento.remover_oferta",
    entidade: "PlanejamentoAlunoOferta",
    entidadeId: vinculoId,
    antes: { planejamentoId: plano.id, ofertaId: vinculo.oferta.id, ...(equivalenciaId ? { equivalenciaId } : {}) },
  });
  return { ofertaId: vinculo.oferta.id, periodoLetivoId: plano.periodoLetivoId, equivalenciaId };
}

export async function limparPlanejamento(
  planejamentoId: string,
  alunoId: string,
): Promise<{ removidas: number }> {
  const p = await db.planejamentoAluno.findUnique({
    where: { id: planejamentoId },
    select: { id: true, alunoId: true },
  });
  if (!p) throw new RecursoNaoEncontrado("Planejamento");
  if (p.alunoId !== alunoId) throw new AcessoNegado();

  const r = await db.planejamentoAlunoOferta.deleteMany({
    where: { planejamentoAlunoId: planejamentoId },
  });
  await auditar({
    usuarioId: alunoId,
    acao: "planejamento.limpar",
    entidade: "PlanejamentoAluno",
    entidadeId: planejamentoId,
    depois: { removidas: r.count },
  });
  return { removidas: r.count };
}

export async function carregarSemanaDoAluno(
  alunoId: string,
  periodoLetivoId: string,
): Promise<{ planejamentoId: string | null; turmas: TurmaDaSemana[] }> {
  const planejamento = await db.planejamentoAluno.findUnique({
    where: { alunoId_periodoLetivoId: { alunoId, periodoLetivoId } },
    select: {
      id: true,
      periodoLetivoId: true,
      periodoLetivo: { select: { cursoId: true, ano: true, semestre: true, status: true } },
      aluno: { select: { matrizCurricularId: true, cursoAtualId: true } },
      ofertas: {
        orderBy: { criadoEm: "asc" },
        select: {
          id: true,
          oferta: {
            select: {
              id: true,
              turma: true,
              sala: true,
              professor: true,
              modalidade: true,
              vagas: true,
              vagasOcupadas: true,
              ativa: true,
              disciplinaId: true,
              periodoLetivoId: true,
              periodoLetivo: { select: { status: true, vagasAtualizadasEm: true, curso: { select: { nome: true } } } },
              disciplina: { select: { id: true, codigo: true, nome: true, cor: true, cargaHoraria: true, matrizCurricularId: true } },
              horarios: {
                select: { diaSemana: true, horaInicio: true, horaFim: true, sala: true },
                orderBy: [{ diaSemana: "asc" }, { horaInicio: "asc" }],
              },
            },
          },
        },
      },
    },
  });
  if (!planejamento) return { planejamentoId: null, turmas: [] };
  const equivalentes = await equivalentesNoPlano(planejamento, planejamento.ofertas);
  return {
    planejamentoId: planejamento.id,
    turmas: planejamento.ofertas.map(({ id, oferta }) => {
      const status = oferta.periodoLetivo.status;
      const deFora = oferta.periodoLetivoId !== planejamento.periodoLetivoId;
      const eq = equivalentes.get(id);
      const motivoIndisponivel = !oferta.ativa
        ? "Esta turma foi desativada pela coordenação."
        : status === StatusPeriodo.ARQUIVADO
          ? "A oferta foi arquivada."
          : status !== StatusPeriodo.PUBLICADO
            ? "A oferta voltou ao rascunho. Aguarde nova publicação."
            : !deFora
              ? null
              : !eq
                ? "Turma de outro curso, sem equivalência com o seu."
                : eq.vale
                  ? null
                  : `A equivalência com ${eq.origem.codigo} deixou de valer.`;
      return {
        vinculoId: id,
        ofertaId: oferta.id,
        disciplinaId: oferta.disciplina.id,
        codigo: oferta.disciplina.codigo,
        nome: oferta.disciplina.nome,
        turma: oferta.turma,
        sala: oferta.sala,
        professor: oferta.professor,
        modalidade: oferta.modalidade ? MODALIDADE_ROTULOS[oferta.modalidade] : null,
        cor: corDsDaDisciplina(oferta.disciplina),
        horarios: oferta.horarios,
        cargaHoraria: oferta.disciplina.cargaHoraria,
        ...vagasParaOAluno(oferta, oferta.periodoLetivo),
        disponivel: motivoIndisponivel === null,
        motivoIndisponivel,
        bloqueada: false,
        requisitosPendentes: [],
        ...lugarNaSemana(eq, deFora, oferta.periodoLetivo.curso.nome),
      };
    }),
  };
}
