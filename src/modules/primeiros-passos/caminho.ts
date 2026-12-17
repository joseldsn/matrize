export type EstadoPasso = "feito" | "atual" | "disponivel" | "bloqueado";

export interface AcaoPasso {
  rotulo: string;
  href: string;
}

export interface DefinicaoPasso {
  chave: string;
  titulo: string;
  curto?: string;
  texto: string;
  feito: boolean;
  obrigatorio?: boolean;
  bloqueio?: string | null;
  detalhe?: string;
  consequencia?: string;
  acoes: AcaoPasso[];
}

export interface Passo {
  numero: number;
  chave: string;
  titulo: string;
  curto?: string;
  texto: string;
  estado: EstadoPasso;
  obrigatorio: boolean;
  motivo?: string;
  detalhe?: string;
  consequencia?: string;
  acoes: AcaoPasso[];
}

export function montarCaminho(defs: readonly DefinicaoPasso[], motivoObrigatorio: string): Passo[] {
  const obrigatorioPendente = defs.some((d) => d.obrigatorio && !d.feito);
  let atualDefinido = false;
  return defs.map((d, i): Passo => {
    const base = {
      numero: i + 1,
      chave: d.chave,
      titulo: d.titulo,
      curto: d.curto,
      texto: d.texto,
      obrigatorio: Boolean(d.obrigatorio),
      detalhe: d.detalhe,
      consequencia: d.consequencia,
      acoes: d.acoes,
    };
    if (d.feito) return { ...base, estado: "feito" };
    if (obrigatorioPendente && !d.obrigatorio) return { ...base, estado: "bloqueado", motivo: motivoObrigatorio };
    if (d.bloqueio) return { ...base, estado: "bloqueado", motivo: d.bloqueio };
    const estado: EstadoPasso = atualDefinido ? "disponivel" : "atual";
    atualDefinido = true;
    return { ...base, estado };
  });
}

export type Fecho = "obrigatorio" | "concluir" | "pular";

export function fechoDoCaminho(passos: readonly Passo[], { pular = true }: { pular?: boolean } = {}): Fecho {
  if (passos.some((p) => p.obrigatorio && p.estado !== "feito")) return "obrigatorio";
  if (!pular || passos.every((p) => p.estado === "feito" || p.estado === "bloqueado")) return "concluir";
  return "pular";
}

export function passoInicial(passos: readonly Passo[]): number {
  const i = passos.findIndex((p) => p.estado !== "feito");
  return i === -1 ? passos.length - 1 : i;
}

export interface NavegacaoPasso {
  voltar: boolean;
  seguir: "continuar" | "concluir" | null;
  principal: boolean;
}

export function navegacaoDoPasso(
  passos: readonly Passo[],
  indice: number,
  { aberto, comFormulario }: { aberto: boolean; comFormulario: boolean },
): NavegacaoPasso {
  const p = passos[indice]!;
  const livre = p.estado === "atual" || p.estado === "disponivel";
  let seguir: NavegacaoPasso["seguir"] = "continuar";
  if (p.obrigatorio && p.estado !== "feito") seguir = null;
  else if (indice === passos.length - 1) {
    seguir = aberto && fechoDoCaminho(passos, { pular: false }) === "concluir" ? "concluir" : null;
  }
  return { voltar: indice > 0, seguir, principal: !(livre && (comFormulario || p.acoes.length > 0)) };
}

export function textoProgresso(passos: readonly Passo[]): string {
  const feitos = passos.filter((p) => p.estado === "feito").length;
  return `${feitos} de ${passos.length} ${passos.length === 1 ? "passo feito" : "passos feitos"}.`;
}
