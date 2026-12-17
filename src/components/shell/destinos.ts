import type { Role } from "@prisma/client";

import type { NomeIcone } from "@/components/ds/icones";

export interface Subdestino {
  id: string;
  rotulo: string;
  href: string;
}

export interface Destino {
  id: string;
  rotulo: string;
  /** Rótulo da barra inferior, com hífen opcional (U+00AD) onde a palavra pode quebrar. */
  rotuloBarra?: string;
  rotuloMais?: string;
  icone: NomeIcone;
  href: string;
  tambem?: string[];
  subitens?: Subdestino[];
}

export interface NavegacaoPerfil {
  inicio: string;
  rotuloPerfil: string;
  barra: Destino[];
  mais: Destino[];
  primeirosPassos?: string;
  manual?: string;
}

export const NAVEGACAO: Record<Role, NavegacaoPerfil> = {
  ALUNO: {
    inicio: "/aluno",
    rotuloPerfil: "Aluno",
    primeirosPassos: "/aluno/primeiros-passos",
    manual: "/aluno/manual",
    barra: [
      { id: "inicio", rotulo: "Início", icone: "house", href: "/aluno", tambem: ["/aluno/primeiros-passos", "/aluno/manual"] },
      { id: "matriz", rotulo: "Matriz", icone: "table-cells-large", href: "/aluno/matriz", tambem: ["/aluno/historico"] },
      { id: "horarios", rotulo: "Horários", icone: "calendar-days", href: "/aluno/horarios", tambem: ["/aluno/planejador"] },
      {
        id: "equivalencias",
        rotulo: "Equivalências",
        rotuloBarra: "Equiva­lências",
        icone: "arrow-right-arrow-left",
        href: "/aluno/equivalencias",
      },
    ],
    mais: [{ id: "perfil", rotulo: "Perfil", icone: "user", href: "/aluno/perfil" }],
  },
  COORDENACAO: {
    inicio: "/coordenacao",
    rotuloPerfil: "Coordenação",
    primeirosPassos: "/coordenacao/primeiros-passos",
    manual: "/coordenacao/manual",
    barra: [
      {
        id: "inicio",
        rotulo: "Início",
        icone: "house",
        href: "/coordenacao",
        tambem: ["/coordenacao/primeiros-passos", "/coordenacao/manual"],
      },
      { id: "matrizes", rotulo: "Matrizes", icone: "table-cells-large", href: "/coordenacao/matriz" },
      { id: "periodos", rotulo: "Ofertas", icone: "calendar-days", href: "/coordenacao/horarios" },
      {
        id: "equivalencias",
        rotulo: "Equivalências",
        rotuloBarra: "Equiva­lências",
        icone: "arrow-right-arrow-left",
        href: "/coordenacao/equivalencias",
        subitens: [
          { id: "internas", rotulo: "Internas", href: "/coordenacao/equivalencias" },
          { id: "externas", rotulo: "Externas", href: "/coordenacao/equivalencias/externas" },
          { id: "instituicoes", rotulo: "Instituições", href: "/coordenacao/equivalencias/instituicoes" },
        ],
      },
    ],
    mais: [
      {
        id: "auditoria",
        rotulo: "Auditoria",
        rotuloMais: "Auditoria do curso",
        icone: "clock-rotate-left",
        href: "/coordenacao/auditoria",
      },
    ],
  },
  ADMIN_GERAL: {
    inicio: "/admin",
    rotuloPerfil: "Administração",
    primeirosPassos: "/admin/primeiros-passos",
    manual: "/admin/manual",
    barra: [
      { id: "inicio", rotulo: "Início", icone: "house", href: "/admin", tambem: ["/admin/primeiros-passos", "/admin/manual"] },
      {
        id: "universidades",
        rotulo: "Universidades",
        rotuloBarra: "Univer­sidades",
        icone: "building-columns",
        href: "/admin/universidades",
      },
      { id: "cursos", rotulo: "Cursos", icone: "graduation-cap", href: "/admin/cursos" },
      {
        id: "coordenacoes",
        rotulo: "Coordenações",
        rotuloBarra: "Coorde­nações",
        icone: "users",
        href: "/admin/coordenacoes",
      },
    ],
    mais: [
      { id: "matrizes", rotulo: "Matrizes", icone: "table-cells-large", href: "/admin/matrizes" },
      { id: "periodos", rotulo: "Ofertas", icone: "calendar-days", href: "/admin/periodos" },
      { id: "importar", rotulo: "Importar relatórios", icone: "file-arrow-up", href: "/admin/importar" },
      { id: "auditoria", rotulo: "Auditoria", rotuloMais: "Auditoria geral", icone: "clock-rotate-left", href: "/admin/auditoria" },
    ],
  },
};

export const NAVEGACAO_SEM_VINCULO: NavegacaoPerfil = {
  inicio: "/coordenacao",
  rotuloPerfil: "Coordenação",
  barra: [
    {
      id: "instituicoes",
      rotulo: "Instituições",
      icone: "building-columns",
      href: "/coordenacao/equivalencias/instituicoes",
    },
  ],
  mais: [],
};

function pertence(pathname: string, inicio: string): boolean {
  return pathname === inicio || pathname.startsWith(`${inicio}/`);
}

export interface Localizacao {
  destino?: Destino;
  subativo?: string;
  ativoBarra?: string;
}

export function localizar(nav: NavegacaoPerfil, pathname: string): Localizacao {
  if (pathname === nav.inicio) {
    const destino = nav.barra.find((d) => d.href === nav.inicio);
    return { destino, ativoBarra: destino?.id };
  }
  let melhor: { destino: Destino; tamanho: number; naBarra: boolean } | undefined;
  for (const [lista, naBarra] of [
    [nav.barra, true],
    [nav.mais, false],
  ] as const) {
    for (const destino of lista) {
      const comecos = destino.href === nav.inicio ? (destino.tambem ?? []) : [destino.href, ...(destino.tambem ?? [])];
      for (const inicio of comecos) {
        if (pertence(pathname, inicio) && (!melhor || inicio.length > melhor.tamanho)) {
          melhor = { destino, tamanho: inicio.length, naBarra };
        }
      }
    }
  }
  if (!melhor) return {};
  const { destino, naBarra } = melhor;
  let subativo: string | undefined;
  let tamanhoSub = -1;
  for (const sub of destino.subitens ?? []) {
    if (pertence(pathname, sub.href) && sub.href.length > tamanhoSub) {
      subativo = sub.id;
      tamanhoSub = sub.href.length;
    }
  }
  return { destino, subativo, ativoBarra: naBarra ? destino.id : "mais" };
}

export function itensLaterais(nav: NavegacaoPerfil): Destino[] {
  return [...nav.barra, ...nav.mais];
}

const PERFIL_DO_PREFIXO: Array<[string, Role]> = [
  ["/aluno", "ALUNO"],
  ["/coordenacao", "COORDENACAO"],
  ["/admin", "ADMIN_GERAL"],
];

export function perfilDoEndereco(pathname: string): Role | null {
  for (const [prefixo, papel] of PERFIL_DO_PREFIXO) {
    if (pathname === prefixo || pathname.startsWith(`${prefixo}/`)) return papel;
  }
  return null;
}

export function destinoDoEndereco(pathname: string): string | null {
  const papel = perfilDoEndereco(pathname);
  return papel ? (localizar(NAVEGACAO[papel], pathname).destino?.rotulo ?? null) : null;
}
