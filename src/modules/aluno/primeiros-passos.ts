import { plural } from "@/lib/contagem";
import { montarCaminho, type Passo } from "@/modules/primeiros-passos/caminho";

export interface FatosPassosAluno {
  curso: { id: string; nome: string } | null;
  cursosDisponiveis: number;
  matriz: { id: string; nome: string } | null;
  registros: number;
  historicos: { importadosEm: string } | null;
  periodo: { id: string; nome: string } | null;
  turmasNaSemana: number;
}

export const MOTIVO_CURSO = "Disponível depois do passo 1.";

export function passosAluno(f: FatosPassosAluno): Passo[] {
  return montarCaminho(
    [
      {
        chave: "curso",
        titulo: "Seu curso e matriz",
        curto: "Curso e matriz",
        texto: "A matriz mostra as disciplinas, os pré-requisitos e o que você já pode cursar.",
        feito: Boolean(f.curso),
        obrigatorio: true,
        bloqueio:
          !f.curso && f.cursosDisponiveis === 0
            ? "Nenhum curso disponível ainda. A administração da universidade cadastra os cursos."
            : null,
        detalhe: f.curso ? (f.matriz ? `${f.curso.nome}, matriz ${f.matriz.nome}.` : `${f.curso.nome}.`) : undefined,
        acoes: [],
      },
      {
        chave: "historicos",
        titulo: "Seus históricos da UFU",
        curto: "Históricos",
        texto: "Envie o Histórico Validável em PDF para o MATRIZE preencher o que você já cursou, agora ou depois pelo perfil.",
        feito: Boolean(f.historicos),
        bloqueio: f.curso ? null : MOTIVO_CURSO,
        detalhe: f.historicos
          ? f.registros > 0
            ? `Importados em ${f.historicos.importadosEm}: ${plural(f.registros, "disciplina", "disciplinas")} no seu histórico.`
            : `Importados em ${f.historicos.importadosEm}.`
          : undefined,
        acoes: [],
      },
      {
        chave: "semana",
        titulo: "Sua semana",
        curto: "Semana",
        texto: f.periodo
          ? `Escolha as turmas de ${f.periodo.nome} e veja os conflitos de horário antes da matrícula.`
          : "Escolha as turmas da oferta e veja os conflitos de horário antes da matrícula.",
        feito: f.turmasNaSemana > 0,
        bloqueio: f.periodo
          ? null
          : f.curso
            ? `Os horários de ${f.curso.nome} ainda não foram publicados.`
            : "Os horários do seu curso ainda não foram publicados.",
        detalhe:
          f.periodo && f.turmasNaSemana > 0
            ? `${plural(f.turmasNaSemana, "turma", "turmas")} na semana de ${f.periodo.nome}.`
            : undefined,
        acoes: f.periodo ? [{ rotulo: "Ver turmas", href: `/aluno/horarios?periodo=${f.periodo.id}` }] : [],
      },
    ],
    MOTIVO_CURSO,
  );
}
