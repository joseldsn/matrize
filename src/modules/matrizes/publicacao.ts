import { listaPorExtenso, plural } from "@/lib/contagem";

export interface DadosPublicacao {
  anoInicio: number;
  disciplinas: ReadonlyArray<{ ativa: boolean; periodoVisual: number; periodoRecomendado: number }>;
  outrasPublicadas: ReadonlyArray<{ nome: string; anoInicio: number }>;
  ciclo: string[] | null;
}

export interface ResumoPublicacao {
  ativas: number;
  inativas: number;
  sincronizar: number;
  viraPadrao: boolean;
  recusa: string | null;
  consequencias: string[];
  aviso: string | null;
}

export function resumirPublicacao(d: DadosPublicacao): ResumoPublicacao {
  const ativas = d.disciplinas.filter((x) => x.ativa).length;
  const inativas = d.disciplinas.length - ativas;
  const sincronizar = d.disciplinas.filter((x) => x.periodoVisual !== x.periodoRecomendado).length;
  const padraoAtual = [...d.outrasPublicadas].sort((a, b) => b.anoInicio - a.anoInicio)[0] ?? null;
  const viraPadrao = !padraoAtual || d.anoInicio > padraoAtual.anoInicio;

  const consequencias = ["alunos que a escolherem no perfil passam a vê‑la"];
  if (!padraoAtual) consequencias.push("por ser a única publicada do curso, vira a padrão de quem não escolheu matriz");
  else if (viraPadrao)
    consequencias.push(
      `por ter o maior ano de início do curso, vira a padrão de quem não escolheu matriz (${padraoAtual.nome} continua publicada)`,
    );
  else
    consequencias.push(
      `${padraoAtual.nome} continua a padrão de quem não escolheu matriz, por ter o maior ano de início do curso`,
    );
  consequencias.push("código, carga, tipo e pré-requisitos ficam bloqueados");
  consequencias.push("para mudar a estrutura depois, crie uma nova versão");
  if (sincronizar > 0) {
    consequencias.push(
      sincronizar === 1
        ? "1 disciplina terá o período recomendado atualizado para o período do quadro"
        : `${plural(sincronizar, "disciplina", "disciplinas")} terão o período recomendado atualizado para o período do quadro`,
    );
  }
  consequencias.push(
    `${plural(ativas, "disciplina ativa", "disciplinas ativas")}${
      inativas > 0
        ? `; ${plural(inativas, "inativa fica", "inativas ficam")} fora da vista dos alunos`
        : ""
    }`,
  );

  const aviso = d.ciclo && d.ciclo.length
    ? `Há um ciclo de pré-requisitos entre ${listaPorExtenso([...new Set(d.ciclo)])}. Nenhuma delas fica liberada para os alunos enquanto o ciclo existir.`
    : null;

  return {
    ativas,
    inativas,
    sincronizar,
    viraPadrao,
    recusa: ativas === 0 ? "Adicione ao menos uma disciplina ativa antes de publicar." : null,
    consequencias,
    aviso,
  };
}
