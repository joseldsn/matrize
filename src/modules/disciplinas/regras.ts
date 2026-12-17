import type { StatusMatriz, TipoDisciplina, TipoPreRequisito } from "@prisma/client";

export type CampoDisciplina =
  | "codigo"
  | "nome"
  | "cargaHoraria"
  | "divisaoCarga"
  | "periodo"
  | "tipo"
  | "cor"
  | "ementa"
  | "preRequisitos";

const TODOS: readonly CampoDisciplina[] = [
  "codigo",
  "nome",
  "cargaHoraria",
  "divisaoCarga",
  "periodo",
  "tipo",
  "cor",
  "ementa",
  "preRequisitos",
];
const DA_PUBLICADA: readonly CampoDisciplina[] = ["nome", "divisaoCarga", "periodo", "cor", "ementa"];

export const MOTIVO_BLOQUEIO_PUBLICADA = "Bloqueado em matriz publicada";

export interface RegrasDisciplina {
  editar: boolean;
  editaveis: readonly CampoDisciplina[];
  motivoBloqueio: string | null;
  criar: boolean;
  excluir: boolean;
  ativar: boolean;
  mover: boolean;
  inserirPeriodo: boolean;
}

export function regrasDaDisciplina(status: StatusMatriz): RegrasDisciplina {
  if (status === "RASCUNHO") {
    return {
      editar: true,
      editaveis: TODOS,
      motivoBloqueio: null,
      criar: true,
      excluir: true,
      ativar: true,
      mover: true,
      inserirPeriodo: true,
    };
  }
  if (status === "PUBLICADA") {
    return {
      editar: true,
      editaveis: DA_PUBLICADA,
      motivoBloqueio: MOTIVO_BLOQUEIO_PUBLICADA,
      criar: false,
      excluir: false,
      ativar: false,
      mover: false,
      inserirPeriodo: false,
    };
  }
  return {
    editar: false,
    editaveis: [],
    motivoBloqueio: "Matriz arquivada é somente leitura.",
    criar: false,
    excluir: false,
    ativar: false,
    mover: false,
    inserirPeriodo: false,
  };
}

export const SEM_EDICAO: RegrasDisciplina = {
  editar: false,
  editaveis: [],
  motivoBloqueio: null,
  criar: false,
  excluir: false,
  ativar: false,
  mover: false,
  inserirPeriodo: false,
};

export function podeEditarCampo(status: StatusMatriz, campo: CampoDisciplina): boolean {
  return regrasDaDisciplina(status).editaveis.includes(campo);
}

export const RECUSA_DISCIPLINA = {
  criar: "Só é possível adicionar disciplinas em matrizes em rascunho.",
  excluir: "Disciplinas só podem ser excluídas em matrizes em rascunho.",
  ativar: "Disciplinas só podem ser desativadas ou reativadas em matrizes em rascunho.",
  mover: "O quadro só pode ser reorganizado em matrizes em rascunho.",
  preRequisitos: "Pré-requisitos só mudam em matrizes em rascunho. Para mudar a estrutura, crie uma nova versão da matriz.",
  inserirPeriodo: "Períodos só podem ser inseridos em matrizes em rascunho.",
  arquivada: "Matriz arquivada é somente leitura.",
  estrutura:
    "Em matriz publicada, só nome, período, cor, ementa e a divisão entre teórica e prática podem mudar. Para mudar código, carga horária ou tipo, crie uma nova versão da matriz.",
} as const;

export interface ValoresDisciplina {
  codigo: string;
  nome: string;
  cargaHoraria: number;
  chTeorica?: number | null;
  chPratica?: number | null;
  periodo: number;
  tipo: TipoDisciplina;
  cor: string | null;
  ementa?: string | null;
}

export function alteracoesProibidas(
  status: StatusMatriz,
  antes: ValoresDisciplina,
  depois: ValoresDisciplina,
): CampoDisciplina[] {
  const editaveis = regrasDaDisciplina(status).editaveis;
  const mudou: Record<Exclude<CampoDisciplina, "preRequisitos">, boolean> = {
    codigo: antes.codigo.trim().toUpperCase() !== depois.codigo.trim().toUpperCase(),
    nome: antes.nome.trim() !== depois.nome.trim(),
    cargaHoraria: antes.cargaHoraria !== depois.cargaHoraria,
    divisaoCarga:
      (depois.chTeorica !== undefined && (antes.chTeorica ?? null) !== depois.chTeorica) ||
      (depois.chPratica !== undefined && (antes.chPratica ?? null) !== depois.chPratica),
    periodo: antes.periodo !== depois.periodo,
    tipo: antes.tipo !== depois.tipo,
    cor: (antes.cor ?? null) !== (depois.cor ?? null),
    ementa: depois.ementa !== undefined && (antes.ementa ?? null) !== (depois.ementa ?? null),
  };
  return (Object.keys(mudou) as Array<keyof typeof mudou>).filter((c) => mudou[c] && !editaveis.includes(c));
}

export interface PreRequisitoDaFolha {
  origemId: string;
  tipo: TipoPreRequisito;
}

export interface DiferencaPreRequisitos {
  criar: PreRequisitoDaFolha[];
  remover: PreRequisitoDaFolha[];
  alterar: Array<{ origemId: string; de: TipoPreRequisito; para: TipoPreRequisito }>;
}

export function diferencaPreRequisitos(
  atuais: readonly PreRequisitoDaFolha[],
  novos: readonly PreRequisitoDaFolha[],
): DiferencaPreRequisitos {
  const antes = new Map(atuais.map((p) => [p.origemId, p.tipo]));
  const depois = new Map(novos.map((p) => [p.origemId, p.tipo]));
  const r: DiferencaPreRequisitos = { criar: [], remover: [], alterar: [] };
  for (const [origemId, tipo] of depois) {
    const tinha = antes.get(origemId);
    if (!tinha) r.criar.push({ origemId, tipo });
    else if (tinha !== tipo) r.alterar.push({ origemId, de: tinha, para: tipo });
  }
  for (const [origemId, tipo] of antes) if (!depois.has(origemId)) r.remover.push({ origemId, tipo });
  return r;
}

export const temDiferenca = (d: DiferencaPreRequisitos) =>
  d.criar.length + d.remover.length + d.alterar.length > 0;
