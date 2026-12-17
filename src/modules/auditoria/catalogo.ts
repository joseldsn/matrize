export type Valores = Record<string, unknown>;

export interface Objeto {
  nome?: string;
  dentro?: string;
  externa?: boolean;
  antes: Valores | null;
  depois: Valores | null;
}

interface EntradaAcao {
  grupo: string;
  rotulo: string;
  frase: (x: Objeto) => string;
}

type Genero = "m" | "f";
interface Substantivo {
  palavra: string;
  genero: Genero;
}

const s = (palavra: string, genero: Genero): Substantivo => ({ palavra, genero });

const artigo = (sub: Substantivo) => (sub.genero === "f" ? "a" : "o");
const indefinido = (sub: Substantivo) => (sub.genero === "f" ? "uma" : "um");

function o(sub: Substantivo, nome?: string): string {
  return nome ? `${artigo(sub)} ${sub.palavra} ${nome}` : `${indefinido(sub)} ${sub.palavra}`;
}

function da(sub: Substantivo, nome?: string): string {
  return nome ? `d${artigo(sub)} ${sub.palavra} ${nome}` : `de ${indefinido(sub)} ${sub.palavra}`;
}

function na(sub: Substantivo, nome?: string): string {
  return nome ? `n${artigo(sub)} ${sub.palavra} ${nome}` : `em ${indefinido(sub)} ${sub.palavra}`;
}

const em = (prep: string, onde: string, x: Objeto) => (x.dentro ? ` ${prep} ${onde} ${x.dentro}` : "");

const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

const UNIVERSIDADE = s("universidade", "f");
const CURSO = s("curso", "m");
const MATRIZ = s("matriz", "f");
const PERIODO = s("oferta", "f");
const INSTITUICAO = s("instituição", "f");
const CURSO_EXTERNO = s("curso externo", "m");
const DISCIPLINA_EXTERNA = s("disciplina externa", "f");

const disciplina = (x: Objeto) => x.nome ?? "uma disciplina";
const vinculo = (x: Objeto) => (x.nome ? `o vínculo de ${x.nome}${x.dentro ? ` com ${x.dentro}` : ""}` : "um vínculo de coordenação");
const equivalencia = (x: Objeto) => o(x.externa ? s("análise externa", "f") : s("equivalência", "f"), x.nome ? `de ${x.nome}` : undefined);
const cursoExterno = (x: Objeto) => `${o(CURSO_EXTERNO, x.nome)}${x.dentro ? ` (${x.dentro})` : ""}`;
const disciplinaExterna = (x: Objeto) => `${o(DISCIPLINA_EXTERNA, x.nome)}${x.dentro ? ` de ${x.dentro}` : ""}`;

const STATUS_HISTORICO: Record<string, string> = {
  APROVADA: "Aprovada",
  REPROVADA: "Reprovada",
  CURSANDO: "Cursando",
  PENDENTE: "Pendente",
};

const RELACAO_PRE_REQUISITO: Record<string, string> = {
  OBRIGATORIO: "pré-requisito",
  RECOMENDADO: "pré-requisito recomendado",
  CO_REQUISITO: "correquisito",
};

const SEM_NOME_PRE_REQUISITO = {
  definiu: "adicionou um pré-requisito",
  removeu: "removeu um pré-requisito",
  mudou: "mudou o tipo de um pré-requisito",
} as const;

function preRequisito(x: Objeto, verbo: keyof typeof SEM_NOME_PRE_REQUISITO): string {
  const tipo = texto((x.depois ?? x.antes)?.tipo);
  const relacao = (tipo && RELACAO_PRE_REQUISITO[tipo]) ?? "pré-requisito";
  if (!x.nome || !x.dentro) return SEM_NOME_PRE_REQUISITO[verbo];
  if (verbo === "mudou") return `mudou ${x.nome} para ${relacao} de ${x.dentro}`;
  return verbo === "definiu" ? `definiu ${x.nome} como ${relacao} de ${x.dentro}` : `removeu ${x.nome} como ${relacao} de ${x.dentro}`;
}

