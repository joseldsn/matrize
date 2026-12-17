import type { Status } from "@/components/ds/util";
import { marcaDoDocumento } from "@/lib/historico-derivacao";
import type { DisciplinaComProgresso, ProgressoDisciplina } from "@/modules/aluno/matriz-derivacao";

const STATUS_DO_PROGRESSO: Record<ProgressoDisciplina, Status> = {
  APROVADA: "aprovada",
  REPROVADA: "reprovada",
  CURSANDO: "cursando",
  LIBERADA: "pode-cursar",
  BLOQUEADA: "bloqueada",
  PENDENTE: "pendente",
};

export const statusDoProgresso = (p: ProgressoDisciplina): Status => STATUS_DO_PROGRESSO[p];

export function statusDaDisciplina(
  d: Pick<DisciplinaComProgresso, "progresso" | "registro" | "porEquivalencia">,
): Status {
  const marca = marcaDoDocumento(d.registro?.situacaoDocumento);
  if (d.progresso === "APROVADA" && (d.porEquivalencia || marca === "equivalencia"))
    return "por-equivalencia";
  if (d.progresso === "REPROVADA" && marca === "sem-aproveitamento") return "sem-aproveitamento";
  return statusDoProgresso(d.progresso);
}

export { rotuloPeriodo } from "@/modules/matrizes/visao";
export { hrefCom, trocarParametros } from "@/lib/parametros-url";
