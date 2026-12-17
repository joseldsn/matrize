import { plural } from "@/lib/contagem";
import { montarCaminho, type Passo } from "@/modules/primeiros-passos/caminho";

export interface FatosPassosAdmin {
  universidades: { ativas: number; inativas: number };
  cursosAtivos: number;
  semCoordenacao: ReadonlyArray<{ id: string; nome: string }>;
}

export function passosAdmin(f: FatosPassosAdmin): Passo[] {
  const { ativas, inativas } = f.universidades;
  const comCoordenacao = f.cursosAtivos - f.semCoordenacao.length;
  const proximo = f.semCoordenacao[0];
  return montarCaminho(
    [
      {
        chave: "universidade",
        titulo: "Cadastrar a universidade",
        texto: "Os cursos e as coordenações ficam dentro dela.",
        feito: ativas > 0,
        detalhe:
          ativas > 0
            ? `${plural(ativas, "universidade ativa", "universidades ativas")}.`
            : inativas > 0
              ? `${plural(inativas, "universidade cadastrada está inativa", "universidades cadastradas estão inativas")}.`
              : undefined,
        acoes: [
          { rotulo: "Cadastrar universidade", href: "/admin/universidades/nova" },
          ...(ativas === 0 && inativas > 0 ? [{ rotulo: "Ver inativas", href: "/admin/universidades?status=inativas" }] : []),
        ],
      },
      {
        chave: "cursos",
        titulo: "Cadastrar os cursos",
        texto: "Cada curso recebe as matrizes e os horários da sua coordenação.",
        feito: f.cursosAtivos > 0,
        bloqueio: ativas === 0 ? "Disponível depois de cadastrar uma universidade ativa." : null,
        detalhe: f.cursosAtivos > 0 ? `${plural(f.cursosAtivos, "curso ativo", "cursos ativos")}.` : undefined,
        acoes: [{ rotulo: "Cadastrar curso", href: "/admin/cursos/novo" }],
      },
      {
        chave: "coordenacoes",
        titulo: "Vincular a coordenação de cada curso",
        texto: "A coordenação cria as matrizes, as ofertas e as equivalências do curso.",
        feito: f.cursosAtivos > 0 && !proximo,
        bloqueio: f.cursosAtivos === 0 ? "Disponível depois de cadastrar um curso ativo." : null,
        detalhe:
          f.cursosAtivos > 0
            ? `${comCoordenacao} de ${plural(f.cursosAtivos, "curso", "cursos")} com coordenação.${proximo ? ` Próximo: ${proximo.nome}.` : ""}`
            : undefined,
        acoes: proximo ? [{ rotulo: "Vincular coordenação", href: `/admin/coordenacoes/nova?curso=${proximo.id}` }] : [],
      },
    ],
    "",
  );
}
