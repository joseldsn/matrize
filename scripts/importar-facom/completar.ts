export interface DisciplinaNoBanco {
  id: string;
  codigo: string;
  nome: string;
  periodoRecomendado: number;
  periodoVisual: number;
  ordemVisual: number;
  cargaHoraria: number;
  tipo: string;
}

export interface ItemDaGrade {
  codigo: string;
  codigosAnteriores: readonly string[];
  nome: string;
  periodo: number;
  cargaHoraria: number;
  tipo: string;
}

export interface ArestaPorCodigo {
  origem: string;
  destino: string;
}

export interface PosicaoNoQuadro {
  periodoVisual: number;
  ordemVisual: number;
}

export interface PlanoCompletacao {
  renomear: Array<{ id: string; de: string; para: string }>;
  criar: string[];
  posicao: Map<string, PosicaoNoQuadro>;
  reposicionar: Array<{ id: string; codigo: string } & PosicaoNoQuadro>;
  criarArestas: ArestaPorCodigo[];
  avisos: string[];
}

export function planejarCompletacao(
  banco: readonly DisciplinaNoBanco[],
  itens: readonly ItemDaGrade[],
  arestasDaGrade: readonly ArestaPorCodigo[],
  arestasNoBanco: readonly ArestaPorCodigo[],
): PlanoCompletacao {
  const plano: PlanoCompletacao = {
    renomear: [],
    criar: [],
    posicao: new Map(),
    reposicionar: [],
    criarArestas: [],
    avisos: [],
  };
  const porCodigo = new Map(banco.map((d) => [d.codigo.toUpperCase(), d]));
  const casadas = new Set<string>();
  const codigoAtual = new Map<string, string>();

  const ordemPorColuna = new Map<number, number>();
  for (const item of itens) {
    const ordemVisual = (ordemPorColuna.get(item.periodo) ?? -1) + 1;
    ordemPorColuna.set(item.periodo, ordemVisual);
    plano.posicao.set(item.codigo, { periodoVisual: item.periodo, ordemVisual });
  }

  for (const item of itens) {
    let existente = porCodigo.get(item.codigo);
    if (!existente) {
      const anteriores = item.codigosAnteriores
        .map((c) => porCodigo.get(c.toUpperCase()))
        .filter((d): d is DisciplinaNoBanco => d !== undefined);
      if (anteriores.length > 1) {
        anteriores.forEach((d) => casadas.add(d.id));
        plano.avisos.push(
          `${item.codigo}: mais de um código anterior no banco (${anteriores.map((d) => d.codigo).join(", ")}); nada trocado nem criado.`,
        );
        continue;
      }
      existente = anteriores[0];
      if (existente) {
        plano.renomear.push({ id: existente.id, de: existente.codigo, para: item.codigo });
        codigoAtual.set(existente.codigo.toUpperCase(), item.codigo);
      }
    }
    if (!existente) {
      plano.criar.push(item.codigo);
      continue;
    }
    casadas.add(existente.id);
    const diferencas = [
      existente.nome !== item.nome ? `nome "${existente.nome}" (grade: "${item.nome}")` : null,
      existente.periodoRecomendado !== item.periodo
        ? `período ${existente.periodoRecomendado} (grade: ${item.periodo})`
        : null,
      existente.cargaHoraria !== item.cargaHoraria ? `${existente.cargaHoraria} h (grade: ${item.cargaHoraria} h)` : null,
      existente.tipo !== item.tipo ? `${existente.tipo} (grade: ${item.tipo})` : null,
    ].filter((d): d is string => d !== null);
    if (diferencas.length) {
      plano.avisos.push(`${item.codigo}: estrutura diferente da grade, mantida: ${diferencas.join("; ")}.`);
    }
    const posicao = plano.posicao.get(item.codigo)!;
    if (existente.periodoVisual !== posicao.periodoVisual || existente.ordemVisual !== posicao.ordemVisual) {
      plano.reposicionar.push({ id: existente.id, codigo: item.codigo, ...posicao });
    }
  }
  for (const d of banco) {
    if (!casadas.has(d.id)) plano.avisos.push(`${d.codigo}: só existe no banco; mantida.`);
  }

  const atual = (c: string) => codigoAtual.get(c.toUpperCase()) ?? c.toUpperCase();
  const noBanco = new Set(arestasNoBanco.map((a) => `${atual(a.origem)}->${atual(a.destino)}`));
  const criadas = new Set(plano.criar);
  const naGrade = new Set<string>();
  for (const a of arestasDaGrade) {
    const chave = `${a.origem}->${a.destino}`;
    naGrade.add(chave);
    if (noBanco.has(chave)) continue;
    if (criadas.has(a.origem) || criadas.has(a.destino)) plano.criarArestas.push(a);
    else plano.avisos.push(`${chave}: pré-requisito da grade ausente entre disciplinas já publicadas; não adicionado.`);
  }
  const foraDaGrade = [...noBanco].filter((c) => !naGrade.has(c));
  if (foraDaGrade.length) {
    plano.avisos.push(
      `${foraDaGrade.length} pré-requisito(s) no banco fora da grade (mantidos): ${foraDaGrade.slice(0, 5).join(", ")}${foraDaGrade.length > 5 ? "…" : ""}`,
    );
  }
  return plano;
}

export interface RefEquivalencia {
  grade: string;
  codigo: string;
}

export function chavesAnteriores<T extends { origem: RefEquivalencia[]; equivalentes: RefEquivalencia[] }>(
  item: T,
  anterioresDe: (ref: RefEquivalencia) => readonly string[],
  chave: (item: T) => string,
): string[] {
  const variantes = (refs: readonly RefEquivalencia[]) =>
    refs.reduce<RefEquivalencia[][]>(
      (parciais, ref) =>
        parciais.flatMap((p) => [ref.codigo, ...anterioresDe(ref)].map((codigo) => [...p, { ...ref, codigo }])),
      [[]],
    );
  const atual = chave(item);
  const chaves = new Set<string>();
  for (const origem of variantes(item.origem)) {
    for (const equivalentes of variantes(item.equivalentes)) {
      const c = chave({ ...item, origem, equivalentes });
      if (c !== atual) chaves.add(c);
    }
  }
  return [...chaves];
}
