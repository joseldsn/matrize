import { Role } from "@prisma/client";
import { notFound } from "next/navigation";

import { BotaoLink } from "@/components/ds/botao";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { carregarInstituicaoDoCatalogo } from "@/modules/catalogo-externo/consultas";
import { motivoSemNovaDisciplina, nomeCurtoDaInstituicao } from "@/modules/catalogo-externo/visao";

import { FormDisciplinaExterna } from "../../../form-disciplina-externa";

export const metadata = { title: "Nova disciplina externa" };

const LISTA = "/coordenacao/equivalencias/instituicoes";

export default async function NovaDisciplinaExternaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ curso?: string }>;
}) {
  await exigirRole(Role.COORDENACAO);
  const { id } = await params;
  const { curso } = await searchParams;
  let inst;
  try {
    inst = await carregarInstituicaoDoCatalogo(id);
  } catch (e) {
    if (e instanceof ErroDominio) notFound();
    throw e;
  }
  const nome = nomeCurtoDaInstituicao(inst);
  const ativos = inst.cursos.filter((c) => c.ativo);
  const cursoInicial = ativos.some((c) => c.id === curso) ? curso : ativos.length === 1 ? ativos[0]!.id : undefined;
  const voltar = `${LISTA}/${inst.id}${cursoInicial ? `?curso=${cursoInicial}` : ""}`;

  const motivo = !inst.ativa
    ? motivoSemNovaDisciplina(false, true)
    : ativos.length === 0
      ? "Adicione um curso ativo antes da disciplina."
      : null;

  return (
    <>
      <BarraSuperior titulo="Nova disciplina" fechar={voltar} />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[{ rotulo: "Instituições externas", href: LISTA }, { rotulo: nome, href: voltar }, { rotulo: "Nova disciplina" }]}
        titulo="Nova disciplina externa"
      />
      {motivo ? (
        <div className="mz-conteudo">
          <Vazio
            texto={motivo}
            acoes={
              <BotaoLink variante="secundario" href={voltar}>
                Voltar para {nome}
              </BotaoLink>
            }
          />
        </div>
      ) : (
        <FormDisciplinaExterna
          instituicaoId={inst.id}
          disciplinaId={null}
          cursos={ativos.map((c) => ({ valor: c.id, rotulo: c.nome }))}
          cursoInicial={cursoInicial}
          travada={false}
          voltar={voltar}
        />
      )}
    </>
  );
}
