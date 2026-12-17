// Históricos sintéticos no layout da UFU, usados pelos testes e pelo gerador de PDFs de teste. Aluno,
// notas e datas são inventados, e nunca se usa um histórico real aqui.
import type { ItemPdf, PaginaPdf } from "@/lib/pdf/extrair-itens";

export interface LinhaSintetica {
  codigo: string;
  nome: string;
  nome2?: string;
  ch: string;
  nota: string;
  faltas?: string;
  aulas?: string;
  situacao: string;
  situacao2?: string;
  origem?: string;
}

export interface SemestreSintetico {
  ano: number;
  semestre: 1 | 2;
  linhas: LinhaSintetica[];
  total: { ch: string; mga: string; cra: string; creditos?: string };
}

export interface HistoricoSintetico {
  matricula: string;
  nome: string;
  curso: { codigo: string; nome: string };
  curriculo: string;
  ingresso: { ano: number; semestre: 1 | 2 };
  geradoEm: string;
  validoAte: string;
  impressaoVisual: string;
  semestres: SemestreSintetico[];
  geral: { mga: string; cra: string };
}

export const item = (x: number, y: number, str: string, w = Math.max(4, str.length * 4)): ItemPdf => ({ str, x, y, w });

const TOPO = [
  item(238, 809, "MINISTÉRIO DA EDUCAÇÃO", 136),
  item(205, 792, "UNIVERSIDADE FEDERAL DE UBERLÂNDIA", 211),
  item(252, 733, "HISTÓRICO ESCOLAR", 107),
];

function rodape(h: HistoricoSintetico, pagina: number): ItemPdf[] {
  return [
    item(18, 88, "Impresso a partir do Portal do Aluno", 80),
    item(526, 34, `Página: ${pagina}`, 36),
    item(95, 48, "com o seguinte código: AAAA0000 - BBBB1111", 300),
    item(95, 33, `Gerado em: ${h.geradoEm} - Válido até: ${h.validoAte}`, 235),
  ];
}

function cabecalhoTabela(h: HistoricoSintetico): ItemPdf[] {
  return [
    item(31, 699, "Nome:", 25),
    item(63, 699, `${h.matricula} - ${h.nome}`, 151),
    item(31, 688, "Curso:", 26),
    item(63, 688, `${h.curso.codigo} - ${h.curso.nome}`, 286),
    item(30, 664, "Disciplinas", 42),
    item(263, 666, "Créditos", 32),
    item(300, 657, "Curricular", 38),
    item(314, 666, "CH", 12),
    item(354, 666, "Nota", 18),
    item(383, 666, "Faltas", 23),
    item(418, 666, "Aulas", 22),
    item(413, 657, "Ministradas", 31),
    item(454, 666, "Situação", 33),
    item(501, 666, "I.E.S. de origem", 60),
    item(501, 658, "da dispensa", 46),
  ];
}

function linhaDisciplina(y: number, l: LinhaSintetica): ItemPdf[] {
  const longa = l.situacao.length > 10;
  const itens = [
    item(70 - l.codigo.length * 4.2, y, l.codigo, l.codigo.length * 4.2),
    item(74, y, l.nome),
    item(319, y, l.ch, 8),
    item(l.nota === "****" ? 356 : 365, y, l.nota, l.nota === "****" ? 17 : 8),
    item(longa ? 445 : 462, y, l.situacao, longa ? 67 : 34),
  ];
  if (l.faltas !== undefined) itens.push(item(392, y, l.faltas, 4));
  if (l.aulas !== undefined) itens.push(item(420, y, l.aulas, 8));
  if (l.nome2) itens.push(item(74, y - 8, l.nome2));
  if (l.situacao2) itens.push(item(458, y - 8, l.situacao2, 42));
  if (l.origem) itens.push(item(536, y, l.origem, 21));
  return itens;
}

function linhaTotal(y: number, t: SemestreSintetico["total"]): ItemPdf[] {
  return [
    item(41, y, "Total Créditos/Carga Horária no Período:", 155),
    ...(t.creditos ? [item(280, y + 1, t.creditos, 4)] : []),
    item(314, y + 1, t.ch, 13),
    item(353, y, "MGA:", 20),
    item(380, y, t.mga, 24),
    item(465, y, "CRA:", 20),
    item(488, y, t.cra, 24),
  ];
}

const FIM_DA_PAGINA = 140;

