export type SituacaoTentativa = "APROVADA" | "REPROVADA" | "CURSANDO" | "OUTRA";

export interface Tentativa {
  periodo: string;
  codigo: string;
  nome: string;
  situacaoLida: string;
  situacao: SituacaoTentativa;
  cargaHoraria: number | null;
  nota: number | null;
  faltas: number | null;
  aulas: number | null;
  origem: string | null;
}

export interface CabecalhoHistorico {
  matricula: string | null;
  nome: string | null;
  curso: { codigo: string; nome: string } | null;
  curriculo: string | null;
  ingresso: { ano: number; semestre: number } | null;
  emitidoEm: string | null;
  cra: number | null;
  mga: number | null;
}

export interface IndicesPeriodo {
  periodo: string;
  cra: number | null;
  mga: number | null;
  cargaHoraria: number | null;
}

export interface HistoricoValidavel extends CabecalhoHistorico {
  tipo: "validavel";
  validoAte: string | null;
  situacaoAluno: string | null;
  cargaHoraria: { exigida: number | null; integralizada: number | null } | null;
  periodos: IndicesPeriodo[];
  tentativas: Tentativa[];
}

export interface SemestreVisual {
  periodo: string;
  codigos: string[];
  cra: number | null;
  mga: number | null;
}

export interface HistoricoVisual extends CabecalhoHistorico {
  tipo: "visual";
  semestres: SemestreVisual[];
}
