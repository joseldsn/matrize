import { Role } from "@prisma/client";
import { notFound, redirect } from "next/navigation";

import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import {
  carregarCatalogoDoFormulario,
  carregarSeletorDaUfu,
  valoresDaEquivalencia,
  type ValoresDaEquivalencia,
} from "@/modules/equivalencias/consultas";
import { rotuloDaTrilha } from "@/modules/equivalencias/visao";

import { FormAnaliseExterna } from "../../form-analise";

export const dynamic = "force-dynamic";
export const metadata = { title: "Editar análise externa" };

const LISTA = "/coordenacao/equivalencias/externas";

export default async function EditarAnaliseExternaPage({ params }: { params: Promise<{ id: string }> }) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const { id } = await params;
  let v: ValoresDaEquivalencia;
  try {
    v = await valoresDaEquivalencia(id, sessao.user.id);
  } catch (e) {
    if (e instanceof ErroDominio) notFound();
    throw e;
  }
  if (v.escopo === "INTERNA") redirect(`/coordenacao/equivalencias/${id}/editar`);
  const [seletor, catalogo] = await Promise.all([carregarSeletorDaUfu(sessao.user.id, { soCoordenados: true }), carregarCatalogoDoFormulario()]);
  const ativas = new Set(catalogo.disciplinas.map((d) => d.id));
  const inativas = v.externas.filter((d) => !ativas.has(d.id)).map((d) => ({ ...d, inativa: true }));
  const porId = new Map(v.extras.map((d) => [d.id, d]));
  const naUfu = v.origem.flatMap((x) => porId.get(x) ?? []);
  const analise = `${LISTA}/${id}`;
  return (
    <>
      <BarraSuperior titulo="Editar análise externa" fechar={analise} />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[
          { rotulo: "Equivalências", href: "/coordenacao/equivalencias" },
          { rotulo: "Externas", href: LISTA },
          { rotulo: rotuloDaTrilha("EXTERNA", naUfu, v.externas), href: analise },
          { rotulo: "Editar" },
        ]}
        titulo="Editar análise externa"
      />
      <FormAnaliseExterna
        id={id}
        seletor={seletor}
        extras={v.extras}
        catalogo={catalogo}
        inativas={inativas}
        inicial={{
          instituicaoId: v.instituicaoId ?? "",
          cursoExternoId: v.cursoExternoId ?? "",
          externas: v.externas.map((d) => d.id),
          origem: v.origem,
          observacoes: v.observacoes ?? "",
          status: v.status,
        }}
        voltar={analise}
      />
    </>
  );
}
