import { Role } from "@prisma/client";
import { z } from "zod";

import { exigirRole } from "@/lib/auth/session";
import { ErroDominio } from "@/lib/erros";
import { obterMatrizParaCoordenador } from "@/modules/matrizes/service";

import { AssistenteImportacaoMatriz, type AlvoImportacao } from "./assistente-matriz";

export const dynamic = "force-dynamic";
export const metadata = { title: "Importar matriz" };

export default async function ImportarMatrizPage({
  searchParams,
}: {
  searchParams: Promise<{ matriz?: string }>;
}) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const { matriz: matrizId } = await searchParams;
  let alvo: AlvoImportacao | null = null;
  if (matrizId && z.string().uuid().safeParse(matrizId).success) {
    try {
      const m = await obterMatrizParaCoordenador(matrizId, sessao.user.id);
      if (m.status === "RASCUNHO") {
        alvo = {
          id: m.id,
          nome: m.nome,
          cursoId: m.cursoId,
          cursoNome: m.curso.nome,
          cursoCodigo: m.curso.codigo,
          anoInicio: m.anoInicio,
        };
      }
    } catch (e) {
      if (!(e instanceof ErroDominio)) throw e;
    }
  }
  return (
    <AssistenteImportacaoMatriz
      alvo={alvo}
      voltar={alvo ? `/coordenacao/matriz/${alvo.id}` : "/coordenacao/matriz"}
    />
  );
}
