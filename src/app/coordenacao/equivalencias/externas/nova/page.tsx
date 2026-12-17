import { Role } from "@prisma/client";
import { redirect } from "next/navigation";

import { BotaoLink } from "@/components/ds/botao";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { listarCursosCoordenadosPor } from "@/lib/auth/permissoes";
import { exigirRole } from "@/lib/auth/session";
import { carregarCatalogoDoFormulario, carregarSeletorDaUfu } from "@/modules/equivalencias/consultas";

import { FormAnaliseExterna } from "../form-analise";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nova análise externa" };

const LISTA = "/coordenacao/equivalencias/externas";

export default async function NovaAnaliseExternaPage({ searchParams }: { searchParams: Promise<{ disciplinaExterna?: string }> }) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const { disciplinaExterna } = await searchParams;
  const [coordenados, seletor, catalogo] = await Promise.all([
    listarCursosCoordenadosPor(sessao.user.id),
    carregarSeletorDaUfu(sessao.user.id, { soCoordenados: true }),
    carregarCatalogoDoFormulario(),
  ]);
  if (coordenados.length === 0) redirect(LISTA);

  const pre = disciplinaExterna ? catalogo.disciplinas.find((d) => d.id === disciplinaExterna) : undefined;
  const cursoPre = pre ? catalogo.cursos.find((c) => c.id === pre.cursoId) : undefined;
  const unica = catalogo.instituicoes.length === 1 ? catalogo.instituicoes[0]!.id : "";
  const instituicaoId = cursoPre?.instituicaoId ?? unica;
  const cursosDela = catalogo.cursos.filter((c) => c.instituicaoId === instituicaoId);
  const cursoExternoId = cursoPre?.id ?? (cursosDela.length === 1 ? cursosDela[0]!.id : "");

  const vazio =
    catalogo.disciplinas.length === 0 ? (
      <Vazio
        texto="O catálogo externo ainda está vazio."
        detalhe="Cadastre a instituição, o curso e as disciplinas antes de registrar a análise."
        acoes={<BotaoLink href="/coordenacao/equivalencias/instituicoes">Ir para Instituições</BotaoLink>}
      />
    ) : seletor.matrizes.length === 0 ? (
      <Vazio
        texto="Nenhuma matriz publicada ou arquivada no seu curso."
        detalhe="Publique ou arquive uma matriz para registrar a análise."
        acoes={
          <BotaoLink variante="secundario" href="/coordenacao/matriz">
            Ir para Matrizes
          </BotaoLink>
        }
      />
    ) : null;

  return (
    <>
      <BarraSuperior titulo="Nova análise externa" fechar={LISTA} />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[
          { rotulo: "Equivalências", href: "/coordenacao/equivalencias" },
          { rotulo: "Externas", href: LISTA },
          { rotulo: "Nova análise externa" },
        ]}
        titulo="Nova análise externa"
      />
      {vazio ? (
        <div className="mz-conteudo mz-conteudo--estreito">{vazio}</div>
      ) : (
        <FormAnaliseExterna
          id={null}
          seletor={seletor}
          extras={[]}
          catalogo={catalogo}
          inativas={[]}
          inicial={{
            instituicaoId,
            cursoExternoId,
            externas: pre ? [pre.id] : [],
            origem: [],
            observacoes: "",
            status: null,
          }}
          voltar={LISTA}
        />
      )}
    </>
  );
}
