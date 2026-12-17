import { Role } from "@prisma/client";

import { BotaoLink } from "@/components/ds/botao";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { anoAtualLocal, diaLocal } from "@/lib/datas";
import { cursosDaCoordenacao } from "@/modules/matrizes/consultas";

import { PeriodoForm } from "../form-periodo";

export const metadata = { title: "Nova oferta" };

export default async function NovoPeriodoPage({ searchParams }: { searchParams: Promise<{ curso?: string }> }) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const { curso } = await searchParams;
  const cursos = (await cursosDaCoordenacao(sessao.user.id)).filter((c) => c.ativo);
  const escolhido = cursos.length === 1 ? cursos[0]!.id : (cursos.find((c) => c.id === curso)?.id ?? "");
  const agora = new Date();
  const ano = anoAtualLocal(agora);
  const semestre = Number(diaLocal(agora).slice(5, 7)) <= 6 ? 1 : 2;
  return (
    <>
      <BarraSuperior titulo="Nova oferta" fechar="/coordenacao/horarios" />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[{ rotulo: "Ofertas", href: "/coordenacao/horarios" }, { rotulo: "Nova oferta" }]}
        titulo="Nova oferta"
      />
      {cursos.length === 0 ? (
        <div className="mz-conteudo mz-conteudo--estreito">
          <Vazio
            texto="Nenhum curso ativo disponível."
            detalhe="Peça ao administrador do sistema para ativar o curso que você coordena."
            acoes={
              <BotaoLink variante="secundario" href="/coordenacao/horarios">
                Voltar para Ofertas
              </BotaoLink>
            }
          />
        </div>
      ) : (
        <PeriodoForm
          id={null}
          cursos={cursos}
          inicial={{ cursoId: escolhido, nome: `${ano}/${semestre}`, ano, semestre }}
          anoMaximo={ano + 5}
          voltar="/coordenacao/horarios"
        />
      )}
    </>
  );
}
