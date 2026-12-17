import { normalizarBusca } from "@/lib/busca";
import { dataCurta, horaLocal } from "@/lib/datas";

import type { MotivoRecusaFila, PosicaoNaFila } from "./regras";

const numero = (n: number) => n.toLocaleString("pt-BR");

export function posicaoParaOAluno({ posicao, total }: PosicaoNaFila): string {
  return total <= 1 ? "Só você está na fila." : `Você está na posição ${numero(posicao)} de ${numero(total)}.`;
}

export function quantidadeNaFila(total: number): string {
  return total > 0 ? `${numero(total)} na fila` : "Ninguém na fila";
}

export function avisoDePrivacidade(curso?: string): string {
  return `A coordenação ${curso ? `de ${curso}` : "do curso da turma"} verá o seu nome e o seu email.`;
}

const RECUSAS: Record<MotivoRecusaFila, string> = {
  NAO_E_ALUNO: "Só contas de aluno entram na fila de espera.",
  CONTA_INATIVA: "Esta conta está desativada.",
  JA_NA_FILA: "Você já está na fila desta turma.",
  OFERTA_ARQUIVADA: "A oferta desta turma foi arquivada.",
  OFERTA_NAO_PUBLICADA: "Aguarde a coordenação publicar a oferta desta turma.",
  TURMA_INATIVA: "Esta turma foi desativada pela coordenação.",
  OUTRA_UNIVERSIDADE: "Esta turma é de outra universidade.",
  SEM_CURSO_NO_PERFIL: "Informe o seu curso no perfil para entrar nesta fila.",
  SO_ALUNOS_DO_CURSO: "Esta turma aceita só alunos do curso dela.",
  VAGAS_SEM_DATA: "As vagas desta oferta ainda não foram divulgadas.",
  VAGAS_NAO_INFORMADAS: "O número de vagas desta turma não foi informado.",
  TURMA_COM_VAGAS: "Esta turma ainda tem vagas.",
};

export function textoDaRecusa(motivo: MotivoRecusaFila, curso?: string): string {
  if (motivo === "SO_ALUNOS_DO_CURSO" && curso) return `Esta turma aceita só alunos de ${curso}.`;
  return RECUSAS[motivo];
}

export function quandoEntrou(criadoEm: Date): string {
  return `${dataCurta(criadoEm)} às ${horaLocal(criadoEm)}`;
}

export function entrouNaFila(criadoEm: Date): string {
  return `Entrou em ${quandoEntrou(criadoEm)}`;
}

export function avisoDaListaDaCoordenacao(curso: string): string {
  return `Ao entrar, o aluno lê: “${avisoDePrivacidade(curso)}”`;
}

export function filtrarFila<T extends { nome: string; email: string }>(entradas: readonly T[], busca: string): T[] {
  const termo = normalizarBusca(busca);
  if (!termo) return [...entradas];
  return entradas.filter((e) => normalizarBusca(e.nome).includes(termo) || normalizarBusca(e.email).includes(termo));
}

export const ninguemNaBusca = (busca: string) => `Ninguém na fila com "${busca.trim()}".`;

export const FILA_DA_OFERTA_VAZIA = "Ninguém na fila de espera desta oferta.";

export const AVISO_FILA_TURMA_DESATIVADA = "Turma desativada: a fila fica como está, e ninguém novo entra.";

/**
 * Quem sai da fila perde o lugar, porque a posição é a hora de chegada e o servidor não aceita hora
 * vinda do navegador. Por isso a tela confirma antes de sair e não oferece "Desfazer".
 */
export const CONSEQUENCIA_SAIR = "Você perde o seu lugar. Se entrar de novo, vai para o fim da fila.";
