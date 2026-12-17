// Senhas com bcrypt de custo 12. O @node-rs/bcrypt calcula fora do event loop, enquanto o bcryptjs,
// em JS puro, trava o processo durante uma leva de logins. Os hashes valem nos dois sentidos ($2a$ do
// bcryptjs, usado nas sementes, e $2b$ deste), e os dois cortam a senha em 72 bytes.

import { hash, verify } from "@node-rs/bcrypt";

const BCRYPT_COST = 12;

export async function gerarHashSenha(senha: string): Promise<string> {
  return hash(senha, BCRYPT_COST);
}

/** Um hash malformado conta como senha errada, porque o @node-rs/bcrypt devolve false sem lançar exceção. */
export async function verificarSenha(senha: string, hashSalvo: string): Promise<boolean> {
  return verify(senha, hashSalvo);
}
