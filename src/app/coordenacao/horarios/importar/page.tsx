import { Role } from "@prisma/client";
import { z } from "zod";

import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { obterPeriodoParaCoordenador } from "@/modules/periodos/service";

import { AssistenteImportacaoOfertas, type PeriodoAlvo } from "./assistente-ofertas";

export const dynamic = "force-dynamic";
export const metadata = { title: "Importar oferta de PDF" };

export default async function ImportarOfertasPage({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const { periodo: periodoId } = await searchParams;
  let alvo: PeriodoAlvo | null = null;
  if (periodoId && z.string().uuid().safeParse(periodoId).success) {
    try {
      const p = await obterPeriodoParaCoordenador(periodoId, sessao.user.id);
      if (p.status !== "ARQUIVADO") {
        alvo = { id: p.id, nome: p.nome, cursoId: p.cursoId, cursoNome: p.curso.nome, ano: p.ano, semestre: p.semestre };
      }
    } catch (e) {
      if (!(e instanceof ErroDominio)) throw e;
    }
  }
  return <AssistenteImportacaoOfertas alvo={alvo} voltar={alvo ? `/coordenacao/horarios/${alvo.id}` : "/coordenacao/horarios"} />;
}
