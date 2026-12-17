import { normalizarBusca } from "@/lib/busca";

export type StatusVinculo = "todas" | "ativas" | "inativas";

export interface CursoDoGrupo {
  id: string;
  nome: string;
  universidade: string;
  ativo: boolean;
}

export interface VinculoDoGrupo {
  id: string;
  cursoId: string;
  pessoa: string;
  email: string;
  ativa: boolean;
  criadoEm: Date;
}

export interface GrupoCoordenacao {
  curso: CursoDoGrupo;
  vinculos: VinculoDoGrupo[];
  total: number;
  semCoordenacaoAtiva: boolean;
}

export interface FiltroCoordenacoes {
  status: StatusVinculo;
  busca?: string;
  cursoId?: string;
}

export function agruparCoordenacoes(
  cursos: CursoDoGrupo[],
  vinculos: VinculoDoGrupo[],
  filtro: FiltroCoordenacoes,
): { grupos: GrupoCoordenacao[]; contagem: Record<StatusVinculo, number> } {
  const busca = filtro.busca ? normalizarBusca(filtro.busca) : "";
  const doCurso = new Map<string, VinculoDoGrupo[]>();
  for (const v of vinculos) doCurso.set(v.cursoId, [...(doCurso.get(v.cursoId) ?? []), v]);

  const contagem: Record<StatusVinculo, number> = { todas: 0, ativas: 0, inativas: 0 };
  const grupos: GrupoCoordenacao[] = [];
  const ordenados = [...cursos].sort(
    (a, b) => a.nome.localeCompare(b.nome, "pt-BR") || a.universidade.localeCompare(b.universidade, "pt-BR"),
  );

  for (const curso of ordenados) {
    if (filtro.cursoId && curso.id !== filtro.cursoId) continue;
    const todos = doCurso.get(curso.id) ?? [];
    const semCoordenacaoAtiva = curso.ativo && !todos.some((v) => v.ativa);
    if (todos.length === 0 && !semCoordenacaoAtiva) continue;

    const cursoCasa = !busca || normalizarBusca(`${curso.nome} ${curso.universidade}`).includes(busca);
    const pelaBusca = cursoCasa ? todos : todos.filter((v) => normalizarBusca(`${v.pessoa} ${v.email}`).includes(busca));
    if (!cursoCasa && pelaBusca.length === 0) continue;

    contagem.todas += pelaBusca.length;
    contagem.ativas += pelaBusca.filter((v) => v.ativa).length;
    contagem.inativas += pelaBusca.filter((v) => !v.ativa).length;

    const visiveis = pelaBusca
      .filter((v) => filtro.status === "todas" || (filtro.status === "ativas" ? v.ativa : !v.ativa))
      .sort((a, b) => Number(b.ativa) - Number(a.ativa) || a.pessoa.localeCompare(b.pessoa, "pt-BR"));
    const mostraAviso = semCoordenacaoAtiva && filtro.status !== "ativas";
    if (visiveis.length === 0 && !mostraAviso) continue;

    grupos.push({ curso, vinculos: visiveis, total: todos.length, semCoordenacaoAtiva });
  }
  return { grupos, contagem };
}
