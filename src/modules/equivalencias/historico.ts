import { diaLocal, horaLocal } from "@/lib/datas";
import { agruparPorDia, comoValores, mudancasDoRegistro, type GrupoTempo, type ItemTempo } from "@/modules/auditoria/descricao";

export interface RegistroDaAnalise {
  id: string;
  acao: string;
  usuarioId: string;
  valorAnterior: unknown;
  valorNovo: unknown;
  criadoEm: Date;
  usuario: { nome: string };
}

function statusEm(valores: unknown): string | null {
  const s = comoValores(valores)?.status;
  return typeof s === "string" ? s : null;
}

function quemFez(r: Pick<RegistroDaAnalise, "usuarioId" | "usuario">, voce?: string): string {
  return voce && r.usuarioId === voce ? "você" : r.usuario.nome;
}

function reabriuNaEdicao(r: Pick<RegistroDaAnalise, "valorAnterior" | "valorNovo">): boolean {
  const antes = statusEm(r.valorAnterior);
  return Boolean(antes && antes !== "EM_ANALISE" && statusEm(r.valorNovo) === "EM_ANALISE");
}

export function fraseDoHistorico(r: RegistroDaAnalise, voce?: string): string {
  const por = `por ${quemFez(r, voce)}`;
  switch (r.acao) {
    case "equivalencia.criar":
      return `criada ${statusEm(r.valorNovo) === "APROVADA" ? "já aprovada" : "em análise"} ${por}`;
    case "equivalencia.atualizar":
      return reabriuNaEdicao(r) ? `editada ${por}; a análise voltou para Em análise` : `editada ${por}`;
    case "equivalencia.aprovar":
      return `aprovada ${por}`;
    case "equivalencia.rejeitar":
      return `rejeitada ${por}`;
    case "equivalencia.reabrir":
      return `análise reaberta ${por}`;
    case "equivalencia.inativar":
      return `inativada ${por}`;
    case "equivalencia.reativar":
      return `reativada ${por}`;
    default:
      return `alterada ${por}`;
  }
}

export function historicoDaAnalise(registros: readonly RegistroDaAnalise[], hoje: string, voce?: string): GrupoTempo[] {
  const itens: ItemTempo[] = registros.map((r) => ({
    id: r.id,
    dia: diaLocal(r.criadoEm),
    hora: horaLocal(r.criadoEm),
    quem: r.usuario.nome,
    frase: fraseDoHistorico(r, voce),
    mudancas: mudancasDoRegistro(comoValores(r.valorAnterior), comoValores(r.valorNovo)),
  }));
  return agruparPorDia(itens, hoje);
}

export function quemDecidiu(registros: readonly RegistroDaAnalise[], voce?: string): string | null {
  const decisao = registros.find(
    (r) =>
      r.acao === "equivalencia.aprovar" ||
      r.acao === "equivalencia.rejeitar" ||
      (r.acao === "equivalencia.criar" && statusEm(r.valorNovo) === "APROVADA"),
  );
  return decisao ? quemFez(decisao, voce) : null;
}
