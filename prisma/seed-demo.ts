import {
  type PrismaClient,
  DiaSemana,
  Modalidade,
  StatusHistorico,
  StatusMatriz,
  StatusPeriodo,
  TipoDisciplina,
  TipoPreRequisito,
} from "@prisma/client";

const NOME_MATRIZ = "SI 2024 (demo)";
const ANO_MATRIZ = 2024;
const NOME_MATRIZ_TESTE = "Teste Árvore (edge cases)";
const ANO_MATRIZ_TESTE = 2099;
const ANOS_MATRIZ_DEMO = [ANO_MATRIZ, ANO_MATRIZ_TESTE];
const ANOS_LETIVOS_DEMO = [2025, 2026];

interface DisciplinaDef {
  codigo: string;
  nome: string;
  periodo: number;
  ch: number;
}

const DISCIPLINAS: DisciplinaDef[] = [
  { codigo: "GBC001", nome: "Algoritmos I", periodo: 1, ch: 60 },
  { codigo: "GBC002", nome: "Cálculo I", periodo: 1, ch: 90 },
  { codigo: "GBC003", nome: "Álgebra Linear", periodo: 1, ch: 60 },
  { codigo: "GBC004", nome: "Introdução a Sistemas de Informação", periodo: 1, ch: 60 },
  { codigo: "GBC005", nome: "Algoritmos II", periodo: 2, ch: 60 },
  { codigo: "GBC006", nome: "Cálculo II", periodo: 2, ch: 90 },
  { codigo: "GBC007", nome: "Lógica para Computação", periodo: 2, ch: 60 },
  { codigo: "GBC008", nome: "Engenharia de Requisitos", periodo: 2, ch: 60 },
  { codigo: "GBC009", nome: "Estrutura de Dados", periodo: 3, ch: 60 },
  { codigo: "GBC010", nome: "Banco de Dados I", periodo: 3, ch: 60 },
  { codigo: "GBC011", nome: "Probabilidade e Estatística", periodo: 3, ch: 60 },
  { codigo: "GBC012", nome: "Programação Orientada a Objetos", periodo: 3, ch: 60 },
  { codigo: "GBC013", nome: "Análise de Algoritmos", periodo: 4, ch: 60 },
  { codigo: "GBC014", nome: "Banco de Dados II", periodo: 4, ch: 60 },
  { codigo: "GBC015", nome: "Sistemas Operacionais", periodo: 4, ch: 60 },
  { codigo: "GBC016", nome: "Engenharia de Software I", periodo: 4, ch: 60 },
  { codigo: "GBC017", nome: "Redes de Computadores", periodo: 5, ch: 60 },
  { codigo: "GBC018", nome: "Engenharia de Software II", periodo: 5, ch: 60 },
  { codigo: "GBC019", nome: "Compiladores", periodo: 5, ch: 60 },
  { codigo: "GBC020", nome: "Interação Humano-Computador", periodo: 5, ch: 60 },
  { codigo: "GBC021", nome: "Sistemas Distribuídos", periodo: 6, ch: 60 },
  { codigo: "GBC022", nome: "Inteligência Artificial", periodo: 6, ch: 60 },
  { codigo: "GBC023", nome: "Aprendizado de Máquina", periodo: 6, ch: 60 },
  { codigo: "GBC024", nome: "Segurança da Informação", periodo: 6, ch: 60 },
  { codigo: "GBC025", nome: "Trabalho de Conclusão I", periodo: 7, ch: 60 },
  { codigo: "GBC026", nome: "Empreendedorismo", periodo: 7, ch: 60 },
  { codigo: "GBC027", nome: "Optativa I", periodo: 7, ch: 60 },
  { codigo: "GBC028", nome: "Trabalho de Conclusão II", periodo: 8, ch: 60 },
  { codigo: "GBC029", nome: "Estágio Supervisionado", periodo: 8, ch: 240 },
  { codigo: "GBC030", nome: "Optativa II", periodo: 8, ch: 60 },
];

