import type { StatusMatriz, StatusPeriodo } from "@prisma/client";

import { listaPorExtenso, plural } from "@/lib/contagem";
import { montarCaminho, type AcaoPasso, type DefinicaoPasso, type Passo } from "@/modules/primeiros-passos/caminho";

export interface FatosPassosCoordenacao {
  senhaProvisoria: boolean;
  caminhoAberto: boolean;
  cursos: ReadonlyArray<{ id: string; nome: string }>;
  matrizes: ReadonlyArray<{
    id: string;
    nome: string;
    cursoId: string;
    status: StatusMatriz;
    disciplinasAtivas: number;
    preRequisitos: number;
  }>;
  periodos: ReadonlyArray<{ id: string; nome: string; cursoId: string; status: StatusPeriodo; ofertasAtivas: number }>;
}

export const MOTIVO_SENHA = "Disponível depois de definir sua senha.";

function faltaEm(cursos: FatosPassosCoordenacao["cursos"], chegou: (cursoId: string) => boolean): string | undefined {
  const faltam = cursos.filter((c) => !chegou(c.id)).map((c) => c.nome);
  return faltam.length && faltam.length < cursos.length ? ` Falta em ${listaPorExtenso(faltam)}.` : undefined;
}

export function passosCoordenacao(f: FatosPassosCoordenacao): Passo[] {
  const { cursos, matrizes, periodos } = f;
  const publicadas = matrizes.filter((m) => m.status === "PUBLICADA");
  const rascunho = matrizes.find((m) => m.status === "RASCUNHO");
  const comDisciplinas = matrizes.find((m) => m.disciplinasAtivas > 0);
  const publicavel = matrizes.find((m) => m.status === "RASCUNHO" && m.disciplinasAtivas > 0);
  const comOfertas = periodos.find((p) => p.ofertasAtivas > 0);
  const periodoPublicado = periodos.find((p) => p.status === "PUBLICADO");
  const periodoPublicavel = periodos.find((p) => p.status === "RASCUNHO" && p.ofertasAtivas > 0);
  const temMatriz = (cursoId: string) => matrizes.some((m) => m.cursoId === cursoId);
  const temPublicada = (cursoId: string) => publicadas.some((m) => m.cursoId === cursoId);
  const semMatriz = cursos.find((c) => !temMatriz(c.id)) ?? cursos[0];
  const cursoDoPeriodo = cursos.find((c) => temPublicada(c.id) && !periodos.some((p) => p.cursoId === c.id && p.ofertasAtivas > 0));
  const periodoEmMontagem = periodos.find((p) => p.status === "RASCUNHO" && publicadas.some((m) => m.cursoId === p.cursoId));
  const matrizDeTrabalho = rascunho ?? matrizes[0];
  const matrizDoDetalhe = comDisciplinas ?? matrizDeTrabalho;

  const defs: DefinicaoPasso[] = [];
  if (f.senhaProvisoria || f.caminhoAberto) {
    defs.push({
      chave: "senha",
      titulo: "Defina sua senha",
      texto: "A senha atual foi criada pela administração.",
      feito: !f.senhaProvisoria,
      obrigatorio: true,
      detalhe: f.senhaProvisoria ? undefined : "Senha definida.",
      acoes: [],
    });
  }

  defs.push({
    chave: "matriz",
    titulo: "Criar a matriz curricular",
    texto: "Comece do zero ou importe o Currículo dos Cursos (11.02.01.99.13) em PDF.",
    feito: matrizes.length > 0,
    detalhe: matrizes[0] ? `${matrizes[0].nome}.${faltaEm(cursos, temMatriz) ?? ""}` : undefined,
    acoes: [
      { rotulo: "Começar do zero", href: semMatriz ? `/coordenacao/matriz/nova?curso=${semMatriz.id}` : "/coordenacao/matriz/nova" },
      { rotulo: "Importar de PDF", href: "/coordenacao/matriz/importar" },
    ],
  });

  const acoesDisciplinas: AcaoPasso[] = matrizDeTrabalho
    ? [
        { rotulo: "Abrir a matriz", href: `/coordenacao/matriz/${matrizDeTrabalho.id}` },
        ...(matrizDeTrabalho.status === "RASCUNHO" && matrizDeTrabalho.disciplinasAtivas === 0
          ? [{ rotulo: "Importar de PDF", href: `/coordenacao/matriz/importar?matriz=${matrizDeTrabalho.id}` }]
          : []),
      ]
    : [];
  defs.push({
    chave: "disciplinas",
    titulo: "Cadastrar disciplinas e pré-requisitos",
    texto: "O PDF não traz pré-requisitos; cadastre-os na folha de cada disciplina.",
    feito: Boolean(comDisciplinas),
    bloqueio: matrizes.length === 0 ? "Disponível depois de criar a matriz." : null,
    detalhe: matrizDoDetalhe
      ? `${matrizDoDetalhe.nome}: ${plural(matrizDoDetalhe.disciplinasAtivas, "disciplina", "disciplinas")}, ${plural(matrizDoDetalhe.preRequisitos, "pré-requisito", "pré-requisitos")}.`
      : undefined,
    acoes: acoesDisciplinas,
  });

  defs.push({
    chave: "publicar-matriz",
    titulo: "Publicar a matriz",
    texto: "Publicada, a matriz aparece para os alunos e libera as turmas.",
    consequencia: "Depois disso, código, carga, tipo e pré-requisitos só mudam numa nova versão.",
    feito: publicadas.length > 0,
    bloqueio: publicavel
      ? null
      : rascunho || matrizes.length === 0
        ? "Disponível quando a matriz tiver ao menos uma disciplina."
        : "Disponível quando houver uma matriz em rascunho com disciplinas.",
    detalhe: publicadas[0] ? `${publicadas[0].nome} publicada.${faltaEm(cursos, temPublicada) ?? ""}` : undefined,
    acoes: publicavel ? [{ rotulo: "Publicar matriz", href: `/coordenacao/matriz/${publicavel.id}?acao=publicar` }] : [],
  });

  defs.push({
    chave: "periodo",
    titulo: "Montar a oferta",
    texto: "Crie a oferta e cadastre as turmas com horário, sala e professor.",
    feito: Boolean(comOfertas),
    bloqueio:
      publicadas.length === 0
        ? "Disponível depois de publicar a matriz, porque só disciplinas publicadas podem ser ofertadas."
        : null,
    detalhe: comOfertas ? `${comOfertas.nome}: ${plural(comOfertas.ofertasAtivas, "turma", "turmas")}.` : undefined,
    acoes: periodoEmMontagem
      ? [{ rotulo: "Abrir a oferta", href: `/coordenacao/horarios/${periodoEmMontagem.id}` }]
      : [
          {
            rotulo: "Criar oferta",
            href: cursoDoPeriodo ? `/coordenacao/horarios/novo?curso=${cursoDoPeriodo.id}` : "/coordenacao/horarios/novo",
          },
          { rotulo: "Importar oferta de PDF", href: "/coordenacao/horarios/importar" },
        ],
  });

  defs.push({
    chave: "publicar-periodo",
    titulo: "Publicar a oferta",
    texto: "Publicada, a oferta aparece em Horários e o aluno monta a semana com ela.",
    feito: Boolean(periodoPublicado),
    bloqueio: periodoPublicavel ? null : "Disponível quando a oferta tiver ao menos uma turma.",
    detalhe: periodoPublicado ? `${periodoPublicado.nome} publicada.` : undefined,
    acoes: periodoPublicavel
      ? [{ rotulo: "Publicar oferta", href: `/coordenacao/horarios/${periodoPublicavel.id}?acao=publicar` }]
      : [],
  });

  return montarCaminho(defs, MOTIVO_SENHA);
}
