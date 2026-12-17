import { Role } from "@prisma/client";
import { notFound, redirect } from "next/navigation";

import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { disciplinasOfertaveisDoCurso } from "@/modules/periodos/consultas";
import { obterPeriodoParaCoordenador } from "@/modules/periodos/service";

import { OfertaForm } from "../form-oferta";

export const metadata = { title: "Nova turma" };

export default async function NovaOfertaPage({ params }: { params: Promise<{ id: string }> }) {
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
  if (periodo.status === "ARQUIVADO") redirect(voltar);
  const disciplinas = await disciplinasOfertaveisDoCurso(periodo.cursoId);
  return (
    <>
      <BarraSuperior titulo="Nova turma" fechar={voltar} />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[
          { rotulo: "Ofertas", href: "/coordenacao/horarios" },
          { rotulo: periodo.nome, href: voltar },
          { rotulo: "Nova turma" },
        ]}
        titulo="Nova turma"
        contexto={`${periodo.nome} · ${periodo.curso.nome}`}
      />
      <OfertaForm
        periodoId={id}
        ofertaId={null}
        disciplinas={disciplinas}
        inicial={{
          disciplinaId: "",
          turma: "",
          professor: "",
          sala: "",
          campus: "",
          modalidade: "",
          observacoes: "",
          horarios: [],
        }}
        voltar={voltar}
      />
    </>
  );
}
