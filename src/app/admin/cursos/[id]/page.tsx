import { Role } from "@prisma/client";
import { notFound } from "next/navigation";

import { LinhaLista, Lista } from "@/components/ds/listas";
import { CabecalhoPagina, TituloSecao } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";
import { RecursoNaoEncontrado } from "@/lib/erros";
import { carregarCursoAdmin, opcoesDoFormularioCurso } from "@/modules/admin/consultas";

import { StatusCurso } from "../acoes-curso";
import { CursoForm } from "../curso-form";

type Props = { params: Promise<{ id: string }> };

async function carregar(id: string) {
  try {
    return await carregarCursoAdmin(id);
  } catch (e) {
    if (e instanceof RecursoNaoEncontrado) notFound();
    throw e;
  }
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const c = await carregar(id);
  return { title: `Editar ${c.nome}` };
}

export default async function EditarCursoPage({ params }: Props) {
  await exigirRole(Role.ADMIN_GERAL);
  const { id } = await params;
  const c = await carregar(id);
  const { universidades, graus, turnos } = await opcoesDoFormularioCurso(c.universidadeId);
  const titulo = `Editar ${c.nome}`;
  return (
    <>
      <BarraSuperior titulo={titulo} fechar="/admin/cursos" />
      <CabecalhoPagina className="mz-so-desktop" trilha={[{ rotulo: "Cursos", href: "/admin/cursos" }, { rotulo: c.nome }]} titulo={titulo} />
      <CursoForm
        id={c.id}
        inicial={{ universidadeId: c.universidadeId, nome: c.nome, codigo: c.codigo, grau: c.grau, turno: c.turno, campus: c.campus }}
        universidades={universidades}
        graus={graus}
        turnos={turnos}
      >
        <StatusCurso id={c.id} nome={c.nome} ativo={c.ativo} />
        <section className="mz-secao mz-secao--divisoria" aria-labelledby="secao-ligados">
          <TituloSecao titulo="Ligados a este curso" nivel={3} id="secao-ligados" />
          <Lista rotulo="Ligados a este curso">
            <LinhaLista titulo="Matrizes" valor={String(c._count.matrizes)} chevron href={`/admin/matrizes?curso=${c.id}`} />
            <LinhaLista titulo="Ofertas" valor={String(c._count.periodosLetivos)} chevron href={`/admin/periodos?curso=${c.id}`} />
            <LinhaLista titulo="Coordenações" valor={String(c._count.coordenacoes)} chevron href={`/admin/coordenacoes?curso=${c.id}`} />
          </Lista>
        </section>
      </CursoForm>
    </>
  );
}
