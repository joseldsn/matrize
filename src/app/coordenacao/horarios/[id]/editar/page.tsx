import { Role } from "@prisma/client";
import { notFound } from "next/navigation";

import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";
import { anoAtualLocal } from "@/lib/datas";
import { ErroDominio } from "@/lib/erros";
import { obterPeriodoParaCoordenador } from "@/modules/periodos/service";

import { PeriodoForm } from "../../form-periodo";

export const metadata = { title: "Dados da oferta" };

export default async function DadosPeriodoPage({ params }: { params: Promise<{ id: string }> }) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const { id } = await params;
  let periodo;
  try {
    periodo = await obterPeriodoParaCoordenador(id, sessao.user.id);
  } catch (e) {
    if (e instanceof ErroDominio) notFound();
    throw e;
  }
  const voltar = `/coordenacao/horarios/${id}`;
  return (
    <>
      <BarraSuperior titulo="Dados da oferta" fechar={voltar} />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[
          { rotulo: "Ofertas", href: "/coordenacao/horarios" },
          { rotulo: periodo.nome, href: voltar },
          { rotulo: "Dados da oferta" },
        ]}
        titulo="Dados da oferta"
      />
      <PeriodoForm
        id={id}
        cursos={[{ id: periodo.cursoId, nome: periodo.curso.nome }]}
        inicial={{ cursoId: periodo.cursoId, nome: periodo.nome, ano: periodo.ano, semestre: periodo.semestre }}
        anoMaximo={anoAtualLocal() + 5}
        bloqueio={periodo.status === "ARQUIVADO" ? "Oferta arquivada é somente leitura." : null}
        voltar={voltar}
      />
    </>
  );
}
