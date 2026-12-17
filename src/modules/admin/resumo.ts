import { plural, resumoAtivos } from "@/lib/contagem";

export interface TotaisAdmin {
  universidades: { ativas: number; inativas: number };
  cursos: { ativos: number; inativos: number };
  coordenacoes: { ativas: number; inativas: number };
}

export interface ContagensPendencias {
  cursosSemCoordenacao: number;
  vinculosInativos: number;
}

export interface Pendencia {
  chave: "sem-coordenacao" | "vinculos-inativos";
  texto: string;
  href: string;
}

export function pendenciasAdmin(c: ContagensPendencias): Pendencia[] {
  const lista: Pendencia[] = [];
  if (c.cursosSemCoordenacao > 0) {
    lista.push({
      chave: "sem-coordenacao",
      texto: `${plural(c.cursosSemCoordenacao, "curso ativo", "cursos ativos")} sem coordenação ativa`,
      href: "/admin/coordenacoes?status=inativas",
    });
  }
  if (c.vinculosInativos > 0) {
    lista.push({
      chave: "vinculos-inativos",
      texto: `${plural(c.vinculosInativos, "vínculo de coordenação inativo", "vínculos de coordenação inativos")}`,
      href: "/admin/coordenacoes?status=inativas",
    });
  }
  return lista;
}

export function metasDosTotais(t: TotaisAdmin) {
  return {
    universidades: resumoAtivos(t.universidades.ativas, t.universidades.inativas, "f"),
    cursos: resumoAtivos(t.cursos.ativos, t.cursos.inativos, "m"),
    coordenacoes: resumoAtivos(t.coordenacoes.ativas, t.coordenacoes.inativas, "f"),
  };
}
