import { Role } from "@prisma/client";
import { notFound } from "next/navigation";
import { cache } from "react";

import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { rotuloDaExterna } from "@/modules/catalogo-externo/codigo-externa";
import { carregarDisciplinaExternaDoCatalogo } from "@/modules/catalogo-externo/consultas";

import { FormDisciplinaExterna } from "../../../../form-disciplina-externa";

type Props = { params: Promise<{ id: string; disciplinaId: string }> };

const LISTA = "/coordenacao/equivalencias/instituicoes";

const carregar = cache(async (id: string, disciplinaId: string) => {
  try {
    const d = await carregarDisciplinaExternaDoCatalogo(disciplinaId);
    if (d.instituicaoId !== id) notFound();
    return d;
  } catch (e) {
    if (e instanceof ErroDominio) notFound();
    throw e;
  }
});

export async function generateMetadata({ params }: Props) {
  const { id, disciplinaId } = await params;
  return { title: `Editar ${rotuloDaExterna(await carregar(id, disciplinaId))}` };
}

export default async function EditarDisciplinaExternaPage({ params }: Props) {
  await exigirRole(Role.COORDENACAO);
  const { id, disciplinaId } = await params;
  const d = await carregar(id, disciplinaId);
  const instituicao = `${LISTA}/${d.instituicaoId}`;
  const voltar = `${instituicao}?curso=${d.cursoId}&disciplina=${d.id}`;
  return (
    <>
      <BarraSuperior titulo={`Editar ${rotuloDaExterna(d)}`} fechar={voltar} />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[
          { rotulo: "Instituições externas", href: LISTA },
          { rotulo: d.instituicao, href: `${instituicao}?curso=${d.cursoId}` },
          { rotulo: `Editar ${rotuloDaExterna(d)}` },
        ]}
        titulo={`Editar ${rotuloDaExterna(d)}`}
      />
      <FormDisciplinaExterna
        instituicaoId={d.instituicaoId}
        disciplinaId={d.id}
        cursos={[{ valor: d.cursoId, rotulo: d.curso }]}
        cursoInicial={d.cursoId}
        inicial={{ codigo: d.codigo, nome: d.nome, horas: d.horas, periodo: d.periodo, ano: d.ano, ementa: d.ementa }}
        travada={d.travada}
        voltar={voltar}
      />
    </>
  );
}
