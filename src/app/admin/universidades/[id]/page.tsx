import { Role } from "@prisma/client";
import { notFound } from "next/navigation";

import { LinhaLista, Lista } from "@/components/ds/listas";
import { CabecalhoPagina, TituloSecao } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";
import { RecursoNaoEncontrado } from "@/lib/erros";
import { carregarUniversidadeAdmin } from "@/modules/admin/consultas";

import { StatusUniversidade } from "../acoes-universidade";
import { UniversidadeForm } from "../universidade-form";

type Props = { params: Promise<{ id: string }> };

async function carregar(id: string) {
  try {
    return await carregarUniversidadeAdmin(id);
  } catch (e) {
    if (e instanceof RecursoNaoEncontrado) notFound();
    throw e;
  }
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const u = await carregar(id);
  return { title: `Editar ${u.sigla}` };
}

export default async function EditarUniversidadePage({ params }: Props) {
  await exigirRole(Role.ADMIN_GERAL);
  const { id } = await params;
  const u = await carregar(id);
  const titulo = `Editar ${u.sigla}`;
  return (
    <>
      <BarraSuperior titulo={titulo} fechar="/admin/universidades" />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[{ rotulo: "Universidades", href: "/admin/universidades" }, { rotulo: u.sigla }]}
        titulo={titulo}
      />
      <UniversidadeForm id={u.id} inicial={{ nome: u.nome, sigla: u.sigla, cidade: u.cidade, estado: u.estado }}>
        <StatusUniversidade id={u.id} sigla={u.sigla} ativa={u.ativa} />
        <section className="mz-secao mz-secao--divisoria" aria-labelledby="secao-cursos">
          <TituloSecao titulo="Cursos" contagem={u.cursos.length} nivel={3} id="secao-cursos" />
          {u.cursos.length ? (
            <Lista rotulo="Cursos da universidade">
              {u.cursos.map((c) => (
                <LinhaLista
                  key={c.id}
                  titulo={c.nome}
                  selo={c.ativo ? "ativo" : "inativo"}
                  inativa={!c.ativo}
                  chevron
                  href={`/admin/cursos/${c.id}`}
                />
              ))}
            </Lista>
          ) : (
            <p className="mz-texto-secundario">Nenhum curso nesta universidade.</p>
          )}
        </section>
      </UniversidadeForm>
    </>
  );
}