const PRE_REQS: { origem: string; destino: string }[] = [
  { origem: "GBC001", destino: "GBC005" },
  { origem: "GBC005", destino: "GBC009" },
  { origem: "GBC005", destino: "GBC012" },
  { origem: "GBC009", destino: "GBC013" },
  { origem: "GBC009", destino: "GBC015" },
  { origem: "GBC002", destino: "GBC006" },
  { origem: "GBC002", destino: "GBC011" },
  { origem: "GBC001", destino: "GBC010" },
  { origem: "GBC010", destino: "GBC014" },
  { origem: "GBC008", destino: "GBC016" },
  { origem: "GBC016", destino: "GBC018" },
  { origem: "GBC015", destino: "GBC017" },
  { origem: "GBC013", destino: "GBC019" },
  { origem: "GBC017", destino: "GBC021" },
  { origem: "GBC011", destino: "GBC022" },
  { origem: "GBC013", destino: "GBC022" },
  { origem: "GBC022", destino: "GBC023" },
  { origem: "GBC018", destino: "GBC025" },
  { origem: "GBC025", destino: "GBC028" },
  { origem: "GBC011", destino: "GBC023" },
  { origem: "GBC013", destino: "GBC023" },
  { origem: "GBC011", destino: "GBC024" },
  { origem: "GBC013", destino: "GBC024" },
  { origem: "GBC015", destino: "GBC024" },
  { origem: "GBC017", destino: "GBC024" },
  { origem: "GBC008", destino: "GBC025" },
  { origem: "GBC020", destino: "GBC025" },
  { origem: "GBC008", destino: "GBC028" },
  { origem: "GBC014", destino: "GBC028" },
  { origem: "GBC016", destino: "GBC028" },
  { origem: "GBC018", destino: "GBC028" },
  { origem: "GBC020", destino: "GBC028" },
  { origem: "GBC023", destino: "GBC028" },
  { origem: "GBC024", destino: "GBC028" },
];

const OPTATIVAS = new Set(["GBC027", "GBC029", "GBC030"]);

const INATIVAS = new Set(["GBC026", "GBC030"]);

interface OfertaDef {
  codigo: string;
  turma: string;
  professor: string;
  sala: string;
  modalidade: Modalidade;
  horarios: { dia: DiaSemana; inicio: string; fim: string }[];
}

