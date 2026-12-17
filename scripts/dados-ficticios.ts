/**
 * Cria a Universidade Fictícia de Testes (FICT) no banco local, com cursos, turmas, equivalências,
 * filas e contas de teste, além dos PDFs sintéticos dos históricos. Nada disso toca a UFU.
 *
 *   pnpm db:ficticios            prévia, sem gravar
 *   pnpm db:ficticios:aplicar    grava; rodar de novo volta o cenário ao começo
 *   pnpm db:ficticios:remover    apaga a FICT, as contas e os PDFs
 *
 * Os ids são fixos, então as sessões abertas continuam valendo depois de reaplicar. O script recusa
 * NODE_ENV=production, banco fora de localhost (sem --permitir-remoto) e sigla ou email de teste
 * que já existam sem terem sido criados por ele.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  DiaSemana,
  EscopoEquivalencia,
  LadoEquivalencia,
  Modalidade,
  Prisma,
  PrismaClient,
  Role,
  StatusEquivalencia,
  StatusHistorico,
  StatusMatriz,
  StatusPeriodo,
  StatusValidacaoDado,
  TipoDisciplina,
  TipoEquivalencia,
  TipoPreRequisito,
} from "@prisma/client";
import bcrypt from "bcryptjs";

const PREFIXO = "[dados-ficticios]";
const DATASET = "dados-ficticios";
const SENHA = "Teste@2026";
const SIGLA = "FICT";
const FONTE = "Dados fictícios (scripts/dados-ficticios.ts)";
const ATUAL = { ano: 2026, semestre: 1 };
const PASTA_HISTORICOS = path.join("scripts", "dados-ficticios", "saida", "historicos-ficticios");
const GERADOR_HISTORICOS = path.join("scripts", "dados-ficticios", "historicos-sinteticos.mts");

class ErroDados extends Error {}

function idFixo(chave: string): string {
  const h = createHash("sha1").update(`${DATASET}:${chave}`).digest();
  h[6] = (h[6]! & 0x0f) | 0x50;
  h[8] = (h[8]! & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

function sorteio(chave: string): number {
  return createHash("sha1").update(chave).digest()[0]! / 255;
}

interface DisciplinaDef {
  codigo: string;
  nome: string;
  periodo: number;
  ch: number;
  optativa?: boolean;
  requisitos?: string[];
  ementa: string;
}

interface TurmaDef {
  chave: string;
  horarios: string;
  cheia?: boolean;
  modalidade?: Modalidade;
  professor?: string;
  observacoes?: string;
  escopo?: string;
}

interface PeriodoDef {
  ano: number;
  semestre: number;
  status: StatusPeriodo;
  publicadoEm: string;
  pendenteConferencia?: string;
  turmas: TurmaDef[];
}

interface CursoDef {
  chave: string;
  nome: string;
  codigo: string;
  grau: string;
  turno: string;
  campus: string;
  vagas: number;
  professores: string[];
  salas: string[];
  matriz: { nome: string; anoInicio: number; qtdePeriodos: number; publicadaEm: string; disciplinas: DisciplinaDef[] } | null;
  periodos: PeriodoDef[];
}

const SI: CursoDef = {
  chave: "si",
  nome: "Sistemas de Informação",
  codigo: "FSI",
  grau: "Bacharelado",
  turno: "Noturno",
  campus: "Campus Centro",
  vagas: 45,
  professores: [
    "Helena Duarte", "Marcos Vieira", "Patrícia Almeida", "Rafael Nogueira", "Sílvia Campos", "Tiago Barros",
    "Juliana Freitas", "Eduardo Pires", "Camila Rezende", "Leonardo Teixeira", "Renata Farias", "Vítor Cardoso",
    "Beatriz Lacerda", "Gustavo Moraes",
  ],
  salas: [
    "Bloco A-101", "Bloco A-102", "Bloco A-103", "Bloco A-104", "Bloco A-201", "Bloco A-202", "Bloco A-203",
    "Laboratório 1", "Laboratório 2", "Laboratório 3",
  ],
  matriz: {
    nome: "SI 2022",
    anoInicio: 2022,
    qtdePeriodos: 8,
    publicadaEm: "2022-01-10",
    disciplinas: [
      { codigo: "FSI101", nome: "Programação I", periodo: 1, ch: 60, ementa: "Algoritmos, tipos de dados, estruturas de controle, funções e vetores em uma linguagem de alto nível." },
      { codigo: "FSI102", nome: "Introdução a Sistemas de Informação", periodo: 1, ch: 60, ementa: "Sistemas, dados e informação; o papel dos sistemas de informação nas organizações." },
      { codigo: "FSI103", nome: "Matemática Discreta", periodo: 1, ch: 60, ementa: "Conjuntos, relações, funções, indução matemática, combinatória e noções de grafos." },
      { codigo: "FSI104", nome: "Lógica para Computação", periodo: 1, ch: 60, ementa: "Lógica proposicional e de predicados, tabelas-verdade, equivalências e dedução natural." },
      { codigo: "FSI105", nome: "Leitura e Produção de Textos", periodo: 1, ch: 60, ementa: "Leitura crítica e escrita de textos acadêmicos e técnicos." },
      { codigo: "FSI201", nome: "Programação II", periodo: 2, ch: 60, requisitos: ["FSI101"], ementa: "Orientação a objetos: classes, herança, polimorfismo, interfaces e tratamento de exceções." },
      { codigo: "FSI202", nome: "Estruturas de Dados", periodo: 2, ch: 60, requisitos: ["FSI101"], ementa: "Listas, pilhas, filas, árvores, tabelas de dispersão e análise básica de algoritmos." },
      { codigo: "FSI203", nome: "Probabilidade e Estatística", periodo: 2, ch: 60, ementa: "Estatística descritiva, probabilidade, variáveis aleatórias, distribuições e inferência básica." },
      { codigo: "FSI204", nome: "Organização de Computadores", periodo: 2, ch: 60, ementa: "Representação de dados, arquitetura de von Neumann, memória, entrada e saída." },
      { codigo: "FSI205", nome: "Gestão de Processos de Negócio", periodo: 2, ch: 60, ementa: "Modelagem, análise e melhoria de processos de negócio com BPMN." },
      { codigo: "FSI301", nome: "Banco de Dados I", periodo: 3, ch: 60, ementa: "Modelo entidade-relacionamento, modelo relacional, álgebra relacional e SQL." },
      { codigo: "FSI302", nome: "Engenharia de Software I", periodo: 3, ch: 60, requisitos: ["FSI201"], ementa: "Processos de software, requisitos, modelagem com UML e métodos ágeis." },
      { codigo: "FSI303", nome: "Sistemas Operacionais", periodo: 3, ch: 60, ementa: "Processos, threads, escalonamento, gerência de memória e sistemas de arquivos." },
      { codigo: "FSI304", nome: "Análise de Dados", periodo: 3, ch: 60, requisitos: ["FSI203"], ementa: "Preparação, exploração e visualização de dados com ferramentas de análise." },
      { codigo: "FSI305", nome: "Programação para Web", periodo: 3, ch: 60, requisitos: ["FSI201"], ementa: "HTML, CSS, JavaScript, protocolo HTTP e desenvolvimento de aplicações web." },
      { codigo: "FSI401", nome: "Banco de Dados II", periodo: 4, ch: 60, requisitos: ["FSI301"], ementa: "Projeto físico, índices, processamento de consultas, transações e controle de concorrência." },
      { codigo: "FSI402", nome: "Redes de Computadores", periodo: 4, ch: 60, ementa: "Modelo em camadas, protocolos TCP/IP, roteamento e serviços de rede." },
      { codigo: "FSI403", nome: "Interação Humano-Computador", periodo: 4, ch: 60, ementa: "Usabilidade, acessibilidade, design centrado no usuário e avaliação de interfaces." },
      { codigo: "FSI404", nome: "Engenharia de Software II", periodo: 4, ch: 60, requisitos: ["FSI302"], ementa: "Arquitetura de software, padrões de projeto, testes e manutenção." },
      { codigo: "FSI405", nome: "Gestão de Projetos", periodo: 4, ch: 60, ementa: "Planejamento, cronograma, custos, riscos e acompanhamento de projetos de software." },
      { codigo: "FSI501", nome: "Segurança da Informação", periodo: 5, ch: 60, requisitos: ["FSI402"], ementa: "Criptografia, autenticação, controle de acesso e gestão de riscos de segurança." },
      { codigo: "FSI502", nome: "Inteligência Artificial", periodo: 5, ch: 60, ementa: "Busca, representação de conhecimento, aprendizado de máquina e aplicações." },
      { codigo: "FSI503", nome: "Qualidade de Software", periodo: 5, ch: 60, requisitos: ["FSI302"], ementa: "Modelos de qualidade, métricas, revisões, testes e melhoria de processo." },
      { codigo: "FSI504", nome: "Computação em Nuvem", periodo: 5, ch: 60, requisitos: ["FSI402"], ementa: "Virtualização, contêineres, modelos de serviço e implantação de aplicações na nuvem." },
      { codigo: "FSI505", nome: "Sistemas de Apoio à Decisão", periodo: 5, ch: 60, requisitos: ["FSI205"], ementa: "Data warehouse, OLAP, painéis e modelos de apoio à decisão." },
      { codigo: "FSI601", nome: "Empreendedorismo", periodo: 6, ch: 60, ementa: "Oportunidades, modelo de negócios e plano de negócios em tecnologia." },
      { codigo: "FSI602", nome: "Governança de TI", periodo: 6, ch: 60, ementa: "Alinhamento estratégico, COBIT, ITIL e gestão de serviços de TI." },
      { codigo: "FSI603", nome: "Desenvolvimento para Dispositivos Móveis", periodo: 6, ch: 60, requisitos: ["FSI305"], ementa: "Plataformas móveis, interfaces, persistência local e publicação de aplicativos." },
      { codigo: "FSI604", nome: "Ética, Computação e Sociedade", periodo: 6, ch: 60, ementa: "Ética profissional, legislação, privacidade, LGPD e impactos sociais da computação." },
      { codigo: "FSI605", nome: "Laboratório de Sistemas de Informação", periodo: 6, ch: 60, requisitos: ["FSI404"], ementa: "Desenvolvimento de um sistema em equipe, do levantamento de requisitos à implantação." },
      { codigo: "FSI611", nome: "Computação Gráfica", periodo: 6, ch: 60, optativa: true, ementa: "Transformações geométricas, pipeline gráfico, iluminação e texturas." },
      { codigo: "FSI612", nome: "Língua Brasileira de Sinais", periodo: 6, ch: 60, optativa: true, ementa: "Noções de Libras, cultura surda e comunicação básica." },
      { codigo: "FSI701", nome: "Trabalho de Conclusão de Curso I", periodo: 7, ch: 60, ementa: "Tema, revisão bibliográfica e proposta do trabalho de conclusão." },
      { codigo: "FSI702", nome: "Estágio Supervisionado", periodo: 7, ch: 180, ementa: "Atividades práticas em uma organização, com acompanhamento de um orientador." },
      { codigo: "FSI703", nome: "Tópicos em Sistemas de Informação", periodo: 7, ch: 60, ementa: "Temas atuais da área, definidos a cada oferta." },
      { codigo: "FSI711", nome: "Tópicos em Blockchain", periodo: 7, ch: 60, optativa: true, ementa: "Registros distribuídos, consenso, contratos inteligentes e aplicações." },
      { codigo: "FSI801", nome: "Trabalho de Conclusão de Curso II", periodo: 8, ch: 60, requisitos: ["FSI701"], ementa: "Desenvolvimento, escrita e defesa do trabalho de conclusão." },
      { codigo: "FSI802", nome: "Auditoria de Sistemas", periodo: 8, ch: 60, ementa: "Controles internos, auditoria de sistemas de informação e conformidade." },
    ],
  },
  periodos: [
    {
      ano: 2026,
      semestre: 1,
      status: StatusPeriodo.PUBLICADO,
      publicadoEm: "2026-02-20",
      turmas: [
        { chave: "FSI101-A", horarios: "Seg 19:00-20:40; Qua 20:50-22:30" },
        { chave: "FSI102-A", horarios: "Seg Qua 19:00-20:40" },
        { chave: "FSI103-A", horarios: "Ter 20:50-22:30; Qui 20:00-21:40" },
        { chave: "FSI104-A", horarios: "Ter Qui 08:00-09:40" },
        { chave: "FSI105-A", horarios: "Sáb 08:00-11:40" },
        { chave: "FSI201-A", horarios: "Seg Qua 19:00-20:40" },
        { chave: "FSI201-B", horarios: "Ter Qui 14:00-15:40" },
        { chave: "FSI202-A", horarios: "Ter 19:00-20:40; Qui 20:50-22:30" },
        { chave: "FSI202-B", horarios: "Seg Qua Sex 08:00-09:40" },
        { chave: "FSI203-A", horarios: "Ter 19:00-20:40; Sex 19:00-20:40" },
        { chave: "FSI204-A", horarios: "Ter Qui 19:00-20:40" },
        { chave: "FSI205-A", horarios: "Sex 19:00-20:40; Sáb 10:00-11:40" },
        { chave: "FSI301-A", horarios: "Ter Qui 19:00-20:40" },
        { chave: "FSI301-B", horarios: "Seg 19:00-20:40; Sex 20:50-22:30" },
        { chave: "FSI301-C", horarios: "Qua Sex 19:00-20:40" },
        { chave: "FSI302-A", horarios: "Seg Sex 20:50-22:30" },
        { chave: "FSI303-A", horarios: "Ter Qui 20:50-22:30" },
        { chave: "FSI304-A", horarios: "Seg Qua 14:00-15:40" },
        { chave: "FSI305-A", horarios: "Seg Qua 20:50-22:30", observacoes: "Aulas práticas no Laboratório 2." },
        { chave: "FSI401-A", horarios: "Seg Qua 19:00-20:40" },
        { chave: "FSI402-A", horarios: "Ter Qui 20:50-22:30" },
        { chave: "FSI403-A", horarios: "Seg Qua 20:50-22:30" },
        { chave: "FSI404-A", horarios: "Ter Qui 19:00-20:40" },
        { chave: "FSI405-A", horarios: "Seg 14:00-15:40; Qua 16:00-17:40" },
        { chave: "FSI501-A", horarios: "Ter Qui 19:00-20:40" },
        { chave: "FSI502-A", horarios: "Seg Qua 20:50-22:30" },
        { chave: "FSI502-B", horarios: "Seg Qua 19:00-20:40", cheia: true },
        { chave: "FSI503-A", horarios: "Qua Sex 19:00-20:40" },
        { chave: "FSI504-A", horarios: "Ter 20:50-22:30; Qua 20:00-21:40" },
        { chave: "FSI504-B", horarios: "Seg 19:00-20:40; Qui 20:50-22:30" },
        { chave: "FSI505-A", horarios: "Seg 20:50-22:30; Sex 19:00-20:40" },
        { chave: "FSI505-B", horarios: "Ter Qui 14:00-15:40" },
        { chave: "FSI601-A", horarios: "Ter Qui 20:50-22:30" },
        { chave: "FSI602-A", horarios: "Seg Qua 19:00-20:40" },
        { chave: "FSI603-A", horarios: "Seg Qua 20:50-22:30" },
        { chave: "FSI604-A", horarios: "Ter Qui 19:00-20:40" },
        { chave: "FSI605-A", horarios: "Sex 19:00-22:30" },
        { chave: "FSI611-A", horarios: "Ter 16:00-17:40" },
        { chave: "FSI612-A", horarios: "Sáb 08:00-11:40", modalidade: Modalidade.REMOTA },
      ],
    },
    {
      ano: 2025,
      semestre: 2,
      status: StatusPeriodo.ARQUIVADO,
      publicadoEm: "2025-08-01",
      turmas: [
        { chave: "FSI201-A", horarios: "Seg Qua 19:00-20:40" },
        { chave: "FSI202-A", horarios: "Ter 19:00-20:40; Qui 20:50-22:30" },
        { chave: "FSI301-A", horarios: "Ter Qui 19:00-20:40" },
        { chave: "FSI402-A", horarios: "Ter Qui 20:50-22:30" },
        { chave: "FSI403-A", horarios: "Seg Qua 20:50-22:30" },
        { chave: "FSI404-A", horarios: "Seg Qua 19:00-20:40" },
        { chave: "FSI405-A", horarios: "Seg 14:00-15:40; Qua 16:00-17:40" },
      ],
    },
  ],
};

const CC: CursoDef = {
  chave: "cc",
  nome: "Ciência da Computação",
  codigo: "FCC",
  grau: "Bacharelado",
  turno: "Integral",
  campus: "Campus Centro",
  vagas: 40,
  professores: ["André Siqueira", "Fernanda Coutinho", "Rodrigo Valente", "Mariana Bittencourt", "Paulo Sales", "Isabela Torres"],
  salas: ["Bloco B-101", "Bloco B-102", "Bloco B-103", "Bloco B-104", "Laboratório B1"],
  matriz: {
    nome: "CC 2020",
    anoInicio: 2020,
    qtdePeriodos: 8,
    publicadaEm: "2020-01-10",
    disciplinas: [
      { codigo: "FCC101", nome: "Algoritmos e Programação I", periodo: 1, ch: 60, ementa: "Algoritmos, variáveis, estruturas de controle, funções e vetores." },
      { codigo: "FCC103", nome: "Cálculo Diferencial e Integral I", periodo: 1, ch: 90, ementa: "Limites, derivadas, integrais e aplicações." },
      { codigo: "FCC102", nome: "Algoritmos e Estruturas de Dados", periodo: 2, ch: 90, requisitos: ["FCC101"], ementa: "Listas, pilhas, filas, árvores, grafos e tabelas de dispersão, com análise de complexidade." },
      { codigo: "FCC201", nome: "Programação Orientada a Objetos", periodo: 2, ch: 60, requisitos: ["FCC101"], ementa: "Classes, objetos, herança, polimorfismo e padrões de projeto básicos." },
      { codigo: "FCC301", nome: "Sistemas de Banco de Dados", periodo: 3, ch: 90, ementa: "Modelagem conceitual, modelo relacional, SQL, normalização e transações." },
      { codigo: "FCC305", nome: "Modelagem de Dados", periodo: 3, ch: 60, ementa: "Modelos conceitual e lógico, normalização e projeto de esquemas." },
      { codigo: "FCC302", nome: "Projeto e Administração de Banco de Dados", periodo: 4, ch: 120, requisitos: ["FCC301"], ementa: "Projeto lógico e físico, otimização de consultas, administração e segurança de bancos de dados." },
      { codigo: "FCC410", nome: "Gerência de Projetos de Software", periodo: 4, ch: 60, ementa: "Escopo, estimativas, cronograma, riscos e métodos ágeis de gestão." },
      { codigo: "FCC505", nome: "Sistemas de Apoio à Decisão", periodo: 5, ch: 60, ementa: "Modelagem multidimensional, OLAP e técnicas de apoio à decisão." },
      { codigo: "FCC520", nome: "Segurança Computacional", periodo: 5, ch: 60, ementa: "Criptografia, protocolos seguros, vulnerabilidades e defesa de sistemas." },
      { codigo: "FCC530", nome: "Garantia da Qualidade de Software", periodo: 5, ch: 60, ementa: "Qualidade de produto e de processo, métricas, inspeções e testes." },
    ],
  },
  periodos: [
    {
      ano: 2026,
      semestre: 1,
      status: StatusPeriodo.PUBLICADO,
      publicadoEm: "2026-02-20",
      turmas: [
        { chave: "FCC101-A", horarios: "Seg Qua 08:00-09:40" },
        { chave: "FCC103-A", horarios: "Seg Qua Sex 10:00-11:40" },
        { chave: "FCC102-A", horarios: "Ter Qui Sex 08:00-09:40", cheia: true },
        { chave: "FCC102-B", horarios: "Seg Qua Sex 16:00-17:40" },
        { chave: "FCC201-A", horarios: "Ter Qui 10:00-11:40" },
        { chave: "FCC301-A", horarios: "Seg Qua 14:00-15:40" },
        { chave: "FCC301-B", horarios: "Ter Qui 19:00-20:40" },
        { chave: "FCC301-C", horarios: "Ter Sex 10:00-11:40", cheia: true, escopo: "Somente alunos do curso podem matr." },
        { chave: "FCC410-A", horarios: "Qua 08:00-09:40; Sex 14:00-15:40" },
        { chave: "FCC505-A", horarios: "Ter 14:00-15:40; Qui 10:00-11:40" },
        { chave: "FCC520-A", horarios: "Seg Qua 16:00-17:40" },
        { chave: "FCC530-A", horarios: "Seg Qua 10:00-11:40" },
      ],
    },
  ],
};

const EC: CursoDef = {
  chave: "ec",
  nome: "Engenharia de Computação",
  codigo: "FEC",
  grau: "Bacharelado",
  turno: "Integral",
  campus: "Campus Norte",
  vagas: 40,
  professores: ["Ricardo Amaral", "Natália Guimarães", "Felipe Arantes", "Daniela Prates"],
  salas: ["Bloco C-101", "Bloco C-102", "Bloco C-103", "Laboratório C1"],
  matriz: {
    nome: "EC 2021",
    anoInicio: 2021,
    qtdePeriodos: 10,
    publicadaEm: "2021-01-10",
    disciplinas: [
      { codigo: "FEC101", nome: "Programação de Computadores", periodo: 1, ch: 60, ementa: "Lógica de programação, estruturas de controle, funções e vetores." },
      { codigo: "FEC102", nome: "Algoritmos e Estruturas de Dados", periodo: 2, ch: 60, requisitos: ["FEC101"], ementa: "Estruturas lineares, árvores, ordenação e busca." },
      { codigo: "FEC201", nome: "Circuitos Digitais", periodo: 2, ch: 60, ementa: "Álgebra booleana, portas lógicas, circuitos combinacionais e sequenciais." },
      { codigo: "FEC310", nome: "Bancos de Dados", periodo: 3, ch: 60, ementa: "Modelagem de dados, modelo relacional e linguagem SQL." },
      { codigo: "FEC311", nome: "Fundamentos de Bancos de Dados", periodo: 3, ch: 30, ementa: "Conceitos básicos de bancos de dados e consultas simples em SQL." },
      { codigo: "FEC502", nome: "Inteligência Computacional", periodo: 5, ch: 60, ementa: "Redes neurais, lógica difusa e algoritmos genéticos." },
      { codigo: "FEC520", nome: "Computação em Nuvem", periodo: 5, ch: 60, ementa: "Virtualização, contêineres, orquestração e serviços em nuvem." },
    ],
  },
  periodos: [
    {
      ano: 2026,
      semestre: 1,
      status: StatusPeriodo.PUBLICADO,
      publicadoEm: "2026-02-20",
      pendenteConferencia: "oferta_disciplinas_fec_2026-1.pdf",
      turmas: [
        { chave: "FEC101-A", horarios: "Seg 08:00-09:40; Qua 10:00-11:40", professor: "Ricardo Amaral" },
        { chave: "FEC310-A", horarios: "Seg Qua 08:00-09:40", professor: "Ricardo Amaral" },
        { chave: "FEC102-A", horarios: "Seg Qua Sex 10:00-11:40" },
        { chave: "FEC201-A", horarios: "Ter Qui 10:00-11:40" },
        { chave: "FEC310-B", horarios: "Ter 16:00-17:40; Qui 14:00-15:40" },
        { chave: "FEC310-C", horarios: "Sáb 08:00-11:40", modalidade: Modalidade.HIBRIDA },
        { chave: "FEC311-A", horarios: "Sex 14:00-15:40" },
        { chave: "FEC502-A", horarios: "Ter Qui 08:00-09:40" },
        { chave: "FEC520-A", horarios: "Qua Sex 19:00-20:40" },
      ],
    },
  ],
};

const ES: CursoDef = {
  chave: "es",
  nome: "Engenharia de Software",
  codigo: "FES",
  grau: "Bacharelado",
  turno: "Noturno",
  campus: "Campus Centro",
  vagas: 40,
  professores: [],
  salas: [],
  matriz: null,
  periodos: [],
};

const CURSOS: CursoDef[] = [SI, CC, EC, ES];

interface EquivalenciaDef {
  origem: string[];
  equivalente: string[];
  tipo: TipoEquivalencia;
  status: StatusEquivalencia;
  cargaHoraria?: number;
  observacoes?: string;
  parecer?: string;
}

const EQUIVALENCIAS: EquivalenciaDef[] = [
  {
    origem: ["FSI301"],
    equivalente: ["FCC301"],
    tipo: TipoEquivalencia.TOTAL,
    status: StatusEquivalencia.APROVADA,
    observacoes: "Aprovada pelo colegiado: a carga maior de FCC301 cobre todo o programa de FSI301.",
  },
  { origem: ["FSI301"], equivalente: ["FEC310"], tipo: TipoEquivalencia.TOTAL, status: StatusEquivalencia.APROVADA },
  { origem: ["FSI301"], equivalente: ["FCC305"], tipo: TipoEquivalencia.TOTAL, status: StatusEquivalencia.APROVADA },
  {
    origem: ["FSI301"],
    equivalente: ["FEC311"],
    tipo: TipoEquivalencia.TOTAL,
    status: StatusEquivalencia.EM_ANALISE,
    observacoes: "A carga de FEC311 é menor que a de FSI301. A decisão é da coordenação.",
  },
  {
    origem: ["FSI301", "FSI401"],
    equivalente: ["FCC302"],
    tipo: TipoEquivalencia.TOTAL,
    status: StatusEquivalencia.APROVADA,
    observacoes: "As duas disciplinas juntas equivalem a FCC302.",
  },
  { origem: ["FSI501"], equivalente: ["FCC520"], tipo: TipoEquivalencia.TOTAL, status: StatusEquivalencia.APROVADA },
  { origem: ["FSI504"], equivalente: ["FEC520"], tipo: TipoEquivalencia.TOTAL, status: StatusEquivalencia.APROVADA },
  { origem: ["FSI505"], equivalente: ["FCC505"], tipo: TipoEquivalencia.TOTAL, status: StatusEquivalencia.APROVADA },
  { origem: ["FSI405"], equivalente: ["FCC410"], tipo: TipoEquivalencia.TOTAL, status: StatusEquivalencia.APROVADA },
  { origem: ["FSI202"], equivalente: ["FCC102"], tipo: TipoEquivalencia.TOTAL, status: StatusEquivalencia.APROVADA },
  { origem: ["FSI202"], equivalente: ["FEC102"], tipo: TipoEquivalencia.TOTAL, status: StatusEquivalencia.APROVADA },
  { origem: ["FSI101"], equivalente: ["FCC101"], tipo: TipoEquivalencia.TOTAL, status: StatusEquivalencia.APROVADA },
  { origem: ["FSI201"], equivalente: ["FCC201"], tipo: TipoEquivalencia.TOTAL, status: StatusEquivalencia.APROVADA },
  {
    origem: ["FSI503"],
    equivalente: ["FCC530"],
    tipo: TipoEquivalencia.TOTAL,
    status: StatusEquivalencia.EM_ANALISE,
    observacoes: "Pedido da coordenação, aguardando a análise das ementas.",
  },
  {
    origem: ["FSI502"],
    equivalente: ["FEC502"],
    tipo: TipoEquivalencia.TOTAL,
    status: StatusEquivalencia.REJEITADA,
    parecer: "Os programas têm menos da metade do conteúdo em comum.",
  },
];

type LinhaHistorico = [codigo: string, situacao: "A" | "R" | "C", nota?: number, frequencia?: number];

interface ContaDef {
  chave: string;
  email: string;
  nome: string;
  role: Role;
  curso?: string;
  anoIngresso?: number;
  semestreIngresso?: 1 | 2;
  primeirosPassos: boolean;
  senhaProvisoria?: boolean;
  coordena?: string[];
  historico?: Record<string, LinhaHistorico[]>;
  semana?: string[];
  papel: string;
  paraTestar: string;
}

const CONTAS: ContaDef[] = [
  {
    chave: "ana",
    email: "ana.teste@ufu.br",
    nome: "Ana Beatriz Moreira",
    role: Role.ALUNO,
    curso: "si",
    anoIngresso: 2024,
    semestreIngresso: 1,
    primeirosPassos: true,
    historico: {
      "2024/1": [["FSI101", "A", 82], ["FSI102", "A", 75], ["FSI103", "A", 68], ["FSI104", "A", 90], ["FSI105", "A", 88]],
      "2024/2": [["FSI201", "A", 71], ["FSI202", "R", 42], ["FSI203", "A", 65], ["FSI204", "A", 77], ["FSI205", "A", 80]],
      "2025/1": [["FSI301", "R", 38, 62], ["FSI302", "A", 73], ["FSI303", "A", 69], ["FSI304", "A", 84], ["FSI305", "A", 91]],
      "2025/2": [["FSI402", "A", 66], ["FSI403", "A", 79], ["FSI404", "A", 72], ["FSI405", "C"]],
    },
    semana: ["FSI202-B", "FSI301-A", "FSI501-A", "FSI502-A", "FSI503-A", "FSI504-A"],
    papel: "Aluna de SI, 5º período",
    paraTestar:
      "2 conflitos (terça e quinta; cadeia de quarta) e a bandeja Onde mais cursar: FSI301 tem 6 opções (5 à vista e Mais 1), " +
      "uma sem turma e 2 equivalências parciais ou combinadas. Ingresso 2024/1: no 2026/1 está no 5º período e tem " +
      "3 obrigatórias de período anterior por cumprir (FSI202, FSI301 e FSI401), que mostram o selo no planejador. Para ver a bandeja abrir sozinha, a partir de 1280 px, " +
      "adicione FSI505 Turma A pelo painel. FSI405 está como cursando em 2025/2 (registrar o resultado). " +
      "Na fila de espera da FCC102 Turma A (posição 1 de 2), equivalente à FSI202; a FCC301 Turma C, cheia e só da CC, recusa a fila.",
  },
  {
    chave: "bruno",
    email: "bruno.teste@ufu.br",
    nome: "Bruno Henrique Lopes",
    role: Role.ALUNO,
    curso: "si",
    anoIngresso: 2025,
    semestreIngresso: 2,
    primeirosPassos: true,
    historico: {
      "2025/2": [["FSI101", "A", 74], ["FSI102", "R", 45], ["FSI103", "R", 51], ["FSI104", "A", 63]],
    },
    semana: ["FSI102-A", "FSI103-A", "FSI105-A", "FSI201-A", "FSI202-A", "FSI203-A", "FSI204-A", "FSI205-A", "FSI302-A"],
    papel: "Aluno de SI, 2º período",
    paraTestar:
      "5 conflitos (um triplo, uma cadeia e um no sábado), FSI302 bloqueada por pré-requisito. Bom para o celular " +
      "(lista por dia) e para Limpar semana. Ingresso 2025/2: no 2026/1 está no 2º período e deve FSI102, FSI103 e " +
      "FSI105 do 1º.",
  },
  {
    chave: "carla",
    email: "carla.teste@ufu.br",
    nome: "Carla Souza Mendes",
    role: Role.ALUNO,
    curso: "si",
    anoIngresso: 2023,
    semestreIngresso: 2,
    primeirosPassos: true,
    historico: {
      "2023/2": [["FSI101", "A", 88], ["FSI102", "A", 92], ["FSI103", "A", 77], ["FSI104", "A", 85], ["FSI105", "A", 95]],
      "2024/1": [["FSI201", "A", 81], ["FSI202", "A", 74], ["FSI203", "A", 69], ["FSI204", "A", 86], ["FSI205", "A", 90]],
      "2024/2": [["FSI301", "A", 83], ["FSI302", "A", 79], ["FSI303", "A", 72], ["FSI304", "A", 88], ["FSI305", "A", 94]],
      "2025/1": [["FSI401", "A", 76], ["FSI402", "A", 81], ["FSI403", "A", 89], ["FSI404", "A", 84], ["FSI405", "A", 87]],
      "2025/2": [["FSI501", "A", 78], ["FSI502", "A", 82], ["FSI503", "A", 75], ["FSI504", "A", 80], ["FSI505", "A", 86]],
    },
    semana: ["FSI601-A", "FSI602-A", "FSI603-A", "FSI604-A"],
    papel: "Aluna de SI, 6º período",
    paraTestar:
      "Semana só à noite e sem conflito: a grade vai de 19:00 a 23:00 e não tem sábado. Ingresso 2023/2: no 2026/1 " +
      "está no 6º período, sem obrigatória anterior por cumprir (o selo não aparece).",
  },
  {
    chave: "davi",
    email: "davi.teste@ufu.br",
    nome: "Davi Ribeiro Santos",
    role: Role.ALUNO,
    curso: "si",
    anoIngresso: 2026,
    semestreIngresso: 1,
    primeirosPassos: true,
    papel: "Aluno de SI, calouro",
    paraTestar:
      "Sem histórico e sem semana: os próximos passos do começo (registrar histórico, montar a semana). " +
      "Ingresso 2026/1: no 1º período do 2026/1, então o planejador mostra o estado sem histórico.",
  },
  {
    chave: "henrique",
    email: "henrique.teste@ufu.br",
    nome: "Henrique Castro Lima",
    role: Role.ALUNO,
    curso: "si",
    anoIngresso: 2024,
    primeirosPassos: true,
    historico: {
      "2024/1": [["FSI101", "A", 70], ["FSI102", "A", 66], ["FSI103", "A", 72]],
    },
    papel: "Aluno de SI com histórico e sem semestre de ingresso",
    paraTestar:
      "Tem o ano de ingresso (2024) e o histórico, mas não o semestre: o planejador não calcula o período e pede " +
      "o semestre de ingresso no Perfil. Depois de informar, o selo de obrigatórias anteriores aparece. " +
      "Na fila de espera de duas turmas: FCC102 Turma A (posição 2 de 2) e FSI502 Turma B (posição 1 de 1).",
  },
  {
    chave: "elisa",
    email: "elisa.teste@ufu.br",
    nome: "Elisa Martins Rocha",
    role: Role.ALUNO,
    primeirosPassos: false,
    papel: "Aluna sem curso",
    paraTestar:
      "Primeiro acesso do aluno desde o passo 1 (curso e matriz). No passo 2, os históricos são obrigatórios: " +
      "use os dois PDFs sintéticos da pasta indicada no fim.",
  },
  {
    chave: "gabriel",
    email: "gabriel.teste@ufu.br",
    nome: "Gabriel Antunes Prado",
    role: Role.ALUNO,
    curso: "si",
    anoIngresso: 2026,
    semestreIngresso: 1,
    primeirosPassos: false,
    papel: "Aluno de SI sem históricos",
    paraTestar:
      "Primeiro acesso parado no passo 2 (Histórico Validável e Visual): use os dois PDFs sintéticos. " +
      "Ingresso 2026/1, sem histórico.",
  },
  {
    chave: "coord",
    email: "coord.teste@ufu.br",
    nome: "Laura Menezes",
    role: Role.COORDENACAO,
    primeirosPassos: true,
    coordena: ["si", "cc", "ec"],
    papel: "Coordenação de SI, CC e EC da FICT",
    paraTestar:
      "Grades dos períodos, o 2026/1 de EC pendente de conferência e com o mesmo professor em duas turmas, " +
      "e as equivalências: aprovar FSI503 com FCC530 (em análise) faz a turma aparecer na bandeja da Ana. " +
      "Aba Fila de espera nas ofertas 2026/1 de CC (FCC102 Turma A, 2 alunos) e de SI (FSI502 Turma B); " +
      "com fila, excluir a oferta é recusado.",
  },
  {
    chave: "coord-nova",
    email: "coord.nova.teste@ufu.br",
    nome: "Sérgio Lima",
    role: Role.COORDENACAO,
    primeirosPassos: false,
    senhaProvisoria: true,
    coordena: ["es"],
    papel: "Coordenação nova de Engenharia de Software (curso vazio)",
    paraTestar:
      "Primeiros passos da coordenação: trocar a senha provisória, criar e publicar a matriz, montar e publicar o período. " +
      "Não coordena SI, CC nem EC: a oferta deles, com a fila de espera, não abre (404).",
  },
  {
    chave: "admin-novo",
    email: "admin.novo.teste@ufu.br",
    nome: "Paula Andrade",
    role: Role.ADMIN_GERAL,
    primeirosPassos: false,
    papel: "Administração nova",
    paraTestar: "Primeiros passos da administração (universidade, cursos e vínculo de coordenação).",
  },
];

interface FilaDef {
  curso: string;
  turma: string;
  contas: string[];
}

const FILAS: FilaDef[] = [
  { curso: "cc", turma: "FCC102-A", contas: ["ana", "henrique"] },
  { curso: "si", turma: "FSI502-B", contas: ["henrique"] },
];

const DIAS: Record<string, DiaSemana> = {
  Seg: DiaSemana.SEGUNDA,
  Ter: DiaSemana.TERCA,
  Qua: DiaSemana.QUARTA,
  Qui: DiaSemana.QUINTA,
  Sex: DiaSemana.SEXTA,
  Sáb: DiaSemana.SABADO,
};

interface Faixa {
  diaSemana: DiaSemana;
  horaInicio: string;
  horaFim: string;
}

const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const chocam = (a: Faixa, b: Faixa) =>
  a.diaSemana === b.diaSemana && minutos(a.horaInicio) < minutos(b.horaFim) && minutos(b.horaInicio) < minutos(a.horaFim);

function lerHorarios(texto: string, onde: string): Faixa[] {
  return texto.split(";").flatMap((parte) => {
    const tokens = parte.trim().split(/\s+/);
    const faixa = tokens.pop() ?? "";
    const m = /^(\d{2}:\d{2})-(\d{2}:\d{2})$/.exec(faixa);
    if (!m || tokens.length === 0 || minutos(m[1]!) >= minutos(m[2]!)) throw new ErroDados(`${onde}: horário inválido "${parte}".`);
    return tokens.map((d) => {
      const diaSemana = DIAS[d];
      if (!diaSemana) throw new ErroDados(`${onde}: dia inválido "${d}".`);
      return { diaSemana, horaInicio: m[1]!, horaFim: m[2]! };
    });
  });
}

function reservar(pool: string[], inicio: number, agenda: Map<string, Faixa[]>, faixas: Faixa[], onde: string): string {
  for (let i = 0; i < pool.length; i++) {
    const nome = pool[(inicio + i) % pool.length]!;
    const ocupado = agenda.get(nome) ?? [];
    if (faixas.some((f) => ocupado.some((o) => chocam(f, o)))) continue;
    agenda.set(nome, [...ocupado, ...faixas]);
    return nome;
  }
  throw new ErroDados(`${onde}: nenhum professor ou sala livre no horário.`);
}

const rotuloSemestre = (ano: number, semestre: number) => `${ano}/${semestre}`;
const separarTurma = (chave: string) => {
  const i = chave.lastIndexOf("-");
  return { codigo: chave.slice(0, i), turma: chave.slice(i + 1) };
};

interface Plano {
  universidade: Prisma.UniversidadeCreateManyInput;
  cursos: Prisma.CursoCreateManyInput[];
  matrizes: Prisma.MatrizCurricularCreateManyInput[];
  disciplinas: Prisma.DisciplinaCreateManyInput[];
  detalhes: Prisma.DisciplinaDetalheCreateManyInput[];
  preRequisitos: Prisma.PreRequisitoDisciplinaCreateManyInput[];
  periodos: Prisma.PeriodoLetivoCreateManyInput[];
  ofertas: Prisma.OfertaDisciplinaCreateManyInput[];
  horarios: Prisma.HorarioAulaCreateManyInput[];
  contas: Omit<Prisma.UsuarioCreateManyInput, "senhaHash">[];
  coordenacoes: Prisma.CoordenacaoCursoCreateManyInput[];
  historicos: Prisma.HistoricoAlunoDisciplinaCreateManyInput[];
  planejamentos: Prisma.PlanejamentoAlunoCreateManyInput[];
  planejamentoOfertas: Prisma.PlanejamentoAlunoOfertaCreateManyInput[];
  filas: Prisma.FilaEsperaCreateManyInput[];
  equivalencias: Prisma.EquivalenciaCreateManyInput[];
  equivalenciaItens: Prisma.EquivalenciaItemCreateManyInput[];
}

const ID_UNIVERSIDADE = idFixo("universidade");
const idConta = (c: ContaDef) => idFixo(`conta:${c.chave}`);

function montarPlano(agora: Date): Plano {
  const plano: Plano = {
    universidade: { id: ID_UNIVERSIDADE, nome: "Universidade Fictícia de Testes", sigla: SIGLA, cidade: "Cidade Fictícia", estado: "MG" },
    cursos: [],
    matrizes: [],
    disciplinas: [],
    detalhes: [],
    preRequisitos: [],
    periodos: [],
    ofertas: [],
    horarios: [],
    contas: [],
    coordenacoes: [],
    historicos: [],
    planejamentos: [],
    planejamentoOfertas: [],
    filas: [],
    equivalencias: [],
    equivalenciaItens: [],
  };
  const demo = { statusValidacao: StatusValidacaoDado.DADO_DEMO, fonteDocumento: FONTE, coletadoEm: agora };
  const disciplinas = new Map<string, { id: string; ch: number; curso: string }>();
  const ofertas = new Map<string, string>();

  for (const curso of CURSOS) {
    const cursoId = idFixo(`curso:${curso.chave}`);
    plano.cursos.push({
      id: cursoId,
      universidadeId: ID_UNIVERSIDADE,
      nome: curso.nome,
      codigo: curso.codigo,
      grau: curso.grau,
      turno: curso.turno,
      campus: curso.campus,
    });
    if (!curso.matriz) continue;

    const matrizId = idFixo(`matriz:${curso.chave}`);
    plano.matrizes.push({
      id: matrizId,
      cursoId,
      nome: curso.matriz.nome,
      anoInicio: curso.matriz.anoInicio,
      qtdePeriodos: curso.matriz.qtdePeriodos,
      status: StatusMatriz.PUBLICADA,
      publicadoEm: new Date(curso.matriz.publicadaEm),
      ...demo,
    });
    const ordemNoPeriodo = new Map<number, number>();
    const ordemDaDisciplina = new Map<string, number>();
    curso.matriz.disciplinas.forEach((d, i) => {
      if (disciplinas.has(d.codigo)) throw new ErroDados(`Disciplina repetida: ${d.codigo}.`);
      const id = idFixo(`disciplina:${d.codigo}`);
      disciplinas.set(d.codigo, { id, ch: d.ch, curso: curso.chave });
      ordemDaDisciplina.set(d.codigo, i);
      const ordem = ordemNoPeriodo.get(d.periodo) ?? 0;
      ordemNoPeriodo.set(d.periodo, ordem + 1);
      plano.disciplinas.push({
        id,
        matrizCurricularId: matrizId,
        codigo: d.codigo,
        nome: d.nome,
        periodoRecomendado: d.periodo,
        periodoVisual: d.periodo,
        ordemVisual: ordem,
        cargaHoraria: d.ch,
        tipo: d.optativa ? TipoDisciplina.OPTATIVA : TipoDisciplina.OBRIGATORIA,
        ...demo,
      });
      plano.detalhes.push({ id: idFixo(`detalhe:${d.codigo}`), disciplinaId: id, ementa: d.ementa, statusValidacao: StatusValidacaoDado.DADO_DEMO });
    });
    for (const d of curso.matriz.disciplinas) {
      for (const r of d.requisitos ?? []) {
        const origem = disciplinas.get(r);
        if (!origem || origem.curso !== curso.chave) throw new ErroDados(`${d.codigo}: pré-requisito ${r} fora da matriz ${curso.matriz.nome}.`);
        plano.preRequisitos.push({
          id: idFixo(`prereq:${r}>${d.codigo}`),
          matrizCurricularId: matrizId,
          disciplinaOrigemId: origem.id,
          disciplinaDestinoId: disciplinas.get(d.codigo)!.id,
          tipo: TipoPreRequisito.OBRIGATORIO,
        });
      }
    }

    for (const p of curso.periodos) {
      const semestre = rotuloSemestre(p.ano, p.semestre);
      const periodoId = idFixo(`periodo:${curso.chave}:${semestre}`);
      const origem = p.pendenteConferencia
        ? { statusValidacao: StatusValidacaoDado.PENDENTE_CONFERENCIA, fonteDocumento: p.pendenteConferencia, coletadoEm: agora }
        : demo;
      plano.periodos.push({
        id: periodoId,
        cursoId,
        nome: semestre,
        ano: p.ano,
        semestre: p.semestre,
        status: p.status,
        publicadoEm: new Date(p.publicadoEm),
        vagasAtualizadasEm: agora,
        ...origem,
      });
      const agendaProfessor = new Map<string, Faixa[]>();
      const agendaSala = new Map<string, Faixa[]>();
      const faixasDa = new Map(p.turmas.map((t) => [t.chave, lerHorarios(t.horarios, `${curso.nome} ${semestre} ${t.chave}`)]));
      for (const t of p.turmas) {
        if (!t.professor) continue;
        agendaProfessor.set(t.professor, [...(agendaProfessor.get(t.professor) ?? []), ...faixasDa.get(t.chave)!]);
      }
      for (const t of p.turmas) {
        const onde = `${curso.nome} ${semestre} ${t.chave}`;
        const { codigo, turma } = separarTurma(t.chave);
        const disciplina = disciplinas.get(codigo);
        if (!disciplina || disciplina.curso !== curso.chave) throw new ErroDados(`${onde}: ${codigo} não está na matriz ${curso.matriz.nome}.`);
        const chaveOferta = `${curso.chave}:${semestre}:${t.chave}`;
        if (ofertas.has(chaveOferta)) throw new ErroDados(`${onde}: turma repetida.`);
        const ofertaId = idFixo(`oferta:${chaveOferta}`);
        ofertas.set(chaveOferta, ofertaId);
        const faixas = faixasDa.get(t.chave)!;
        const base = ordemDaDisciplina.get(codigo) ?? 0;
        const modalidade = t.modalidade ?? Modalidade.PRESENCIAL;
        const professor = t.professor ?? reservar(curso.professores, base, agendaProfessor, faixas, onde);
        const sala = modalidade === Modalidade.REMOTA ? null : reservar(curso.salas, base, agendaSala, faixas, onde);
        const vagas = curso.vagas;
        plano.ofertas.push({
          id: ofertaId,
          periodoLetivoId: periodoId,
          disciplinaId: disciplina.id,
          turma,
          professor,
          sala,
          campus: modalidade === Modalidade.REMOTA ? null : curso.campus,
          modalidade,
          observacoes: t.observacoes ?? null,
          vagas,
          vagasOcupadas: t.cheia ? vagas : Math.round(vagas * (0.4 + 0.5 * sorteio(chaveOferta))),
          escopoMatricula: t.escopo ?? null,
          ...origem,
        });
        faixas.forEach((f, i) => plano.horarios.push({ id: idFixo(`horario:${chaveOferta}:${i}`), ofertaDisciplinaId: ofertaId, ...f }));
      }
    }
  }

  const cursoSi = idFixo(`curso:${SI.chave}`);
  for (const e of EQUIVALENCIAS) {
    const chave = `${e.origem.join("+")}=${e.equivalente.join("+")}`;
    const id = idFixo(`equivalencia:${chave}`);
    const lados = [
      ...e.origem.map((codigo) => ({ codigo, lado: LadoEquivalencia.ORIGEM })),
      ...e.equivalente.map((codigo) => ({ codigo, lado: LadoEquivalencia.EQUIVALENTE })),
    ];
    for (const { codigo, lado } of lados) {
      const d = disciplinas.get(codigo);
      if (!d) throw new ErroDados(`Equivalência ${chave}: ${codigo} não existe.`);
      if (lado === LadoEquivalencia.ORIGEM && d.curso !== SI.chave) throw new ErroDados(`Equivalência ${chave}: ${codigo} não é de SI.`);
      plano.equivalenciaItens.push({ id: idFixo(`equivalencia-item:${chave}:${codigo}`), equivalenciaId: id, disciplinaId: d.id, lado });
    }
    const analisada = e.status !== StatusEquivalencia.EM_ANALISE;
    plano.equivalencias.push({
      id,
      cursoId: cursoSi,
      tipo: e.tipo,
      cargaHoraria: e.cargaHoraria ?? e.origem.reduce((t, c) => t + disciplinas.get(c)!.ch, 0),
      observacoes: e.observacoes ?? null,
      status: e.status,
      parecer: e.parecer ?? null,
      analisadoEm: analisada ? agora : null,
      escopo: EscopoEquivalencia.INTERNA,
      chaveImportacao: `ficticios:eq:${chave}`,
      statusValidacao: StatusValidacaoDado.DADO_DEMO,
      coletadoEm: agora,
    });
  }

  const emails = new Set<string>();
  for (const c of CONTAS) {
    if (emails.has(c.email)) throw new ErroDados(`E-mail repetido: ${c.email}.`);
    emails.add(c.email);
    const id = idConta(c);
    const curso = c.curso ? CURSOS.find((x) => x.chave === c.curso) : null;
    if (c.curso && !curso?.matriz) throw new ErroDados(`${c.email}: curso ${c.curso} sem matriz.`);
    plano.contas.push({
      id,
      email: c.email,
      nome: c.nome,
      role: c.role,
      cursoAtualId: curso ? idFixo(`curso:${curso.chave}`) : null,
      matrizCurricularId: curso ? idFixo(`matriz:${curso.chave}`) : null,
      anoIngresso: c.anoIngresso ?? null,
      semestreIngresso: c.semestreIngresso ?? null,
      ativo: true,
      emailVerificadoEm: agora,
      primeirosPassosEm: c.primeirosPassos ? agora : null,
      senhaProvisoria: c.senhaProvisoria ?? false,
    });
    for (const chaveCurso of c.coordena ?? []) {
      if (!CURSOS.some((x) => x.chave === chaveCurso)) throw new ErroDados(`${c.email}: curso ${chaveCurso} não existe.`);
      plano.coordenacoes.push({ id: idFixo(`coordenacao:${c.chave}:${chaveCurso}`), usuarioId: id, cursoId: idFixo(`curso:${chaveCurso}`) });
    }
    const vistos = new Set<string>();
    for (const [semestre, linhas] of Object.entries(c.historico ?? {})) {
      for (const [codigo, situacao, nota, frequencia] of linhas) {
        const d = disciplinas.get(codigo);
        if (!d || d.curso !== c.curso) throw new ErroDados(`${c.email}: ${codigo} não está na matriz do curso.`);
        if (vistos.has(codigo)) throw new ErroDados(`${c.email}: ${codigo} repetida no histórico.`);
        vistos.add(codigo);
        const status = { A: StatusHistorico.APROVADA, R: StatusHistorico.REPROVADA, C: StatusHistorico.CURSANDO }[situacao];
        const freq = frequencia ?? (situacao === "C" ? null : 80 + Math.round(18 * sorteio(`${c.chave}:${codigo}`)));
        plano.historicos.push({
          id: idFixo(`historico:${c.chave}:${codigo}`),
          alunoId: id,
          disciplinaId: d.id,
          status,
          nota: nota ?? null,
          frequencia: freq,
          periodoCursado: semestre,
        });
      }
    }
    if (c.semana?.length) {
      const semestre = rotuloSemestre(ATUAL.ano, ATUAL.semestre);
      const planejamentoId = idFixo(`planejamento:${c.chave}:${semestre}`);
      plano.planejamentos.push({ id: planejamentoId, alunoId: id, periodoLetivoId: idFixo(`periodo:${c.curso}:${semestre}`) });
      for (const t of c.semana) {
        const ofertaId = ofertas.get(`${c.curso}:${semestre}:${t}`);
        if (!ofertaId) throw new ErroDados(`${c.email}: a turma ${t} não existe em ${semestre}.`);
        plano.planejamentoOfertas.push({ id: idFixo(`planejamento-oferta:${c.chave}:${t}`), planejamentoAlunoId: planejamentoId, ofertaDisciplinaId: ofertaId });
      }
    }
  }

  const semestreAtual = rotuloSemestre(ATUAL.ano, ATUAL.semestre);
  const soDoCurso = (escopo?: string) => /^\s*somente alunos do curso/i.test(escopo ?? "");
  FILAS.forEach((f, indiceFila) => {
    const onde = `Fila da ${f.turma}`;
    const periodo = CURSOS.find((x) => x.chave === f.curso)?.periodos.find((p) => p.ano === ATUAL.ano && p.semestre === ATUAL.semestre);
    const turma = periodo?.turmas.find((t) => t.chave === f.turma);
    const ofertaId = ofertas.get(`${f.curso}:${semestreAtual}:${f.turma}`);
    if (!periodo || !turma || !ofertaId) throw new ErroDados(`${onde}: a turma não existe em ${semestreAtual}.`);
    if (periodo.status !== StatusPeriodo.PUBLICADO) throw new ErroDados(`${onde}: a oferta não está publicada.`);
    if (!turma.cheia) throw new ErroDados(`${onde}: a turma não está cheia.`);
    if (new Set(f.contas).size !== f.contas.length) throw new ErroDados(`${onde}: aluno repetido.`);
    f.contas.forEach((chave, i) => {
      const c = CONTAS.find((x) => x.chave === chave);
      if (!c || c.role !== Role.ALUNO) throw new ErroDados(`${onde}: ${chave} não é conta de aluno.`);
      if (soDoCurso(turma.escopo) && c.curso !== f.curso) throw new ErroDados(`${onde}: a turma é só do curso, e ${chave} é de outro.`);
      plano.filas.push({
        id: idFixo(`fila:${f.curso}:${f.turma}:${chave}`),
        ofertaId,
        alunoId: idConta(c),
        criadoEm: new Date(agora.getTime() - ((f.contas.length - i) * 60 + indiceFila * 10) * 60_000),
      });
    });
  });
  return plano;
}

type Cliente = PrismaClient | Prisma.TransactionClient;

interface Alvo {
  universidadeId: string | null;
  cursoIds: string[];
  matrizIds: string[];
  disciplinaIds: string[];
  periodoIds: string[];
  ofertaIds: string[];
  contaIds: string[];
}

interface Levantamento {
  alvo: Alvo;
  sai: Record<string, number>;
  deOutras: { planejamentos: number; historicos: number; filas: number; coordenacoes: number; perfis: number };
}

async function levantar(db: Cliente): Promise<Levantamento> {
  const universidades = await db.universidade.findMany({
    where: { OR: [{ sigla: SIGLA }, { id: ID_UNIVERSIDADE }] },
    select: { id: true, nome: true },
  });
  const intrusa = universidades.find((u) => u.id !== ID_UNIVERSIDADE);
  if (intrusa) throw new ErroDados(`A sigla ${SIGLA} já existe (${intrusa.nome}) e não foi criada por este script. Nada foi feito.`);
  const universidadeId = universidades[0]?.id ?? null;

  const idPorEmail = new Map(CONTAS.map((c) => [c.email, idConta(c)]));
  const contas = await db.usuario.findMany({
    where: { OR: [{ id: { in: CONTAS.map(idConta) } }, { email: { in: [...idPorEmail.keys()] } }] },
    select: { id: true, email: true },
  });
  const intrusas = contas.filter((c) => idPorEmail.has(c.email) && idPorEmail.get(c.email) !== c.id);
  if (intrusas.length) {
    throw new ErroDados(`${intrusas.map((c) => c.email).join(", ")} já existe no banco e não foi criado por este script. Nada foi feito.`);
  }

  const ids = async <T extends { id: string }>(p: Promise<T[]>) => (await p).map((x) => x.id);
  const cursoIds = universidadeId ? await ids(db.curso.findMany({ where: { universidadeId }, select: { id: true } })) : [];
  const matrizIds = await ids(db.matrizCurricular.findMany({ where: { cursoId: { in: cursoIds } }, select: { id: true } }));
  const disciplinaIds = await ids(db.disciplina.findMany({ where: { matrizCurricularId: { in: matrizIds } }, select: { id: true } }));
  const periodoIds = await ids(db.periodoLetivo.findMany({ where: { cursoId: { in: cursoIds } }, select: { id: true } }));
  const ofertaIds = await ids(
    db.ofertaDisciplina.findMany({
      where: { OR: [{ periodoLetivoId: { in: periodoIds } }, { disciplinaId: { in: disciplinaIds } }] },
      select: { id: true },
    }),
  );
  const contaIds = contas.map((c) => c.id);
  const alvo: Alvo = { universidadeId, cursoIds, matrizIds, disciplinaIds, periodoIds, ofertaIds, contaIds };
  const w = onde(alvo);

  const [auditoria, coordenacoes, planejamentos, historicos, filas, equivalencias, horarios, preRequisitos] = await Promise.all([
    db.auditoriaLog.count({ where: w.auditoria }),
    db.coordenacaoCurso.count({ where: w.coordenacao }),
    db.planejamentoAluno.count({ where: w.planejamento }),
    db.historicoAlunoDisciplina.count({ where: w.historico }),
    db.filaEspera.count({ where: w.fila }),
    db.equivalencia.count({ where: w.equivalencia }),
    db.horarioAula.count({ where: { ofertaDisciplinaId: { in: ofertaIds } } }),
    db.preRequisitoDisciplina.count({ where: { matrizCurricularId: { in: matrizIds } } }),
  ]);
  const outras = { notIn: contaIds };
  const [pOutras, hOutras, fOutras, cOutras, perfis] = await Promise.all([
    db.planejamentoAluno.count({ where: { periodoLetivoId: { in: periodoIds }, alunoId: outras } }),
    db.historicoAlunoDisciplina.count({ where: { disciplinaId: { in: disciplinaIds }, alunoId: outras } }),
    db.filaEspera.count({ where: { ofertaId: { in: ofertaIds }, alunoId: outras } }),
    db.coordenacaoCurso.count({ where: { cursoId: { in: cursoIds }, usuarioId: outras } }),
    db.usuario.count({
      where: { id: outras, OR: [{ cursoAtualId: { in: cursoIds } }, { matrizCurricularId: { in: matrizIds } }] },
    }),
  ]);
  return {
    alvo,
    sai: {
      cursos: cursoIds.length,
      matrizes: matrizIds.length,
      disciplinas: disciplinaIds.length,
      "pré-requisitos": preRequisitos,
      "períodos": periodoIds.length,
      turmas: ofertaIds.length,
      "horários": horarios,
      "equivalências": equivalencias,
      contas: contaIds.length,
      "vínculos de coordenação": coordenacoes,
      semanas: planejamentos,
      "entradas na fila de espera": filas,
      "registros de histórico": historicos,
      "registros de auditoria": auditoria,
    },
    deOutras: { planejamentos: pOutras, historicos: hOutras, filas: fOutras, coordenacoes: cOutras, perfis },
  };
}

function onde(a: Alvo) {
  return {
    auditoria: { usuarioId: { in: a.contaIds } },
    coordenacao: { OR: [{ cursoId: { in: a.cursoIds } }, { usuarioId: { in: a.contaIds } }] },
    planejamentoOferta: {
      OR: [{ ofertaDisciplinaId: { in: a.ofertaIds } }, { planejamento: { alunoId: { in: a.contaIds } } }],
    },
    planejamento: { OR: [{ periodoLetivoId: { in: a.periodoIds } }, { alunoId: { in: a.contaIds } }] },
    fila: { OR: [{ ofertaId: { in: a.ofertaIds } }, { alunoId: { in: a.contaIds } }] },
    historico: { OR: [{ disciplinaId: { in: a.disciplinaIds } }, { alunoId: { in: a.contaIds } }] },
    equivalencia: {
      OR: [{ cursoId: { in: a.cursoIds } }, { itens: { some: { disciplinaId: { in: a.disciplinaIds } } } }],
    },
  } satisfies Record<string, object>;
}

async function apagar(tx: Prisma.TransactionClient, a: Alvo): Promise<void> {
  const w = onde(a);
  await tx.auditoriaLog.deleteMany({ where: w.auditoria });
  await tx.coordenacaoCurso.deleteMany({ where: w.coordenacao });
  await tx.planejamentoAlunoOferta.deleteMany({ where: w.planejamentoOferta });
  await tx.planejamentoAluno.deleteMany({ where: w.planejamento });
  // Apaga as filas antes das turmas, para que uma conta de fora na fila de uma turma da FICT não trave o script.
  await tx.filaEspera.deleteMany({ where: w.fila });
  await tx.historicoAlunoDisciplina.deleteMany({ where: w.historico });
  await tx.equivalencia.deleteMany({ where: w.equivalencia });
  await tx.usuario.deleteMany({ where: { id: { in: a.contaIds } } });
  await tx.ofertaDisciplina.deleteMany({ where: { id: { in: a.ofertaIds } } });
  await tx.periodoLetivo.deleteMany({ where: { id: { in: a.periodoIds } } });
  await tx.matrizCurricular.deleteMany({ where: { id: { in: a.matrizIds } } });
  await tx.curso.deleteMany({ where: { id: { in: a.cursoIds } } });
  if (a.universidadeId) await tx.universidade.delete({ where: { id: a.universidadeId } });
}

async function criar(tx: Prisma.TransactionClient, plano: Plano, loteId: string, senhaHash: string): Promise<void> {
  const lote = { importacaoLoteId: loteId };
  await tx.universidade.create({ data: plano.universidade });
  await tx.curso.createMany({ data: plano.cursos });
  await tx.matrizCurricular.createMany({ data: plano.matrizes.map((m) => ({ ...m, ...lote })) });
  await tx.disciplina.createMany({ data: plano.disciplinas.map((d) => ({ ...d, ...lote })) });
  await tx.disciplinaDetalhe.createMany({ data: plano.detalhes });
  await tx.preRequisitoDisciplina.createMany({ data: plano.preRequisitos });
  await tx.periodoLetivo.createMany({ data: plano.periodos.map((p) => ({ ...p, ...lote })) });
  await tx.ofertaDisciplina.createMany({ data: plano.ofertas.map((o) => ({ ...o, ...lote })) });
  await tx.horarioAula.createMany({ data: plano.horarios });
  await tx.equivalencia.createMany({ data: plano.equivalencias.map((e) => ({ ...e, ...lote })) });
  await tx.equivalenciaItem.createMany({ data: plano.equivalenciaItens });
  await tx.usuario.createMany({ data: plano.contas.map((c) => ({ ...c, senhaHash })) });
  await tx.coordenacaoCurso.createMany({ data: plano.coordenacoes });
  await tx.historicoAlunoDisciplina.createMany({ data: plano.historicos });
  await tx.planejamentoAluno.createMany({ data: plano.planejamentos });
  await tx.planejamentoAlunoOferta.createMany({ data: plano.planejamentoOfertas });
  await tx.filaEspera.createMany({ data: plano.filas });
}

interface Flags {
  aplicar: boolean;
  remover: boolean;
  permitirRemoto: boolean;
}

function lerFlags(argv: string[]): Flags {
  const flags: Flags = { aplicar: false, remover: false, permitirRemoto: false };
  for (const arg of argv) {
    switch (arg) {
      case "--": break;
      case "--aplicar": flags.aplicar = true; break;
      case "--remover": flags.remover = true; break;
      case "--permitir-remoto": flags.permitirRemoto = true; break;
      default:
        throw new Error(`Flag desconhecida: ${arg}`);
    }
  }
  return flags;
}

function hostDoBanco(): { local: boolean | null; rotulo: string | null } {
  const url = process.env.DATABASE_URL;
  if (!url) return { local: null, rotulo: null };
  try {
    const u = new URL(url);
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "::1" || u.hostname === "[::1]";
    return { local, rotulo: `${u.hostname}${u.port ? `:${u.port}` : ""}` };
  } catch {
    return { local: null, rotulo: null };
  }
}

const SINGULAR: Record<string, string> = {
  cursos: "curso",
  matrizes: "matriz",
  disciplinas: "disciplina",
  "pré-requisitos": "pré-requisito",
  "períodos": "período",
  turmas: "turma",
  "horários": "horário",
  "equivalências": "equivalência",
  contas: "conta",
  "vínculos de coordenação": "vínculo de coordenação",
  semanas: "semana",
  "turmas nas semanas": "turma nas semanas",
  "entradas na fila de espera": "entrada na fila de espera",
  "registros de histórico": "registro de histórico",
  "registros de auditoria": "registro de auditoria",
};

const plural = (n: number, varios: string) => `${n} ${n === 1 ? (SINGULAR[varios] ?? varios) : varios}`;

function listar(contagens: Record<string, number>): string {
  const partes = Object.entries(contagens)
    .filter(([, n]) => n > 0)
    .map(([nome, n]) => plural(n, nome));
  return partes.length ? partes.join(", ") : "nada";
}

function contagensDoPlano(p: Plano): Record<string, number> {
  return {
    universidade: 1,
    cursos: p.cursos.length,
    matrizes: p.matrizes.length,
    disciplinas: p.disciplinas.length,
    "pré-requisitos": p.preRequisitos.length,
    "períodos": p.periodos.length,
    turmas: p.ofertas.length,
    "horários": p.horarios.length,
    "equivalências": p.equivalencias.length,
    contas: p.contas.length,
    "vínculos de coordenação": p.coordenacoes.length,
    semanas: p.planejamentos.length,
    "turmas nas semanas": p.planejamentoOfertas.length,
    "entradas na fila de espera": p.filas.length,
    "registros de histórico": p.historicos.length,
  };
}

function avisarOutras(l: Levantamento): void {
  const d = l.deOutras;
  const partes = [
    d.planejamentos && plural(d.planejamentos, "semanas"),
    d.historicos && plural(d.historicos, "registros de histórico"),
    d.filas && plural(d.filas, "entradas na fila de espera"),
    d.coordenacoes && plural(d.coordenacoes, "vínculos de coordenação"),
  ].filter(Boolean);
  if (partes.length) console.log(`${PREFIXO} de outras contas, em dados da FICT, sai também: ${partes.join(", ")}.`);
  if (d.perfis) {
    console.log(`${PREFIXO} ${d.perfis === 1 ? "1 outra conta tem" : `${d.perfis} outras contas têm`} curso ou matriz da FICT no perfil e fica sem curso.`);
  }
}

function gerarHistoricos(): string | null {
  const raiz = process.cwd();
  if (!fs.existsSync(path.join(raiz, GERADOR_HISTORICOS))) {
    console.log(`${PREFIXO} aviso: ${GERADOR_HISTORICOS} não está aqui; os PDFs sintéticos não foram gerados.`);
    return null;
  }
  const matriz = SI.matriz!;
  const nome = (codigo: string) => matriz.disciplinas.find((d) => d.codigo === codigo)!.nome;
  const pedido = {
    curso: { codigo: SI.codigo, nome: SI.nome },
    curriculo: `${matriz.anoInicio}-1`,
    disciplinas: ["FSI101", "FSI103", "FSI102", "FSI104"].map((codigo) => ({ codigo, nome: nome(codigo) })),
  };
  try {
    execFileSync(process.execPath, [path.join(raiz, "node_modules", "tsx", "dist", "cli.mjs"), GERADOR_HISTORICOS, PASTA_HISTORICOS], {
      cwd: raiz,
      input: JSON.stringify(pedido),
      stdio: ["pipe", "ignore", "pipe"],
    });
    return path.join(raiz, PASTA_HISTORICOS);
  } catch (erro) {
    const saida = (erro as { stderr?: Buffer }).stderr?.toString().trim() || (erro instanceof Error ? erro.message : String(erro));
    console.log(`${PREFIXO} aviso: os PDFs sintéticos não foram gerados (${saida.split("\n")[0]}).`);
    return null;
  }
}

function imprimirContas(): void {
  console.log(`\nContas de teste (senha ${SENHA}):`);
  for (const c of CONTAS) {
    console.log(`\n  ${c.email}  ${c.nome}, ${c.papel}`);
    console.log(`    ${c.paraTestar}`);
  }
  const email = (chave: string) => CONTAS.find((c) => c.chave === chave)?.email ?? chave;
  console.log(`\nFilas de espera em ${rotuloSemestre(ATUAL.ano, ATUAL.semestre)}, em ordem de chegada:`);
  for (const f of FILAS) {
    const { codigo, turma } = separarTurma(f.turma);
    console.log(`  ${codigo} Turma ${turma}: ${f.contas.map((chave, i) => `${i + 1}º ${email(chave)}`).join(", ")}`);
  }
  console.log("  FCC301 Turma C: cheia e só para alunos de CC; a fila recusa os alunos de SI.");
  console.log("  Coordenação: a aba Fila de espera mostra nome e email; com fila, excluir a oferta é recusado.");
  console.log(
    '  Administração: excluir o curso de CC é recusado; na oferta 2026/1 de CC, a FCC102 Turma A mostra "2 na fila", sem a aba e sem nomes.',
  );
  console.log("");
}

async function main(): Promise<void> {
  const flags = lerFlags(process.argv.slice(2));
  if (process.env.NODE_ENV === "production") throw new Error("Bloqueado em produção (NODE_ENV=production).");

  const agora = new Date();
  const plano = montarPlano(agora);
  const versao = createHash("sha256").update(JSON.stringify({ CURSOS, EQUIVALENCIAS, CONTAS, FILAS })).digest("hex").slice(0, 12);

  const prisma = new PrismaClient();
  try {
    const host = hostDoBanco();
    if (host.local === false && !flags.permitirRemoto) {
      throw new Error(
        "DATABASE_URL aponta para host remoto. Este script é para o banco local de desenvolvimento; " +
          "use --permitir-remoto se souber o que está fazendo.",
      );
    }
    const [{ banco }] = await prisma.$queryRaw<{ banco: string }[]>`SELECT current_database() AS banco`;
    console.log(`${PREFIXO} banco: ${banco}${host.rotulo ? ` (${host.rotulo})` : ""}`);
    if (host.local === null) console.log(`${PREFIXO} aviso: não deu para saber o host do banco pela DATABASE_URL.`);
    if (!flags.aplicar) console.log(`${PREFIXO} PRÉVIA: nada será gravado (rode com --aplicar para gravar).`);

    const antes = await levantar(prisma);
    const existe = antes.alvo.universidadeId !== null || antes.alvo.contaIds.length > 0;
    console.log(`${PREFIXO} no banco hoje: ${existe ? listar(antes.sai) : "nada da FICT nem contas de teste"}.`);

    if (flags.remover) {
      if (!existe) {
        console.log(`${PREFIXO} nada a remover.`);
        return;
      }
      console.log(`${PREFIXO} a remover: ${listar(antes.sai)} (e a universidade FICT).`);
      avisarOutras(antes);
      if (!flags.aplicar) {
        console.log(`${PREFIXO} nada foi gravado (rode com --remover --aplicar para remover).`);
        return;
      }
      await prisma.$transaction(async (tx) => apagar(tx, (await levantar(tx)).alvo), { timeout: 120_000, maxWait: 10_000 });
      fs.rmSync(path.join(process.cwd(), PASTA_HISTORICOS), { recursive: true, force: true });
      console.log(`${PREFIXO} removido, com os PDFs sintéticos. Os lotes de importação ficam como registro.`);
      return;
    }

    if (existe) {
      console.log(`${PREFIXO} reaplicar apaga isso e cria de novo, com os mesmos ids (o cenário volta ao começo).`);
      avisarOutras(antes);
    }
    console.log(`${PREFIXO} a criar: ${listar(contagensDoPlano(plano))}; e os dois históricos sintéticos em ${PASTA_HISTORICOS}.`);
    if (!flags.aplicar) {
      imprimirContas();
      console.log(`${PREFIXO} prévia concluída: banco intacto.`);
      return;
    }

    const senhaHash = await bcrypt.hash(SENHA, 12);
    const loteId = await prisma.$transaction(
      async (tx) => {
        const lote = await tx.importacaoLote.create({
          data: { dataset: DATASET, versao, executor: os.userInfo().username, resumo: { status: "em_andamento" } },
          select: { id: true },
        });
        const atual = await levantar(tx);
        await apagar(tx, atual.alvo);
        await criar(tx, plano, lote.id, senhaHash);
        const resumo = {
          status: "concluido",
          apagado: atual.sai,
          deOutrasContas: atual.deOutras,
          criado: contagensDoPlano(plano),
          contas: CONTAS.map((c) => c.email),
        };
        await tx.importacaoLote.update({ where: { id: lote.id }, data: { resumo: resumo as Prisma.InputJsonValue } });
        return lote.id;
      },
      { timeout: 120_000, maxWait: 10_000 },
    );
    console.log(`${PREFIXO} gravado no lote ${loteId}.`);
    const pdfs = gerarHistoricos();
    imprimirContas();
    if (pdfs) console.log(`Históricos sintéticos (Validável e Visual) para o passo 2:\n  ${pdfs}\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((erro) => {
  if (erro instanceof ErroDados) console.error(`\n${PREFIXO} ${erro.message}`);
  else console.error(`\n${PREFIXO} Falha: ${erro instanceof Error ? erro.message : String(erro)}`);
  process.exit(1);
});
