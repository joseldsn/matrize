// O JWT da sessão não sabe se a conta ainda existe. A cada leitura, o callback `jwt` do Auth.js aplica
// esta regra, e a conta apagada, desativada ou com outro perfil perde a sessão.
import type { Role } from "@prisma/client";

export interface ContaDaSessao {
  ativo: boolean;
  role: Role;
}

export function sessaoVale(conta: ContaDaSessao | null, role: Role | undefined): boolean {
  return Boolean(conta?.ativo && conta.role === role);
}
