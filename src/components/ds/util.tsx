import type { ReactNode } from "react";

import type { CorDs } from "@/lib/cor-disciplina";

import type { NomeIcone } from "./icones";

export type { CorDs };

export const cx = (...a: Array<string | false | null | undefined>) => a.filter(Boolean).join(" ");

export type Tom = "sucesso" | "atencao" | "perigo" | "info" | "neutro" | "acento";

export type Relacao = "obrigatorio" | "recomendado" | "corequisito";

export type Status =
  | "aprovada" | "aprovado" | "cursando" | "pode-cursar" | "bloqueada" | "pendente" | "reprovada"
  | "conflito" | "rascunho" | "publicada" | "publicado" | "arquivada" | "arquivado" | "em-analise"
  | "rejeitada" | "inativa" | "inativo" | "ativa" | "ativo" | "na-sua-semana" | "por-equivalencia"
  | "sem-aproveitamento";

export interface DefinicaoStatus {
  rotulo: string;
  icone: NomeIcone;
  tom: Tom;
  /** Selo de contexto, como "Na sua semana", lido sem o prefixo "Status:" pelo leitor de tela. */
  contexto?: boolean;
}

export const STATUS: Record<Status, DefinicaoStatus> = {
  aprovada: { rotulo: "Aprovada", icone: "circle-check", tom: "sucesso" },
  aprovado: { rotulo: "Aprovado", icone: "circle-check", tom: "sucesso" },
  cursando: { rotulo: "Cursando", icone: "clock", tom: "info" },
  "pode-cursar": { rotulo: "Pode cursar", icone: "lock-open", tom: "acento" },
  bloqueada: { rotulo: "Bloqueada", icone: "lock", tom: "neutro" },
  pendente: { rotulo: "Pendente", icone: "circle", tom: "neutro" },
  reprovada: { rotulo: "Reprovada", icone: "circle-xmark", tom: "perigo" },
  conflito: { rotulo: "Conflito", icone: "triangle-exclamation", tom: "perigo" },
  rascunho: { rotulo: "Rascunho", icone: "pencil", tom: "atencao" },
  publicada: { rotulo: "Publicada", icone: "circle-check", tom: "sucesso" },
  publicado: { rotulo: "Publicado", icone: "circle-check", tom: "sucesso" },
  arquivada: { rotulo: "Arquivada", icone: "box-archive", tom: "neutro" },
  arquivado: { rotulo: "Arquivado", icone: "box-archive", tom: "neutro" },
  "em-analise": { rotulo: "Em análise", icone: "hourglass-half", tom: "atencao" },
  rejeitada: { rotulo: "Rejeitada", icone: "circle-xmark", tom: "perigo" },
  inativa: { rotulo: "Inativa", icone: "ban", tom: "neutro" },
  inativo: { rotulo: "Inativo", icone: "ban", tom: "neutro" },
  ativa: { rotulo: "Ativa", icone: "circle-check", tom: "sucesso" },
  ativo: { rotulo: "Ativo", icone: "circle-check", tom: "sucesso" },
  "na-sua-semana": { rotulo: "Na sua semana", icone: "calendar-check", tom: "neutro", contexto: true },
  "por-equivalencia": { rotulo: "Por equivalência", icone: "arrow-right-arrow-left", tom: "sucesso" },
  "sem-aproveitamento": { rotulo: "Sem aproveitamento", icone: "circle-xmark", tom: "perigo" },
};

export type SituacaoImportacao =
  | "encontrada" | "divergente" | "fora-da-matriz" | "sem-horario" | "com-equivalencia" | "nova";

export const SITUACAO_IMPORTACAO: Record<SituacaoImportacao, { rotulo: string; icone: NomeIcone; tom: Tom }> = {
  encontrada: { rotulo: "Encontrada", icone: "circle-check", tom: "sucesso" },
  divergente: { rotulo: "Com divergência", icone: "triangle-exclamation", tom: "atencao" },
  "fora-da-matriz": { rotulo: "Fora da matriz", icone: "circle-question", tom: "neutro" },
  "sem-horario": { rotulo: "Sem horário", icone: "clock", tom: "neutro" },
  "com-equivalencia": { rotulo: "Com equivalência", icone: "arrow-right-arrow-left", tom: "info" },
  nova: { rotulo: "Nova", icone: "circle-plus", tom: "info" },
};

export const RELACAO: Record<Relacao, string> = {
  obrigatorio: "obrigatório",
  recomendado: "recomendado",
  corequisito: "co-requisito",
};

export type Dia = "Seg" | "Ter" | "Qua" | "Qui" | "Sex" | "Sáb";
export const DIAS: Dia[] = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const DIAS_LONGOS: Record<Dia, string> = {
  Seg: "Segunda", Ter: "Terça", Qua: "Quarta", Qui: "Quinta", Sex: "Sexta", Sáb: "Sábado",
};

export const horas = (v: number | string | null | undefined) =>
  v === undefined || v === null || v === "" ? null : `${typeof v === "number" ? v.toLocaleString("pt-BR") : v} h`;

export const numero = (v: number) => v.toLocaleString("pt-BR");

export function SemQuebra({ children }: { children: ReactNode }) {
  if (typeof children !== "string") return <>{children}</>;
  const partes = children.split(/(\d{1,2}:\d{2}–\d{1,2}:\d{2})/);
  return (
    <>
      {partes.map((p, i) =>
        i % 2 ? (
          <span key={i} className="mz-nowrap">
            {p}
          </span>
        ) : (
          p
        ),
      )}
    </>
  );
}

export const minutos = (hhmm: string) => {
  const [hh, mm] = String(hhmm).split(":").map((x) => parseInt(x, 10));
  return (hh || 0) * 60 + (mm || 0);
};

export const formatarHora = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export function horasDaGrade(
  blocos: ReadonlyArray<{ inicio: string; fim: string }>,
  padrao: { inicio: string; fim: string } = { inicio: "07:00", fim: "23:00" },
): { inicio: string; fim: string } {
  if (!blocos.length) return padrao;
  const primeira = Math.min(...blocos.map((b) => minutos(b.inicio)));
  const ultima = Math.max(...blocos.map((b) => minutos(b.fim)));
  return {
    inicio: formatarHora(Math.floor(primeira / 60) * 60),
    fim: formatarHora(Math.min(Math.ceil(ultima / 60) * 60, 24 * 60)),
  };
}
