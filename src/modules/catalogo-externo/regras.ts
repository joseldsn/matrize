export interface DadosAcademicos {
  codigo: string | null;
  cargaHoraria: number;
  ementa: string | null;
}

export type DecisaoDaTrava = "livre" | "completa-codigo" | "exige-confirmacao" | "travada";

const vazio = (v: string | null | undefined) => !v || !v.trim();

/** Compara a ementa sem a diferença de quebra de linha, porque o formulário envia CRLF e o banco pode guardar LF. */
const ementaNormalizada = (v: string | null | undefined) => v?.replace(/\r\n?/g, "\n").trim() || null;

export function decidirTravaDaExterna(
  atual: DadosAcademicos,
  novo: DadosAcademicos,
  opcoes: { temAnaliseDecidida: boolean; confirmouCompletarCodigo: boolean },
): DecisaoDaTrava {
  const mudouCodigo = (novo.codigo ?? "") !== (atual.codigo ?? "");
  const mudouCarga = novo.cargaHoraria !== atual.cargaHoraria;
  const mudouEmenta = ementaNormalizada(novo.ementa) !== ementaNormalizada(atual.ementa);
  if (!mudouCodigo && !mudouCarga && !mudouEmenta) return "livre";
  if (!opcoes.temAnaliseDecidida) return "livre";
  const soCompletaCodigo = mudouCodigo && vazio(atual.codigo) && !vazio(novo.codigo) && !mudouCarga && !mudouEmenta;
  if (!soCompletaCodigo) return "travada";
  return opcoes.confirmouCompletarCodigo ? "completa-codigo" : "exige-confirmacao";
}
