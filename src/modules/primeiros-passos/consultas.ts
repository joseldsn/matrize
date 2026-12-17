// Lê do banco a cada visita, e não da sessão, porque o JWT só é montado no login.
import { db } from "@/lib/db";

export interface SituacaoDaConta {
  email: string;
  primeirosPassosEm: Date | null;
  senhaProvisoria: boolean;
}

export async function situacaoDaConta(usuarioId: string): Promise<SituacaoDaConta | null> {
  return db.usuario.findUnique({
    where: { id: usuarioId },
    select: { email: true, primeirosPassosEm: true, senhaProvisoria: true },
  });
}
