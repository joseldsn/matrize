import type { NomeIcone } from "@/components/ds/icones";
import { plural } from "@/lib/contagem";

export function lerPeriodoCursado(texto: string | null | undefined): { ano: number; semestre: number } | null {
  const m = /^\s*(\d{4})\s*[/.-]\s*0?(\d)\s*$/.exec(texto ?? "");
  if (!m) return null;
  return { ano: Number(m[1]), semestre: Number(m[2]) };
}

export function cursandoComPeriodoEncerrado(
  registros: readonly { status: string; periodoCursado: string | null }[],
  arquivados: readonly { ano: number; semestre: number }[],
): number {
  const chaves = new Set(arquivados.map((p) => `${p.ano}/${p.semestre}`));
  return registros.filter((r) => {
    if (r.status !== "CURSANDO") return false;
    const p = lerPeriodoCursado(r.periodoCursado);
    return p !== null && chaves.has(`${p.ano}/${p.semestre}`);
  }).length;
}

export interface SituacaoDoAluno {
  temMatriz: boolean;
  registros: number;
  periodo: { id: string; nome: string } | null;
  turmasNaSemana: number;
  conflitos: number;
  cursandoParaRegistrar: number;
  podeCursarComOferta: number;
}

export interface ProximoPasso {
  chave: "conflitos" | "registrar-historico" | "montar-semana" | "ver-turmas" | "registrar-resultado";
  texto: string;
  meta?: string;
  href: string;
  icone: NomeIcone;
  tom?: "perigo";
}

export function proximosPassos(s: SituacaoDoAluno): ProximoPasso[] {
  const passos: ProximoPasso[] = [];
  const nomePeriodo = s.periodo ? s.periodo.nome : "";
  if (s.periodo && s.conflitos > 0) {
    passos.push({
      chave: "conflitos",
      texto: `${plural(s.conflitos, "conflito", "conflitos")} na sua semana de ${nomePeriodo}`,
      href: `/aluno/planejador?semana=${s.periodo.id}&conflitos=1`,
      icone: "triangle-exclamation",
      tom: "perigo",
    });
  }
  if (s.temMatriz && s.registros === 0) {
    passos.push({
      chave: "registrar-historico",
      texto: "Registre o que você já cursou",
      meta: "Importe o histórico em PDF ou marque na matriz.",
      href: "/aluno/matriz/importar",
      icone: "file-arrow-up",
    });
  }
  if (s.periodo && s.turmasNaSemana === 0) {
    passos.push({
      chave: "montar-semana",
      texto: `Monte sua semana de ${nomePeriodo}`,
      href: `/aluno/horarios?periodo=${s.periodo.id}`,
      icone: "calendar-days",
    });
  }
  if (s.periodo && s.podeCursarComOferta > 0) {
    passos.push({
      chave: "ver-turmas",
      texto: "Veja as turmas que você pode cursar",
      meta:
        s.podeCursarComOferta === 1
          ? `1 obrigatória com turma em ${nomePeriodo}.`
          : `${s.podeCursarComOferta} obrigatórias com turma em ${nomePeriodo}.`,
      href: `/aluno/horarios?periodo=${s.periodo.id}`,
      icone: "lock-open",
    });
  }
  if (s.cursandoParaRegistrar > 0) {
    passos.push({
      chave: "registrar-resultado",
      texto: `Registre o resultado de ${plural(s.cursandoParaRegistrar, "disciplina cursando", "disciplinas cursando")}`,
      href: "/aluno/matriz?status=cursando",
      icone: "clock",
    });
  }
  return passos;
}
