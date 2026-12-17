import { Role } from "@prisma/client";

import { BotaoLink } from "@/components/ds/botao";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { opcoesDoFormularioCurso } from "@/modules/admin/consultas";

import { CursoForm } from "../curso-form";

export const metadata = { title: "Novo curso" };

export default async function NovoCursoPage() {
  await exigirRole(Role.ADMIN_GERAL);
  const { universidades, graus, turnos } = await opcoesDoFormularioCurso();
  return (
    <>
      <BarraSuperior titulo="Novo curso" fechar="/admin/cursos" />
      <CabecalhoPagina className="mz-so-desktop" trilha={[{ rotulo: "Cursos", href: "/admin/cursos" }, { rotulo: "Novo curso" }]} titulo="Novo curso" />
      {universidades.length === 0 ? (
        <div className="mz-conteudo mz-conteudo--estreito">
          <Vazio
            texto="Cadastre ou ative uma universidade antes de criar cursos."
            acoes={<BotaoLink href="/admin/universidades">Ir para Universidades</BotaoLink>}
          />
        </div>
      ) : (
        <CursoForm id={null} universidades={universidades} graus={graus} turnos={turnos} />
      )}
    </>
  );
}
