import { Role } from "@prisma/client";
import { notFound } from "next/navigation";

import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { regrasDaDisciplina } from "@/modules/disciplinas/regras";
import { obterMatrizParaCoordenador } from "@/modules/matrizes/service";

import { MatrizForm } from "../../matriz-form";

export const metadata = { title: "Dados da matriz" };

export default async function DadosMatrizPage({ params }: { params: Promise<{ id: string }> }) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const { id } = await params;
  let matriz;
  try {
    matriz = await obterMatrizParaCoordenador(id, sessao.user.id);
  } catch (e) {
    if (e instanceof ErroDominio) notFound();
    throw e;
  }
  const voltar = `/coordenacao/matriz/${id}`;
  return (
    <>
      <BarraSuperior titulo="Dados da matriz" fechar={voltar} />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[
          { rotulo: "Matrizes", href: "/coordenacao/matriz" },
          { rotulo: matriz.nome, href: voltar },
          { rotulo: "Dados da matriz" },
        ]}
        titulo="Dados da matriz"
      />
      <MatrizForm
        id={id}
        cursos={[{ id: matriz.cursoId, nome: matriz.curso.nome }]}
        inicial={{
          cursoId: matriz.cursoId,
          nome: matriz.nome,
          anoInicio: matriz.anoInicio,
          qtdePeriodos: matriz.qtdePeriodos,
          chExigida: matriz.chExigida,
          chOptativas: matriz.chOptativas,
          chComplementares: matriz.chComplementares,
        }}
        bloqueio={regrasDaDisciplina(matriz.status).motivoBloqueio}
        voltar={voltar}
      />
    </>
  );
}
