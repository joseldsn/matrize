import { Role } from "@prisma/client";

import { BotaoLink } from "@/components/ds/botao";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { comTurmasEquivalentes } from "@/lib/equivalencia-cumprida";
import {
  carregarDadosDaMatriz,
  equivalenciasPorDisciplina,
  listarMatrizesDoCurso,
  listarOfertasParaAluno,
  periodoPublicadoMaisRecente,
  resolverMatrizDoAluno,
  turmasPorCodigo,
} from "@/modules/aluno/consultas";

import { TelaMatriz } from "./tela-matriz";

export const dynamic = "force-dynamic";
export const metadata = { title: "Matriz" };

function SemMatriz({
  texto,
  detalhe,
  acao,
}: {
  texto: string;
  detalhe?: string;
  acao: { rotulo: string; href: string };
}) {
  return (
    <>
      <BarraSuperior raiz titulo="Matriz" />
      <CabecalhoPagina className="mz-so-desktop" trilha={[{ rotulo: "Matriz" }]} titulo="Matriz" />
      <div className="mz-conteudo">
        <Vazio
          texto={texto}
          detalhe={detalhe}
          acoes={
            <BotaoLink variante="secundario" href={acao.href}>
              {acao.rotulo}
            </BotaoLink>
          }
        />
      </div>
    </>
  );
}

export default async function MatrizAlunoPage({
  searchParams,
}: {
  searchParams: Promise<{ matriz?: string }>;
}) {
  const sessao = await exigirRole(Role.ALUNO);
  const { matriz: escolhida } = await searchParams;
  const resolucao = await resolverMatrizDoAluno(sessao.user.id, escolhida ?? null);

  if (resolucao.tipo === "sem-curso") {
    return (
      <SemMatriz
        texto="Escolha o seu curso para ver a matriz."
        detalhe="O curso fica no seu perfil."
        acao={{ rotulo: "Escolher curso", href: "/aluno" }}
      />
    );
  }
  if (resolucao.tipo === "sem-matriz") {
    return (
      <SemMatriz
        texto="Nenhuma matriz publicada. Peça à coordenação do seu curso."
        detalhe={resolucao.curso.nome}
        acao={{ rotulo: "Trocar de curso", href: "/aluno/perfil" }}
      />
    );
  }

  const m = resolucao.matriz;
  const [dados, matrizes, periodo, equivalencias] = await Promise.all([
    carregarDadosDaMatriz(m.id, sessao.user.id),
    listarMatrizesDoCurso(m.curso.id),
    periodoPublicadoMaisRecente(m.curso.id),
    equivalenciasPorDisciplina(m.id),
  ]);
  const ofertas = periodo
    ? await listarOfertasParaAluno({ cursoId: m.curso.id, periodoId: periodo.id })
    : [];

  return (
    <TelaMatriz
      matriz={{
        id: m.id,
        nome: m.nome,
        status: m.status,
        cursoNome: m.curso.nome,
        origem: m.origem,
        doPerfil: m.doPerfil,
        campos: m.campos,
      }}
      disciplinas={dados.disciplinas}
      relacoes={dados.relacoes}
      registros={dados.registros}
      equivalencias={dados.equivalencias}
      matrizes={matrizes}
      dadosFolha={{
        turmas: comTurmasEquivalentes(turmasPorCodigo(ofertas), dados.equivalencias.lista),
        periodoTurmas: periodo ? `${periodo.ano}/${periodo.semestre}` : null,
        equivalencias,
      }}
    />
  );
}