const OFERTAS: OfertaDef[] = [
  {
    codigo: "GBC001", turma: "A",
    professor: "Profa. Ana Souza", sala: "Bloco 1B-101", modalidade: Modalidade.PRESENCIAL,
    horarios: [
      { dia: DiaSemana.SEGUNDA, inicio: "08:00", fim: "10:00" },
      { dia: DiaSemana.QUARTA, inicio: "08:00", fim: "10:00" },
    ],
  },
  {
    codigo: "GBC002", turma: "A",
    professor: "Prof. Bruno Lima", sala: "Bloco 1A-204", modalidade: Modalidade.PRESENCIAL,
    horarios: [
      { dia: DiaSemana.TERCA, inicio: "10:00", fim: "12:00" },
      { dia: DiaSemana.QUINTA, inicio: "10:00", fim: "12:00" },
    ],
  },
  {
    codigo: "GBC003", turma: "A",
    professor: "Profa. Carla Mendes", sala: "Bloco 1A-105", modalidade: Modalidade.PRESENCIAL,
    horarios: [
      { dia: DiaSemana.SEGUNDA, inicio: "14:00", fim: "16:00" },
      { dia: DiaSemana.QUARTA, inicio: "14:00", fim: "16:00" },
    ],
  },
  {
    codigo: "GBC004", turma: "A",
    professor: "Prof. Diego Rocha", sala: "Bloco 1B-205", modalidade: Modalidade.HIBRIDA,
    horarios: [
      { dia: DiaSemana.SEXTA, inicio: "08:00", fim: "12:00" },
    ],
  },
  {
    // Conflita de propósito com a turma A de GBC013 (SEG 08-10).
    codigo: "GBC005", turma: "A",
    professor: "Profa. Elisa Toledo", sala: "Bloco 1B-101", modalidade: Modalidade.PRESENCIAL,
    horarios: [
      { dia: DiaSemana.SEGUNDA, inicio: "09:00", fim: "11:00" },
      { dia: DiaSemana.QUARTA, inicio: "10:00", fim: "12:00" },
    ],
  },
  {
    codigo: "GBC006", turma: "A",
    professor: "Prof. Bruno Lima", sala: "Bloco 1A-204", modalidade: Modalidade.PRESENCIAL,
    horarios: [
      { dia: DiaSemana.TERCA, inicio: "08:00", fim: "10:00" },
      { dia: DiaSemana.QUINTA, inicio: "08:00", fim: "10:00" },
    ],
  },
  {
    codigo: "GBC007", turma: "A",
    professor: "Prof. Fernando Alves", sala: "Bloco 1A-106", modalidade: Modalidade.PRESENCIAL,
    horarios: [
      { dia: DiaSemana.QUARTA, inicio: "16:00", fim: "18:00" },
      { dia: DiaSemana.SEXTA, inicio: "16:00", fim: "18:00" },
    ],
  },
  {
    codigo: "GBC013", turma: "A",
    professor: "Profa. Helena Vargas", sala: "Bloco 1B-201", modalidade: Modalidade.PRESENCIAL,
    horarios: [
      { dia: DiaSemana.SEGUNDA, inicio: "08:00", fim: "10:00" },
      { dia: DiaSemana.QUARTA, inicio: "08:00", fim: "10:00" },
    ],
  },
  {
    // Conflita de propósito com a turma A de GBC017 (TER 15-17).
    codigo: "GBC014", turma: "A",
    professor: "Prof. Igor Santos", sala: "Bloco 1B-202", modalidade: Modalidade.PRESENCIAL,
    horarios: [
      { dia: DiaSemana.TERCA, inicio: "14:00", fim: "16:00" },
      { dia: DiaSemana.QUINTA, inicio: "14:00", fim: "16:00" },
    ],
  },
  {
    codigo: "GBC015", turma: "A",
    professor: "Profa. Joana Pinto", sala: "Bloco 1B-203", modalidade: Modalidade.PRESENCIAL,
    horarios: [
      { dia: DiaSemana.TERCA, inicio: "10:00", fim: "12:00" },
      { dia: DiaSemana.QUINTA, inicio: "10:00", fim: "12:00" },
    ],
  },
  {
    codigo: "GBC017", turma: "A",
    professor: "Prof. Kléber Otero", sala: "Bloco 1B-301", modalidade: Modalidade.PRESENCIAL,
    horarios: [
      { dia: DiaSemana.TERCA, inicio: "15:00", fim: "17:00" },
      { dia: DiaSemana.QUINTA, inicio: "15:00", fim: "17:00" },
    ],
  },
  {
    codigo: "GBC018", turma: "A",
    professor: "Profa. Lara Pacheco", sala: "Bloco 1B-302", modalidade: Modalidade.REMOTA,
    horarios: [
      { dia: DiaSemana.SEGUNDA, inicio: "19:00", fim: "21:00" },
      { dia: DiaSemana.QUARTA, inicio: "19:00", fim: "21:00" },
    ],
  },
];

interface HistoricoDef {
  codigo: string;
  status: StatusHistorico;
  nota?: number;
  frequencia?: number;
  periodoCursado?: string;
}

