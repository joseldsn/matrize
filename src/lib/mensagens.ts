export const MENSAGENS = {
  "universidade.criada": "Universidade cadastrada.",
  "universidade.salva": "Alterações salvas.",
  "universidade.ativada": "Universidade ativada.",
  "universidade.desativada": "Universidade desativada.",
  "curso.criado": "Curso cadastrado.",
  "curso.salvo": "Alterações salvas.",
  "curso.ativado": "Curso ativado.",
  "curso.desativado": "Curso desativado.",
  "curso.excluido": "Curso excluído.",
  "coordenacao.vinculada": "Coordenação vinculada.",
  "coordenacao.ativada": "Vínculo ativado.",
  "coordenacao.desativada": "Vínculo desativado.",
  "coordenacao.excluida": "Vínculo excluído. A conta continua existindo.",

  "matriz.criada": "Matriz criada.",
  "matriz.atualizada": "Matriz atualizada.",
  "matriz.duplicada": "Matriz duplicada.",
  "matriz.publicada": "Matriz publicada. Os alunos já podem consultar.",
  "matriz.arquivada": "Matriz arquivada.",
  "matriz.versao-criada": "Nova versão criada em rascunho.",
  "matriz.excluida": "Matriz excluída.",
  "matriz.conferida": "Matriz marcada como conferida.",
  "matriz.periodo-inserido": "Período inserido.",
  "disciplina.criada": "Disciplina adicionada.",
  "disciplina.atualizada": "Disciplina atualizada.",
  "disciplina.excluida": "Disciplina excluída.",
  "prerequisito.removido": "Pré-requisito removido.",

  "periodo.criado": "Oferta cadastrada.",
  "periodo.atualizado": "Oferta atualizada.",
  "periodo.publicado": "Oferta publicada. Os alunos já podem consultar.",
  "periodo.arquivado": "Oferta arquivada.",
  "periodo.duplicado": "Oferta duplicada a partir da anterior.",
  "periodo.excluido": "Oferta excluída.",
  "periodo.conferido": "Oferta marcada como conferida.",
  "oferta.criada": "Turma adicionada.",
  "oferta.atualizada": "Turma atualizada.",
  "oferta.ativada": "Turma ativada.",
  "oferta.desativada": "Turma desativada.",
  "fila.entrou": "Você entrou na fila de espera.",
  "fila.saiu": "Você saiu da fila de espera.",

  "equivalencia.criada": "Equivalência cadastrada.",
  "equivalencia.atualizada": "Equivalência atualizada.",
  "equivalencia.inativada": "Equivalência inativada.",
  "equivalencia.reativada": "Equivalência reativada.",
  "equivalencia.aprovada": "Análise aprovada.",
  "equivalencia.rejeitada": "Análise rejeitada. O precedente negativo fica registrado.",
  "equivalencia.reaberta": "Análise reaberta.",
  "equivalencia.excluida": "Equivalência excluída.",

  "externa.criada": "Análise externa cadastrada.",
  "externa.atualizada": "Análise externa atualizada.",
  "externa.inativada": "Análise externa inativada.",
  "externa.reativada": "Análise externa reativada.",
  "externa.aprovada": "Análise aprovada. O precedente positivo fica registrado.",
  "externa.rejeitada": "Análise rejeitada. O precedente negativo fica registrado.",
  "externa.reaberta": "Análise reaberta.",
  "externa.excluida": "Análise externa excluída.",
  "externa.disciplina-criada": "Disciplina externa cadastrada e marcada.",

  "instituicao.criada": "Instituição cadastrada. Agora adicione o curso e as disciplinas.",
  "instituicao.atualizada": "Instituição atualizada.",
  "instituicao.inativada": "Instituição inativada.",
  "instituicao.reativada": "Instituição reativada.",
  "instituicao.excluida": "Instituição excluída.",
  "instituicao.curso-criado": "Curso adicionado.",
  "instituicao.curso-atualizado": "Curso atualizado.",
  "instituicao.curso-inativado": "Curso inativado.",
  "instituicao.curso-reativado": "Curso reativado.",
  "instituicao.disciplina-criada": "Disciplina cadastrada.",
  "instituicao.disciplina-atualizada": "Disciplina atualizada.",
  "instituicao.disciplina-inativada": "Disciplina inativada.",
  "instituicao.disciplina-reativada": "Disciplina reativada.",

  "aluno.curso-salvo": "Curso e matriz salvos.",
  "passos.concluidos": "Primeiros passos concluídos.",
  "historicos.importados": "Históricos importados.",
  "passos.pulados": "Você pode rever os primeiros passos no menu da conta.",
  "senha.definida": "Senha definida.",
  "perfil.salvo": "Alterações salvas.",
  "conta.excluida": "Conta excluída.",
  "entrar.dev-sem-credenciais": "Conta de desenvolvimento sem email ou senha configurados.",
  "entrar.dev-falhou": "Não foi possível entrar com a conta de desenvolvimento.",
  "limite.excedido": "Muitas tentativas. Tente de novo em alguns minutos.",
} as const satisfies Record<string, string>;

export type CodigoMensagem = keyof typeof MENSAGENS;

export function ehCodigoMensagem(valor: string): valor is CodigoMensagem {
  return Object.prototype.hasOwnProperty.call(MENSAGENS, valor);
}

export const COOKIE_MENSAGEM = "mz-mensagem";

export function lerValorMensagem(valor: string | undefined | null): { codigo: CodigoMensagem; id: string } | null {
  if (!valor) return null;
  const [codigo, id] = valor.split("~");
  if (!codigo || !id || !ehCodigoMensagem(codigo)) return null;
  return { codigo, id };
}