export function montarValidavel(h: HistoricoSintetico): PaginaPdf[] {
  const paginas: ItemPdf[][] = [
    [
      ...TOPO,
      item(23, 659, "Nome :", 41),
      item(72, 659, h.nome, 140),
      item(23, 639, "Matrícula :", 50),
      item(82, 639, h.matricula, 61),
      item(24, 514, "Forma de Ingresso:", 93),
      item(131, 514, "Processo Seletivo: Vestibular", 130),
      item(374, 514, "Ano:", 23),
      item(425, 514, String(h.ingresso.ano), 22),
      item(451, 514, "-", 3),
      item(461, 514, `${h.ingresso.semestre}° Semestre`, 55),
      item(26, 450, "Nome do curso", 65),
      item(443, 450, "Versão", 30),
      item(479, 450, h.curriculo, 28),
    ],
  ];
  let pagina: ItemPdf[] = [];
  let y = 0;
  const novaPagina = () => {
    pagina = [...TOPO, ...cabecalhoTabela(h)];
    paginas.push(pagina);
    y = 645;
  };
  const caber = (altura: number) => {
    if (!pagina.length || y - altura < FIM_DA_PAGINA) novaPagina();
  };
  for (const s of h.semestres) {
    caber(15 + 10);
    pagina.push(item(41, y, `${s.semestre}° Semestre de ${s.ano}`, 77));
    y -= 15;
    for (const l of s.linhas) {
      const altura = l.nome2 || l.situacao2 ? 16 : 10;
      caber(altura);
      pagina.push(...linhaDisciplina(y, l));
      y -= altura;
    }
    caber(13);
    y -= 3;
    pagina.push(...linhaTotal(y, s.total));
    y -= 13;
  }
  paginas.push([
    ...TOPO,
    ...cabecalhoTabela(h),
    item(331, 639, "MGA Geral:", 42),
    item(379, 639, h.geral.mga, 24),
    item(443, 639, "CRA Geral:", 43),
    item(516, 639, h.geral.cra, 24),
    item(245, 475, "Carga Horária Total :", 89),
    item(363, 475, "3.000", 23),
    item(437, 475, "420", 23),
    item(25, 400, "Situação do Aluno:", 91),
    item(134, 400, "Aluno com Vínculo", 83),
  ]);
  return paginas.map((itens, i) => ({ pagina: i + 1, itens: [...itens, ...rodape(h, i + 1)] }));
}

export function linhasDoVisual(h: HistoricoSintetico): string[] {
  const calculo = h.semestres.map((s) => {
    const codigos = s.linhas.map((l) => l.codigo).join(" ");
    const andamento = s.linhas.every((l) => /^Matrícula/.test(l.situacao));
    return `${s.ano} ${s.semestre}° Semestre ${codigos}${andamento ? "" : ` ${s.total.cra} ${s.total.mga}`}`;
  });
  return [
    `Aluno: ${h.matricula} - ${h.nome} CPF: 000.000.000-00 RG: 0000000`,
    "Email: aluna.exemplo@exemplo.invalid Telefones : / /",
    `Curso: ${h.curso.codigo} - ${h.curso.nome}`,
    `Ano de Ingresso: ${h.ingresso.ano}/${h.ingresso.semestre}° Semestre Turno: Noturno Versão do Currículo: ${h.curriculo}`,
    "Disciplinas Obrigatórias Disciplinas - Matriculado Disciplinas - Aprovado Disciplinas - Reprovado",
    "1º Período 2º Período",
    `${h.impressaoVisual}\tData Impressão: Hora Impressão: 10:00:00 1`,
    "Cálculo do CRA",
    "Ano Período Disciplinas Cursadas CRA MGA",
    ...calculo,
    "CRA Geral MGA Geral",
    `${h.geral.cra} ${h.geral.mga}`,
    "Observação: As informações contidas neste relatório refletem os dados acadêmicos do aluno no Sistema SIE.",
  ];
}

export const HISTORICO_EXEMPLO: HistoricoSintetico = {
  matricula: "12099XYZ001",
  nome: "Aluna Exemplo de Teste",
  curso: { codigo: "999999XX", nome: "Graduação em Curso de Exemplo: Bacharelado - Noturno" },
  curriculo: "2020-1",
  ingresso: { ano: 2024, semestre: 1 },
  geradoEm: "10/03/2026",
  validoAte: "08/06/2026",
  impressaoVisual: "11/03/2026",
  geral: { mga: "68,250", cra: "68,250" },
  semestres: [
    {
      ano: 2025,
      semestre: 1,
      total: { ch: "240", mga: "70,000", cra: "70,000" },
      linhas: [
        { codigo: "EXE001", nome: "Introdução ao Exemplo", ch: "60", nota: "78", faltas: "6", aulas: "72", situacao: "Aprovado" },
        { codigo: "EXE002", nome: "Cálculo de Exemplo", ch: "60", nota: "28", faltas: "0", aulas: "72", situacao: "S/Aproveitamento" },
        {
          codigo: "EXE003",
          nome: "Gestão de Projetos de Tecnologia da",
          nome2: "Informação",
          ch: "60",
          nota: "****",
          aulas: "60",
          situacao: "Equivalência",
          situacao2: "curricular",
          origem: "54321",
        },
        { codigo: "EXE004", nome: "Estruturas de Exemplo", ch: "60", nota: "34", faltas: "8", aulas: "72", situacao: "Reprovado" },
      ],
    },
    {
      ano: 2025,
      semestre: 2,
      total: { ch: "120", mga: "65,500", cra: "68,250", creditos: "0" },
      linhas: [
        { codigo: "EXE002", nome: "Cálculo de Exemplo", ch: "60", nota: "81", faltas: "4", aulas: "72", situacao: "Aprovado" },
        { codigo: "EXE004", nome: "Estruturas de Exemplo", ch: "60", nota: "****", faltas: "20", aulas: "72", situacao: "S/Aproveitamento" },
      ],
    },
    {
      ano: 2026,
      semestre: 1,
      total: { ch: "180", mga: "0,000", cra: "0,000" },
      linhas: [
        { codigo: "FACOM90001", nome: "Trabalho de Exemplo", ch: "120", nota: "****", situacao: "Matrícula" },
        { codigo: "EXE004", nome: "Estruturas de Exemplo", ch: "60", nota: "****", situacao: "Matrícula" },
      ],
    },
  ],
};