const HISTORICO: HistoricoDef[] = [
  { codigo: "GBC001", status: StatusHistorico.APROVADA, nota: 85, frequencia: 95, periodoCursado: "2024/1" },
  { codigo: "GBC002", status: StatusHistorico.APROVADA, nota: 72, frequencia: 92, periodoCursado: "2024/1" },
  { codigo: "GBC003", status: StatusHistorico.APROVADA, nota: 90, frequencia: 100, periodoCursado: "2024/1" },
  { codigo: "GBC004", status: StatusHistorico.APROVADA, nota: 80, frequencia: 90, periodoCursado: "2024/1" },
  { codigo: "GBC005", status: StatusHistorico.REPROVADA, nota: 45, frequencia: 80, periodoCursado: "2024/2" },
  { codigo: "GBC006", status: StatusHistorico.APROVADA, nota: 78, frequencia: 88, periodoCursado: "2024/2" },
  { codigo: "GBC007", status: StatusHistorico.APROVADA, nota: 82, frequencia: 95, periodoCursado: "2024/2" },
  { codigo: "GBC008", status: StatusHistorico.APROVADA, nota: 95, frequencia: 100, periodoCursado: "2024/2" },
  { codigo: "GBC010", status: StatusHistorico.APROVADA, nota: 87, frequencia: 95, periodoCursado: "2025/1" },
  { codigo: "GBC011", status: StatusHistorico.APROVADA, nota: 75, frequencia: 90, periodoCursado: "2025/1" },
  { codigo: "GBC012", status: StatusHistorico.APROVADA, nota: 80, frequencia: 92, periodoCursado: "2025/1" },
  { codigo: "GBC009", status: StatusHistorico.CURSANDO, periodoCursado: "2026/1" },
  { codigo: "GBC013", status: StatusHistorico.CURSANDO, periodoCursado: "2026/1" },
];

export interface SeedDemoArgs {
  prisma: PrismaClient;
  cursoId: string;
  alunoId: string;
  modo: "full" | "reset";
}

