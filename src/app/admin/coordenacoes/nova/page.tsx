import { Role } from "@prisma/client";

import { BotaoLink } from "@/components/ds/botao";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { opcoesDoVinculo } from "@/modules/admin/consultas";

import { VinculoForm } from "../vinculo-form";

export const metadata = { title: "Vincular coordenação" };

export default async function NovaCoordenacaoPage({ searchParams }: { searchParams: Promise<{ curso?: string }> }) {
  await exigirRole(Role.ADMIN_GERAL);
  const sp = await searchParams;
  const { cursos, contas } = await opcoesDoVinculo();
  const cursoInicial = cursos.some((c) => c.valor === sp.curso) ? sp.curso : undefined;
  return (
    <>
      <BarraSuperior titulo="Vincular coordenação" fechar="/admin/coordenacoes" />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[{ rotulo: "Coordenações", href: "/admin/coordenacoes" }, { rotulo: "Vincular coordenação" }]}
        titulo="Vincular coordenação"
      />
      {cursos.length === 0 ? (
        <div className="mz-conteudo">
          <Vazio texto="Cadastre um curso antes de vincular coordenações." acoes={<BotaoLink href="/admin/cursos">Ir para Cursos</BotaoLink>} />
        </div>
      ) : (
        <VinculoForm cursos={cursos} contas={contas} cursoInicial={cursoInicial} />
      )}
    </>
  );
}
