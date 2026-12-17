export interface FiltrosDaAuditoria {
  tipo?: string;
  de?: string;
  ate?: string;
  pessoa?: string;
  curso?: string;
}

export interface OpcoesDosChips {
  tipos: Array<{ grupo: string; opcoes: Array<{ valor: string; rotulo: string }> }>;
  pessoas?: Array<{ valor: string; rotulo: string; curto?: string }>;
  cursos?: Array<{ valor: string; rotulo: string }>;
}

export interface FiltroAplicado {
  chave: string;
  rotulo: string;
  remover: Array<keyof FiltrosDaAuditoria>;
}

const DIA = /^(\d{4})-(\d{2})-(\d{2})$/;

function dataBr(dia: string): string {
  const m = DIA.exec(dia);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : dia;
}

export function rotuloDoIntervalo(de: string | undefined, ate: string | undefined, hoje: string): string | null {
  if (de && ate) {
    if (de === ate) return de === hoje ? "Hoje" : `Em ${dataBr(de)}`;
    return `${dataBr(de)} a ${dataBr(ate)}`;
  }
  if (de) return `Desde ${dataBr(de)}`;
  if (ate) return `Até ${dataBr(ate)}`;
  return null;
}

export function filtrosAplicados(f: FiltrosDaAuditoria, opcoes: OpcoesDosChips, hoje: string): FiltroAplicado[] {
  const chips: FiltroAplicado[] = [];
  if (f.tipo) {
    const grupo = opcoes.tipos.find((g) => g.opcoes.some((o) => o.valor === f.tipo));
    const opcao = grupo?.opcoes.find((o) => o.valor === f.tipo);
    chips.push({ chave: "tipo", rotulo: grupo && opcao ? `${grupo.grupo}: ${opcao.rotulo}` : "Tipo de ação", remover: ["tipo"] });
  }
  const intervalo = rotuloDoIntervalo(f.de, f.ate, hoje);
  if (intervalo) chips.push({ chave: "datas", rotulo: intervalo, remover: ["de", "ate"] });
  if (f.pessoa) {
    const p = opcoes.pessoas?.find((o) => o.valor === f.pessoa);
    chips.push({ chave: "pessoa", rotulo: p ? (p.curto ?? p.rotulo) : "Pessoa", remover: ["pessoa"] });
  }
  if (f.curso) {
    const c = opcoes.cursos?.find((o) => o.valor === f.curso);
    chips.push({ chave: "curso", rotulo: c?.rotulo ?? "Curso", remover: ["curso"] });
  }
  return chips;
}
