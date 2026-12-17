import { Role } from "@prisma/client";
import { notFound, redirect } from "next/navigation";

import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";
import { corDsDaDisciplina } from "@/lib/cor-disciplina";
import { ErroDominio } from "@/lib/erros";
import { obterOfertaParaCoordenador } from "@/modules/ofertas/service";
import { disciplinasOfertaveisDoCurso } from "@/modules/periodos/consultas";

import { OfertaForm } from "../form-oferta";

export const metadata = { title: "Editar turma" };

export default async function EditarOfertaPage({ params }: { params: Promise<{ id: string; ofertaId: string }> }) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const { id, ofertaId } = await params;
  let oferta;
  try {
    oferta = await obterOfertaParaCoordenador(ofertaId, sessao.user.id);
  } catch (e) {
    if (e instanceof ErroDominio) notFound();
    throw e;
  }
  if (oferta.periodo.id !== id) redirect(`/coordenacao/horarios/${oferta.periodo.id}/ofertas/${ofertaId}`);
  const voltar = `/coordenacao/horarios/${id}`;
  if (oferta.periodo.status === "ARQUIVADO") redirect(`${voltar}?oferta=${ofertaId}`);

  const ofertaveis = await disciplinasOfertaveisDoCurso(oferta.periodo.cursoId);
  const d = oferta.disciplina;
  const disciplinas = ofertaveis.some((x) => x.id === d.id)
    ? ofertaveis
    : [
        ...ofertaveis,
        {
          id: d.id,
          codigo: d.codigo,
          nome: d.nome,
          cargaHoraria: d.cargaHoraria,
          cor: corDsDaDisciplina(d),
          matrizNome: d.matriz.nome,
          periodo: d.tipo === "OPTATIVA" ? "Optativa" : `${d.periodoRecomendado}º período`,
        },
      ];
  const titulo = `${d.codigo} · Turma ${oferta.turma}`;
  return (
    <>
      <BarraSuperior titulo="Editar turma" fechar={voltar} />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[
          { rotulo: "Ofertas", href: "/coordenacao/horarios" },
          { rotulo: oferta.periodo.nome, href: voltar },
          { rotulo: titulo },
        ]}
        titulo="Editar turma"
        contexto={`${titulo} · ${d.nome}`}
      />
      <OfertaForm
        periodoId={id}
        ofertaId={ofertaId}
        disciplinas={disciplinas}
        inicial={{
          disciplinaId: d.id,
          turma: oferta.turma,
          professor: oferta.professor ?? "",
          sala: oferta.sala ?? "",
          campus: oferta.campus ?? "",
          modalidade: oferta.modalidade ?? "",
          observacoes: oferta.observacoes ?? "",
          horarios: oferta.horarios.map((h) => ({ diaSemana: h.diaSemana, horaInicio: h.horaInicio, horaFim: h.horaFim })),
        }}
        voltar={voltar}
      />
    </>
  );
}