export async function seedDemo({ prisma, cursoId, alunoId, modo }: SeedDemoArgs): Promise<void> {
  console.log(`[seed-demo] modo=${modo}`);

  if (modo === "reset") {
    const apagadosHistorico = await prisma.historicoAlunoDisciplina.deleteMany({
      where: {
        disciplina: {
          matriz: { cursoId, anoInicio: { in: ANOS_MATRIZ_DEMO } },
        },
      },
    });
    const periodosDemo = { cursoId, ano: { in: ANOS_LETIVOS_DEMO } };
    await prisma.planejamentoAlunoOferta.deleteMany({
      where: { planejamento: { alunoId }, oferta: { periodoLetivo: periodosDemo } },
    });
    const apagadosPlanejamentos = await prisma.planejamentoAluno.deleteMany({
      where: { alunoId, periodoLetivo: periodosDemo },
    });
    const apagadasFilas = await prisma.filaEspera.deleteMany({
      where: { alunoId, oferta: { periodoLetivo: periodosDemo } },
    });
    const apagadosPeriodos = await prisma.periodoLetivo.deleteMany({
      where: periodosDemo,
    });
    const apagadasMatriz = await prisma.matrizCurricular.deleteMany({
      where: { cursoId, anoInicio: { in: ANOS_MATRIZ_DEMO } },
    });
    console.log(
      `[seed-demo] reset: ${apagadasMatriz.count} matrize(s) + ${apagadosPeriodos.count} período(s) letivo(s) + ${apagadosHistorico.count} histórico(s) apagado(s).`,
    );
    console.log(
      `[seed-demo] reset: ${apagadosPlanejamentos.count} planejamento(s) e ${apagadasFilas.count} entrada(s) na fila de espera do aluno da demo apagado(s).`,
    );
  }

  const matriz = await prisma.matrizCurricular.upsert({
    where: { cursoId_anoInicio: { cursoId, anoInicio: ANO_MATRIZ } },
    create: {
      cursoId,
      nome: NOME_MATRIZ,
      anoInicio: ANO_MATRIZ,
      status: StatusMatriz.PUBLICADA,
      publicadoEm: new Date(),
      ativa: true,
    },
    update: {
      nome: NOME_MATRIZ,
      status: StatusMatriz.PUBLICADA,
      ativa: true,
    },
  });
  console.log(`[seed-demo] matriz: ${matriz.nome} (${matriz.id})`);

  const disciplinasMap = new Map<string, string>();
  const ordemPorPeriodo = new Map<number, number>();
  const { sugerirCorPorIndice } = await import("../src/lib/cor-disciplina");
  let indiceCor = 0;
  for (const d of DISCIPLINAS) {
    const ordem = ordemPorPeriodo.get(d.periodo) ?? 0;
    const corSugerida = sugerirCorPorIndice(indiceCor++);
    const tipo = OPTATIVAS.has(d.codigo)
      ? TipoDisciplina.OPTATIVA
      : TipoDisciplina.OBRIGATORIA;
    const ativa = !INATIVAS.has(d.codigo);
    const disc = await prisma.disciplina.upsert({
      where: {
        matrizCurricularId_codigo: { matrizCurricularId: matriz.id, codigo: d.codigo },
      },
      create: {
        matrizCurricularId: matriz.id,
        codigo: d.codigo,
        nome: d.nome,
        periodoRecomendado: d.periodo,
        periodoVisual: d.periodo,
        ordemVisual: ordem,
        cargaHoraria: d.ch,
        tipo,
        cor: corSugerida,
        ativa,
      },
      update: {
        nome: d.nome,
        periodoRecomendado: d.periodo,
        periodoVisual: d.periodo,
        ordemVisual: ordem,
        cargaHoraria: d.ch,
        tipo,
        cor: corSugerida,
        ativa,
      },
    });
    disciplinasMap.set(d.codigo, disc.id);
    ordemPorPeriodo.set(d.periodo, ordem + 1);
  }
  console.log(`[seed-demo] disciplinas: ${DISCIPLINAS.length}`);

  for (const pr of PRE_REQS) {
    const origemId = disciplinasMap.get(pr.origem);
    const destinoId = disciplinasMap.get(pr.destino);
    if (!origemId || !destinoId) {
      console.warn(`[seed-demo] pré-req ignorado: ${pr.origem}→${pr.destino}`);
      continue;
    }
    await prisma.preRequisitoDisciplina.upsert({
      where: {
        matrizCurricularId_disciplinaOrigemId_disciplinaDestinoId: {
          matrizCurricularId: matriz.id,
          disciplinaOrigemId: origemId,
          disciplinaDestinoId: destinoId,
        },
      },
      create: {
        matrizCurricularId: matriz.id,
        disciplinaOrigemId: origemId,
        disciplinaDestinoId: destinoId,
        tipo: TipoPreRequisito.OBRIGATORIO,
      },
      update: { tipo: TipoPreRequisito.OBRIGATORIO },
    });
  }
  console.log(`[seed-demo] pré-requisitos: ${PRE_REQS.length}`);

  const periodo2025 = await prisma.periodoLetivo.upsert({
    where: { cursoId_ano_semestre: { cursoId, ano: 2025, semestre: 2 } },
    create: {
      cursoId,
      nome: "2025/2 (demo)",
      ano: 2025,
      semestre: 2,
      status: StatusPeriodo.ARQUIVADO,
      publicadoEm: new Date(2025, 6, 1),
    },
    update: { status: StatusPeriodo.ARQUIVADO, nome: "2025/2 (demo)" },
  });
  const periodo2026 = await prisma.periodoLetivo.upsert({
    where: { cursoId_ano_semestre: { cursoId, ano: 2026, semestre: 1 } },
    create: {
      cursoId,
      nome: "2026/1 (demo)",
      ano: 2026,
      semestre: 1,
      status: StatusPeriodo.PUBLICADO,
      publicadoEm: new Date(),
    },
    update: { status: StatusPeriodo.PUBLICADO, nome: "2026/1 (demo)" },
  });
  console.log(`[seed-demo] períodos letivos: ${periodo2025.nome}, ${periodo2026.nome}`);

  for (const o of OFERTAS) {
    const discId = disciplinasMap.get(o.codigo);
    if (!discId) {
      console.warn(`[seed-demo] oferta ignorada (disciplina não encontrada): ${o.codigo}`);
      continue;
    }
    const oferta = await prisma.ofertaDisciplina.upsert({
      where: {
        periodoLetivoId_disciplinaId_turma: {
          periodoLetivoId: periodo2026.id,
          disciplinaId: discId,
          turma: o.turma,
        },
      },
      create: {
        periodoLetivoId: periodo2026.id,
        disciplinaId: discId,
        turma: o.turma,
        professor: o.professor,
        sala: o.sala,
        modalidade: o.modalidade,
        ativa: true,
      },
      update: {
        professor: o.professor,
        sala: o.sala,
        modalidade: o.modalidade,
        ativa: true,
      },
    });

    await prisma.horarioAula.deleteMany({ where: { ofertaDisciplinaId: oferta.id } });
    for (const h of o.horarios) {
      await prisma.horarioAula.create({
        data: {
          ofertaDisciplinaId: oferta.id,
          diaSemana: h.dia,
          horaInicio: h.inicio,
          horaFim: h.fim,
        },
      });
    }
  }
  console.log(`[seed-demo] ofertas + horários: ${OFERTAS.length}`);

  for (const h of HISTORICO) {
    const discId = disciplinasMap.get(h.codigo);
    if (!discId) continue;
    await prisma.historicoAlunoDisciplina.upsert({
      where: { alunoId_disciplinaId: { alunoId, disciplinaId: discId } },
      create: {
        alunoId,
        disciplinaId: discId,
        status: h.status,
        nota: h.nota ?? null,
        frequencia: h.frequencia ?? null,
        periodoCursado: h.periodoCursado ?? null,
      },
      update: {
        status: h.status,
        nota: h.nota ?? null,
        frequencia: h.frequencia ?? null,
        periodoCursado: h.periodoCursado ?? null,
      },
    });
  }
  console.log(`[seed-demo] histórico: ${HISTORICO.length} registro(s) para o aluno demo.`);

  await criarMatrizTeste(prisma, cursoId);

  console.log("[seed-demo] OK: dados demo prontos para apresentação.");
}