export const ACOES: Record<string, EntradaAcao> = {
  "universidade.criar": { grupo: "Universidade", rotulo: "Cadastro", frase: (x) => `cadastrou ${o(UNIVERSIDADE, x.nome)}` },
  "universidade.atualizar": { grupo: "Universidade", rotulo: "Edição", frase: (x) => `editou ${o(UNIVERSIDADE, x.nome)}` },
  "universidade.ativar": { grupo: "Universidade", rotulo: "Ativação", frase: (x) => `ativou ${o(UNIVERSIDADE, x.nome)}` },
  "universidade.desativar": { grupo: "Universidade", rotulo: "Desativação", frase: (x) => `desativou ${o(UNIVERSIDADE, x.nome)}` },

  "curso.criar": { grupo: "Curso", rotulo: "Cadastro", frase: (x) => `cadastrou ${o(CURSO, x.nome)}` },
  "curso.atualizar": { grupo: "Curso", rotulo: "Edição", frase: (x) => `editou ${o(CURSO, x.nome)}` },
  "curso.ativar": { grupo: "Curso", rotulo: "Ativação", frase: (x) => `ativou ${o(CURSO, x.nome)}` },
  "curso.desativar": { grupo: "Curso", rotulo: "Desativação", frase: (x) => `desativou ${o(CURSO, x.nome)}` },
  "curso.excluir": { grupo: "Curso", rotulo: "Exclusão", frase: (x) => `excluiu ${o(CURSO, x.nome)}` },

  "coordenacao.criar": { grupo: "Coordenação", rotulo: "Vínculo criado", frase: (x) => `criou ${vinculo(x)}` },
  "coordenacao.ativar": { grupo: "Coordenação", rotulo: "Ativação", frase: (x) => `ativou ${vinculo(x)}` },
  "coordenacao.desativar": { grupo: "Coordenação", rotulo: "Desativação", frase: (x) => `desativou ${vinculo(x)}` },
  "coordenacao.excluir": { grupo: "Coordenação", rotulo: "Exclusão", frase: (x) => `excluiu ${vinculo(x)}` },

  "matriz.criar": { grupo: "Matriz", rotulo: "Criação", frase: (x) => `criou ${o(MATRIZ, x.nome)}` },
  "matriz.atualizar": { grupo: "Matriz", rotulo: "Edição dos dados", frase: (x) => `editou os dados ${da(MATRIZ, x.nome)}` },
  "matriz.publicar": { grupo: "Matriz", rotulo: "Publicação", frase: (x) => `publicou ${o(MATRIZ, x.nome)}` },
  "matriz.arquivar": { grupo: "Matriz", rotulo: "Arquivamento", frase: (x) => `arquivou ${o(MATRIZ, x.nome)}` },
  "matriz.duplicar": {
    grupo: "Matriz",
    rotulo: "Nova versão",
    frase: (x) => {
      const origem = texto(x.antes?.origemNome);
      return `criou ${x.nome ? `a nova versão ${x.nome}` : "uma nova versão"}${origem ? ` a partir de ${origem}` : ""}`;
    },
  },
  "matriz.excluir": { grupo: "Matriz", rotulo: "Exclusão", frase: (x) => `excluiu ${o(MATRIZ, x.nome)}` },
  "matriz.conferir": { grupo: "Matriz", rotulo: "Conferência", frase: (x) => `marcou ${o(MATRIZ, x.nome)} como conferida` },
  "matriz.inserir_periodo": { grupo: "Matriz", rotulo: "Período inserido", frase: (x) => `inseriu um período ${na(MATRIZ, x.nome)}` },
  "matriz.reordenar_coluna": { grupo: "Matriz", rotulo: "Ordem do quadro", frase: (x) => `reordenou as disciplinas de um período ${da(MATRIZ, x.nome)}` },
  "matriz.reorganizar_topologica": {
    grupo: "Matriz",
    rotulo: "Ordem do quadro",
    frase: (x) => `reorganizou o quadro ${da(MATRIZ, x.nome)} pelos pré-requisitos`,
  },
  "matriz.aplicar_visual": { grupo: "Matriz", rotulo: "Ordem do quadro", frase: (x) => `salvou a organização do quadro ${da(MATRIZ, x.nome)}` },
  "grade.importar_pdf": {
    grupo: "Matriz",
    rotulo: "Importação de PDF",
    frase: (x) => {
      const adicionadas = numero(x.depois?.adicionadas);
      const qtd = adicionadas !== undefined ? ` (${plural(adicionadas, "disciplina", "disciplinas")})` : "";
      return x.depois?.criada === true ? `criou ${o(MATRIZ, x.nome)} pelo PDF${qtd}` : `importou disciplinas do PDF ${na(MATRIZ, x.nome)}${qtd}`;
    },
  },

  "disciplina.criar": { grupo: "Disciplina", rotulo: "Inclusão", frase: (x) => `adicionou ${disciplina(x)}${em("à", "matriz", x)}` },
  "disciplina.atualizar": { grupo: "Disciplina", rotulo: "Edição", frase: (x) => `alterou ${disciplina(x)}${em("na", "matriz", x)}` },
  "disciplina.excluir": { grupo: "Disciplina", rotulo: "Exclusão", frase: (x) => `excluiu ${disciplina(x)}${em("da", "matriz", x)}` },
  "disciplina.ativar": { grupo: "Disciplina", rotulo: "Ativação", frase: (x) => `ativou ${disciplina(x)}${em("na", "matriz", x)}` },
  "disciplina.desativar": { grupo: "Disciplina", rotulo: "Desativação", frase: (x) => `desativou ${disciplina(x)}${em("na", "matriz", x)}` },
  "disciplina.mover_visual": { grupo: "Disciplina", rotulo: "Posição no quadro", frase: (x) => `moveu ${disciplina(x)} no quadro${em("da", "matriz", x)}` },

  "pre_requisito.criar": { grupo: "Pré-requisito", rotulo: "Inclusão", frase: (x) => preRequisito(x, "definiu") },
  "pre_requisito.remover": { grupo: "Pré-requisito", rotulo: "Remoção", frase: (x) => preRequisito(x, "removeu") },
  "pre_requisito.atualizar": { grupo: "Pré-requisito", rotulo: "Tipo alterado", frase: (x) => preRequisito(x, "mudou") },

  "periodo.criar": { grupo: "Oferta", rotulo: "Cadastro", frase: (x) => `cadastrou ${o(PERIODO, x.nome)}` },
  "periodo.atualizar": { grupo: "Oferta", rotulo: "Edição dos dados", frase: (x) => `editou os dados ${da(PERIODO, x.nome)}` },
  "periodo.publicar": { grupo: "Oferta", rotulo: "Publicação", frase: (x) => `publicou ${o(PERIODO, x.nome)}` },
  "periodo.arquivar": { grupo: "Oferta", rotulo: "Arquivamento", frase: (x) => `arquivou ${o(PERIODO, x.nome)}` },
  "periodo.duplicar": {
    grupo: "Oferta",
    rotulo: "Cópia da anterior",
    frase: (x) => {
      const origem = texto(x.antes?.origemNome);
      return `criou ${o(PERIODO, x.nome)}${origem ? ` a partir de ${origem}` : ""}`;
    },
  },
  "periodo.excluir": { grupo: "Oferta", rotulo: "Exclusão", frase: (x) => `excluiu ${o(PERIODO, x.nome)}` },
  "periodo.importar_pdf": {
    grupo: "Oferta",
    rotulo: "Importação de PDF",
    frase: (x) => {
      const criadas = numero(x.depois?.ofertasCriadas);
      const atualizadas = numero(x.depois?.ofertasAtualizadas);
      const partes = [
        criadas !== undefined ? plural(criadas, "turma nova", "turmas novas") : null,
        atualizadas ? plural(atualizadas, "atualizada", "atualizadas") : null,
      ].filter(Boolean);
      return `importou turmas do PDF ${na(PERIODO, x.nome)}${partes.length ? ` (${partes.join(" e ")})` : ""}`;
    },
  },

  "oferta.criar": { grupo: "Turma", rotulo: "Inclusão", frase: (x) => `adicionou ${x.nome ?? "uma turma"}` },
  "oferta.atualizar": { grupo: "Turma", rotulo: "Edição", frase: (x) => `editou ${x.nome ?? "uma turma"}` },
  "oferta.ativar": { grupo: "Turma", rotulo: "Ativação", frase: (x) => `ativou ${x.nome ?? "uma turma"}` },
  "oferta.desativar": { grupo: "Turma", rotulo: "Desativação", frase: (x) => `desativou ${x.nome ?? "uma turma"}` },

  "equivalencia.criar": { grupo: "Equivalência", rotulo: "Cadastro", frase: (x) => `cadastrou ${equivalencia(x)}` },
  "equivalencia.atualizar": { grupo: "Equivalência", rotulo: "Edição", frase: (x) => `editou ${equivalencia(x)}` },
  "equivalencia.aprovar": { grupo: "Equivalência", rotulo: "Aprovação", frase: (x) => `aprovou ${equivalencia(x)}` },
  "equivalencia.rejeitar": { grupo: "Equivalência", rotulo: "Rejeição", frase: (x) => `rejeitou ${equivalencia(x)}` },
  "equivalencia.reabrir": { grupo: "Equivalência", rotulo: "Reabertura", frase: (x) => `reabriu ${equivalencia(x)}` },
  "equivalencia.inativar": { grupo: "Equivalência", rotulo: "Inativação", frase: (x) => `inativou ${equivalencia(x)}` },
  "equivalencia.reativar": { grupo: "Equivalência", rotulo: "Reativação", frase: (x) => `reativou ${equivalencia(x)}` },
  "equivalencia.excluir": { grupo: "Equivalência", rotulo: "Exclusão", frase: (x) => `excluiu ${equivalencia(x)}` },
  "equivalencia.importar_sie": {
    grupo: "Equivalência",
    rotulo: "Importação do currículo",
    frase: (x) => {
      const novas = numero(x.depois?.novas);
      return `atualizou as equivalências do currículo ${na(MATRIZ, x.nome)}${novas ? ` (${plural(novas, "nova", "novas")})` : ""}`;
    },
  },

  "instituicao_externa.criar": { grupo: "Instituição externa", rotulo: "Cadastro", frase: (x) => `cadastrou ${o(INSTITUICAO, x.nome)}` },
  "instituicao_externa.atualizar": { grupo: "Instituição externa", rotulo: "Edição", frase: (x) => `editou ${o(INSTITUICAO, x.nome)}` },
  "instituicao_externa.inativar": { grupo: "Instituição externa", rotulo: "Inativação", frase: (x) => `inativou ${o(INSTITUICAO, x.nome)}` },
  "instituicao_externa.reativar": { grupo: "Instituição externa", rotulo: "Reativação", frase: (x) => `reativou ${o(INSTITUICAO, x.nome)}` },
  "instituicao_externa.excluir": { grupo: "Instituição externa", rotulo: "Exclusão", frase: (x) => `excluiu ${o(INSTITUICAO, x.nome)}` },
  "curso_externo.criar": { grupo: "Instituição externa", rotulo: "Curso cadastrado", frase: (x) => `cadastrou ${cursoExterno(x)}` },
  "curso_externo.atualizar": { grupo: "Instituição externa", rotulo: "Curso editado", frase: (x) => `editou ${cursoExterno(x)}` },
  "curso_externo.inativar": { grupo: "Instituição externa", rotulo: "Curso inativado", frase: (x) => `inativou ${cursoExterno(x)}` },
  "curso_externo.reativar": { grupo: "Instituição externa", rotulo: "Curso reativado", frase: (x) => `reativou ${cursoExterno(x)}` },
  "disciplina_externa.criar": { grupo: "Instituição externa", rotulo: "Disciplina cadastrada", frase: (x) => `cadastrou ${disciplinaExterna(x)}` },
  "disciplina_externa.atualizar": { grupo: "Instituição externa", rotulo: "Disciplina editada", frase: (x) => `editou ${disciplinaExterna(x)}` },
  "disciplina_externa.completar_codigo": { grupo: "Instituição externa", rotulo: "Código completado", frase: (x) => `completou o código de ${disciplinaExterna(x)}` },
  "disciplina_externa.inativar": { grupo: "Instituição externa", rotulo: "Disciplina inativada", frase: (x) => `inativou ${disciplinaExterna(x)}` },
  "disciplina_externa.reativar": { grupo: "Instituição externa", rotulo: "Disciplina reativada", frase: (x) => `reativou ${disciplinaExterna(x)}` },

  "historico.aplicar_status": {
    grupo: "Histórico",
    rotulo: "Status registrado",
    frase: (x) => {
      const status = texto(x.depois?.status);
      const rotulo = status ? STATUS_HISTORICO[status] : undefined;
      return rotulo ? `registrou ${disciplina(x)} como ${rotulo}` : `registrou o status de ${disciplina(x)}`;
    },
  },
  "historico.limpar": { grupo: "Histórico", rotulo: "Registro removido", frase: (x) => `removeu o registro de ${disciplina(x)} do histórico` },
  "historico.importar_pdf": {
    grupo: "Histórico",
    rotulo: "Importação de PDF",
    frase: (x) => {
      const n = numero(x.depois?.aplicadas);
      return `importou o histórico de um aluno pelo PDF${n !== undefined ? ` (${plural(n, "disciplina", "disciplinas")})` : ""}`;
    },
  },
  "historico.importar_pdf_self": {
    grupo: "Histórico",
    rotulo: "Importação de PDF",
    frase: (x) => {
      const n = numero(x.depois?.aplicadas);
      return `importou o histórico pelo PDF${n !== undefined ? ` (${plural(n, "disciplina", "disciplinas")})` : ""}`;
    },
  },
  "historico.importar_historicos": {
    grupo: "Histórico",
    rotulo: "Históricos da UFU",
    frase: (x) => {
      const n = numero(x.depois?.gravadas);
      return `importou os históricos da UFU${n !== undefined ? ` (${plural(n, "disciplina gravada", "disciplinas gravadas")})` : ""}`;
    },
  },

  "planejamento.adicionar_oferta": { grupo: "Planejamento", rotulo: "Turma adicionada", frase: (x) => `adicionou ${x.nome ?? "uma turma"} à semana` },
  "planejamento.remover_oferta": { grupo: "Planejamento", rotulo: "Turma removida", frase: (x) => `removeu ${x.nome ?? "uma turma"} da semana` },
  "planejamento.trocar_turma": { grupo: "Planejamento", rotulo: "Turma trocada", frase: (x) => `trocou para ${x.nome ?? "outra turma"} na semana` },
  "planejamento.trocar_por_equivalente": {
    grupo: "Planejamento",
    rotulo: "Troca por equivalente",
    frase: (x) => `trocou por ${x.nome ?? "uma turma equivalente"} na semana`,
  },
  "planejamento.limpar": { grupo: "Planejamento", rotulo: "Semana limpa", frase: () => "limpou a semana" },

  "fila.entrar": { grupo: "Fila de espera", rotulo: "Entrada", frase: (x) => `entrou na fila de ${x.nome ?? "uma turma"}` },
  "fila.sair": { grupo: "Fila de espera", rotulo: "Saída", frase: (x) => `saiu da fila de ${x.nome ?? "uma turma"}` },
  "fila.sair_conta_desativada": {
    grupo: "Fila de espera",
    rotulo: "Saída ao excluir a conta",
    frase: (x) => `saiu da fila de ${x.nome ?? "uma turma"} ao excluir a conta`,
  },

  "perfil.atualizar": { grupo: "Perfil", rotulo: "Edição", frase: () => "atualizou o perfil" },
  "perfil.excluir": { grupo: "Perfil", rotulo: "Exclusão da conta", frase: () => "excluiu a própria conta" },
  "senha.definir": { grupo: "Perfil", rotulo: "Senha definida", frase: () => "definiu a própria senha" },
  "primeiros_passos.concluir": { grupo: "Perfil", rotulo: "Primeiros passos", frase: () => "concluiu os primeiros passos" },
  "primeiros_passos.pular": { grupo: "Perfil", rotulo: "Primeiros passos", frase: () => "pulou os primeiros passos" },
};

export const ORDEM_GRUPOS = [
  "Matriz",
  "Disciplina",
  "Pré-requisito",
  "Oferta",
  "Turma",
  "Equivalência",
  "Instituição externa",
  "Universidade",
  "Curso",
  "Coordenação",
  "Histórico",
  "Planejamento",
  "Fila de espera",
  "Perfil",
];

export function fraseDaAcao(acao: string, x: Objeto): string {
  return ACOES[acao]?.frase(x) ?? "fez uma alteração";
}

export interface OpcaoTipo {
  valor: string;
  rotulo: string;
}

export function opcoesDeTipo(presentes: Iterable<string>): Array<{ grupo: string; opcoes: OpcaoTipo[] }> {
  const porGrupo = new Map<string, OpcaoTipo[]>();
  for (const acao of new Set(presentes)) {
    const e = ACOES[acao];
    if (!e) continue;
    const lista = porGrupo.get(e.grupo) ?? [];
    lista.push({ valor: acao, rotulo: e.rotulo });
    porGrupo.set(e.grupo, lista);
  }
  return ORDEM_GRUPOS.filter((g) => porGrupo.has(g)).map((g) => ({
    grupo: g,
    opcoes: porGrupo.get(g)!.sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR")),
  }));
}
