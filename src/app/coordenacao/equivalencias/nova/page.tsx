import { Role } from "@prisma/client";
import { redirect } from "next/navigation";

import { BotaoLink } from "@/components/ds/botao";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { listarCursosCoordenadosPor } from "@/lib/auth/permissoes";
import { exigirRole } from "@/lib/auth/session";
import { carregarSeletorDaUfu } from "@/modules/equivalencias/consultas";

import { FormEquivalencia } from "../form-equivalencia";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nova equivalência" };

const LISTA = "/coordenacao/equivalencias";

export default async function NovaEquivalenciaPage() {
  const sessao = await exigirRole(Role.COORDENACAO);
  const [coordenados, seletor] = await Promise.all([listarCursosCoordenadosPor(sessao.user.id), carregarSeletorDaUfu(sessao.user.id)]);
  if (coordenados.length === 0) redirect(LISTA);
  const semMatriz = !seletor.cursos.some((c) => c.coordenado);
  return (
    <>
      <BarraSuperior titulo="Nova equivalência" fechar={LISTA} />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[
          { rotulo: "Equivalências", href: LISTA },
          { rotulo: "Internas", href: LISTA },
          { rotulo: "Nova equivalência" },
        ]}
        titulo="Nova equivalência"
      />
      {semMatriz ? (
        <div className="mz-conteudo mz-conteudo--estreito">
          <Vazio
            texto="Nenhuma matriz publicada ou arquivada no seu curso."
            detalhe="Publique ou arquive uma matriz para cadastrar a equivalência."
            acoes={
              <BotaoLink variante="secundario" href="/coordenacao/matriz">
                Ir para Matrizes
              </BotaoLink>
            }
          />
        </div>
      ) : (
        <FormEquivalencia
          id={null}
          seletor={seletor}
          extras={[]}
          inicial={{ origem: [], equivalente: [], observacoes: "", status: null }}
          voltar={LISTA}
        />
      )}
    </>
  );
}