interface DiscTeste {
  codigo: string;
  nome: string;
  periodo: number;
  ch: number;
  optativa?: boolean;
}

const DISC_TESTE: DiscTeste[] = [
  { codigo: "TST101", nome: "Lógica Básica", periodo: 1, ch: 60 },
  { codigo: "TST102", nome: "Matemática I", periodo: 1, ch: 60 },
  { codigo: "TST103", nome: "Comunicação (órfã)", periodo: 1, ch: 30 },
  { codigo: "TST104", nome: "Intro à Computação (gargalo)", periodo: 1, ch: 60 },
  { codigo: "TST201", nome: "Matemática II", periodo: 2, ch: 60 },
  { codigo: "TST202", nome: "Estruturas de Dados", periodo: 2, ch: 60 },
  { codigo: "TST203", nome: "Programação I", periodo: 2, ch: 60 },
  { codigo: "TST204", nome: "Lógica Avançada", periodo: 2, ch: 60 },
  { codigo: "TST301", nome: "Análise Real", periodo: 3, ch: 60 },
  { codigo: "TST302", nome: "Algoritmos", periodo: 3, ch: 60 },
  { codigo: "TST303", nome: "Banco de Dados", periodo: 3, ch: 60 },
  { codigo: "TST401", nome: "Otimização (confluência)", periodo: 4, ch: 90 },
  { codigo: "TST402", nome: "Sistemas", periodo: 4, ch: 60 },
  { codigo: "TST501", nome: "Machine Learning", periodo: 5, ch: 60 },
  { codigo: "TST502", nome: "Sistemas Distribuídos", periodo: 5, ch: 60 },
  { codigo: "TST601", nome: "IA Avançada", periodo: 6, ch: 60 },
  { codigo: "TST701", nome: "Tópicos em Visualização", periodo: 5, ch: 60, optativa: true },
];

