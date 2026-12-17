import { Role } from "@prisma/client";

import { BotaoLink } from "@/components/ds/botao";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { anoAtualLocal } from "@/lib/datas";
import { cursosDaCoordenacao } from "@/modules/matrizes/consultas";

import { MatrizForm } from "../matriz-form";

export const metadata = { title: "Nova matriz" };

export default async function NovaMatrizPage({ searchParams }: { searchParams: Promise<{ curso?: string }> }) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const { curso } = await searchParams;
  const cursos = (await cursosDaCoordenacao(sessao.user.id)).filter((c) => c.ativo);
  const escolhido = cursos.length === 1 ? cursos[0]!.id : (cursos.find((c) => c.id === curso)?.id ?? "");
  return (
    <>
      <BarraSuperior titulo="Nova matriz" fechar="/coordenacao/matriz" />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[{ rotulo: "Matrizes", href: "/coordenacao/matriz" }, { rotulo: "Nova matriz" }]}
        titulo="Nova matriz"
      />
      {cursos.length === 0 ? (
        <div className="mz-conteudo mz-conteudo--estreito">
          <Vazio
            texto="Nenhum curso ativo disponível."
            detalhe="Peça ao administrador do sistema para ativar o curso que você coordena."
            acoes={
              <BotaoLink variante="secundario" href="/coordenacao/matriz">
                Voltar para Matrizes
              </BotaoLink>
            }
          />
        </div>
      ) : (
        <MatrizForm
          id={null}
          cursos={cursos}
          inicial={{
            cursoId: escolhido,
            nome: "",
            anoInicio: anoAtualLocal(),
            qtdePeriodos: 8,
            chExigida: null,
            chOptativas: null,
            chComplementares: null,
          }}
          voltar="/coordenacao/matriz"
        />
      )}
    </>
  );
}