const PRE_REQS_TESTE: Array<{ origem: string; destino: string }> = [
  { origem: "TST104", destino: "TST202" },
  { origem: "TST104", destino: "TST203" },
  { origem: "TST104", destino: "TST204" },
  { origem: "TST104", destino: "TST303" },
  { origem: "TST102", destino: "TST201" },
  { origem: "TST201", destino: "TST301" },
  { origem: "TST101", destino: "TST204" },
  { origem: "TST202", destino: "TST302" },
  { origem: "TST203", destino: "TST302" },
  { origem: "TST301", destino: "TST401" },
  { origem: "TST302", destino: "TST401" },
  { origem: "TST204", destino: "TST401" },
  { origem: "TST303", destino: "TST402" },
  { origem: "TST302", destino: "TST501" },
  { origem: "TST401", destino: "TST501" },
  { origem: "TST402", destino: "TST502" },
  { origem: "TST501", destino: "TST601" },
];

async function criarMatrizTeste(prisma: PrismaClient, cursoId: string): Promise<void> {
  const matriz = await prisma.matrizCurricular.upsert({
    where: { cursoId_anoInicio: { cursoId, anoInicio: ANO_MATRIZ_TESTE } },
    create: {
      cursoId,
      nome: NOME_MATRIZ_TESTE,
      anoInicio: ANO_MATRIZ_TESTE,
      status: StatusMatriz.RASCUNHO,
      ativa: true,
    },
    update: {
      nome: NOME_MATRIZ_TESTE,
      status: StatusMatriz.RASCUNHO,
      ativa: true,
    },
  });
  console.log(`[seed-demo] matriz teste: ${matriz.nome} (${matriz.id})`);

  const { sugerirCorPorIndice } = await import("../src/lib/cor-disciplina");
  const ordemPorPeriodo = new Map<number, number>();
  const idsPorCodigo = new Map<string, string>();
  let indiceCor = 0;

  for (const d of DISC_TESTE) {
    const ordem = ordemPorPeriodo.get(d.periodo) ?? 0;
    const cor = sugerirCorPorIndice(indiceCor++);
    const disc = await prisma.disciplina.upsert({
      where: {
        matrizCurricularId_codigo: {
          matrizCurricularId: matriz.id,
          codigo: d.codigo,
        },
      },
      create: {
        matrizCurricularId: matriz.id,
        codigo: d.codigo,
        nome: d.nome,
        periodoRecomendado: d.periodo,
        periodoVisual: d.periodo,
        ordemVisual: ordem,
        cargaHoraria: d.ch,
        tipo: d.optativa ? TipoDisciplina.OPTATIVA : TipoDisciplina.OBRIGATORIA,
        cor,
        ativa: true,
      },
      update: {
        nome: d.nome,
        periodoRecomendado: d.periodo,
        periodoVisual: d.periodo,
        ordemVisual: ordem,
        cargaHoraria: d.ch,
        tipo: d.optativa ? TipoDisciplina.OPTATIVA : TipoDisciplina.OBRIGATORIA,
        cor,
        ativa: true,
      },
    });
    idsPorCodigo.set(d.codigo, disc.id);
    ordemPorPeriodo.set(d.periodo, ordem + 1);
  }
  console.log(`[seed-demo] matriz teste, disciplinas: ${DISC_TESTE.length}`);

  for (const pr of PRE_REQS_TESTE) {
    const origemId = idsPorCodigo.get(pr.origem);
    const destinoId = idsPorCodigo.get(pr.destino);
    if (!origemId || !destinoId) continue;
    await prisma.preRequisitoDisciplina.upsert({
      where: {
        matrizCurricularId_disciplinaOrigemId_disciplinaDestinoId: {
          matrizCurricularId: matriz.id,
          disciplinaOrigemId: origemId,
          disciplinaDestinoId: destinoId,
        },
      },
      create: {
        matrizCurricularId: matriz.id,
        disciplinaOrigemId: origemId,
        disciplinaDestinoId: destinoId,
        tipo: TipoPreRequisito.OBRIGATORIO,
      },
      update: { tipo: TipoPreRequisito.OBRIGATORIO },
    });
  }
  console.log(`[seed-demo] matriz teste, pré-requisitos: ${PRE_REQS_TESTE.length}`);
}
