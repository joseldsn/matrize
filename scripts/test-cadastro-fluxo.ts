// Percorre o cadastro, a confirmação de email e a troca de senha contra o banco local, e apaga a
// conta no fim. Uso: pnpm exec tsx scripts/test-cadastro-fluxo.ts
import { db } from "../src/lib/db";
import {
  cadastrarAluno,
  verificarEmail,
  VERIFICACAO_EMAIL_ATIVA,
} from "../src/modules/registro/service";
import { solicitarReset, redefinirSenha, validarTokenReset } from "../src/modules/recuperar-senha/service";
import { verificarSenha } from "../src/lib/auth/senhas";

const EMAIL = `teste.cadastro.${Date.now()}@ufu.br`;
const SENHA = "TesteMatrize@2026";
const NOVA_SENHA = "OutraSenhaForte@2026";

function ok(msg: string) {
  console.log(`  OK  ${msg}`);
}
function fail(msg: string): never {
  console.error(`  FAIL ${msg}`);
  process.exit(1);
}

async function main() {
  console.log(`\n=== Smoke: cadastro + verificação + reset (${EMAIL}) ===\n`);

  console.log("1) Bloqueio de email não-institucional");
  try {
    await cadastrarAluno({
      nome: "Quem Não Deveria",
      email: "fora@gmail.com",
      senha: SENHA,
    });
    fail("aceitou @gmail.com");
  } catch (err) {
    const msg = (err as Error).message;
    if (msg.includes("@ufu.br")) ok(`rejeitou @gmail.com: "${msg}"`);
    else fail(`erro inesperado: ${msg}`);
  }

  console.log("\n2) Cadastro válido");
  const r = await cadastrarAluno({
    nome: "Aluno Teste",
    email: EMAIL,
    senha: SENHA,
  });
  if (!r.ok) fail("não retornou ok");
  ok(`cadastrou ${EMAIL}`);

  const usuario = await db.usuario.findUnique({ where: { email: EMAIL } });
  if (!usuario) fail("usuário não foi criado no banco");
  if (usuario.role !== "ALUNO") fail(`role errada: ${usuario.role}`);

  if (!VERIFICACAO_EMAIL_ATIVA) {
    if (r.verificacaoPendente) fail("verificacaoPendente deveria ser false");
    if (!usuario.emailVerificadoEm)
      fail("emailVerificadoEm deveria estar preenchido (verificação desligada)");
    const tokenIndevido = await db.emailVerificationToken.findFirst({
      where: { usuarioId: usuario.id },
    });
    if (tokenIndevido) fail("não deveria gerar token com verificação desligada");
    ok("usuário ALUNO criado já verificado, sem token de verificação");
    console.log("\n3-6) Pulados (VERIFICACAO_EMAIL_ATIVA = false)");
  } else {
    if (!r.verificacaoPendente) fail("verificacaoPendente deveria ser true");
    if (usuario.emailVerificadoEm !== null) fail("emailVerificadoEm deveria ser null");
    ok("usuário ALUNO criado com emailVerificadoEm=null");

    console.log("\n3) Token de verificação foi gerado");
    const tokenVerif = await db.emailVerificationToken.findFirst({
      where: { usuarioId: usuario.id, usadoEm: null },
      orderBy: { criadoEm: "desc" },
    });
    if (!tokenVerif) fail("token de verificação não criado");
    if (tokenVerif.expiraEm.getTime() < Date.now()) fail("token já expirado");
    ok(`token gerado, expira em ${Math.round((tokenVerif.expiraEm.getTime() - Date.now()) / 3600000)}h`);

    console.log("\n4) Token de verificação inválido");
    const errado = await verificarEmail("nao-existe-este-token-aqui-mesmo");
    if (errado.ok) fail("aceitou token inválido");
    if (errado.motivo !== "token_invalido") fail(`motivo errado: ${errado.motivo}`);
    ok("rejeitou token inválido");

    console.log("\n5) Token de verificação válido");
    const okVer = await verificarEmail(tokenVerif.token);
    if (!okVer.ok) fail(`falhou: ${JSON.stringify(okVer)}`);
    if (okVer.emailJaEstavaVerificado) fail("disse que já estava verificado, mas era a primeira vez");
    ok("email verificado com sucesso");

    const usuario2 = await db.usuario.findUnique({ where: { email: EMAIL } });
    if (!usuario2?.emailVerificadoEm) fail("emailVerificadoEm não foi setado");
    ok(`emailVerificadoEm = ${usuario2.emailVerificadoEm.toISOString()}`);

    console.log("\n6) Reuso do token marcado como usado");
    const reuso = await verificarEmail(tokenVerif.token);
    if (reuso.ok) fail("aceitou token já usado");
    if (reuso.motivo !== "token_usado") fail(`motivo errado: ${reuso.motivo}`);
    ok("rejeitou token reutilizado");
  }

  console.log("\n7) Solicitar reset de senha");
  const sol = await solicitarReset(EMAIL);
  if (!sol.ok) fail("solicitarReset não retornou ok");
  ok("solicitarReset retornou ok");

  const solInexistente = await solicitarReset("nao.existe@ufu.br");
  if (!solInexistente.ok) fail("não respondeu ok para email inexistente (vaza existência)");
  ok("respondeu ok para email inexistente (anti-enumeração)");

  const tokenReset = await db.passwordResetToken.findFirst({
    where: { usuarioId: usuario.id, usadoEm: null },
    orderBy: { criadoEm: "desc" },
  });
  if (!tokenReset) fail("token de reset não criado");
  ok(`token de reset gerado, expira em ${Math.round((tokenReset.expiraEm.getTime() - Date.now()) / 60000)}min`);

  console.log("\n8) validarTokenReset");
  const val = await validarTokenReset(tokenReset.token);
  if (!val.ok) fail(`token válido foi rejeitado: ${JSON.stringify(val)}`);
  ok("token válido aceito");

  console.log("\n9) Redefinir senha");
  const red = await redefinirSenha({
    token: tokenReset.token,
    senha: NOVA_SENHA,
    confirmarSenha: NOVA_SENHA,
  });
  if (!red.ok) fail(`redefinirSenha falhou: ${JSON.stringify(red)}`);
  ok("senha redefinida");

  const usuario3 = await db.usuario.findUnique({ where: { email: EMAIL } });
  if (!usuario3) fail("usuário sumiu");
  if (await verificarSenha(SENHA, usuario3.senhaHash))
    fail("senha antiga ainda funciona");
  if (!(await verificarSenha(NOVA_SENHA, usuario3.senhaHash)))
    fail("nova senha não funciona");
  ok("hash da nova senha confere; senha antiga inválida");

  console.log("\n10) Reuso do token de reset");
  const reusoReset = await redefinirSenha({
    token: tokenReset.token,
    senha: NOVA_SENHA,
    confirmarSenha: NOVA_SENHA,
  });
  if (reusoReset.ok) fail("aceitou token de reset reutilizado");
  if (reusoReset.motivo !== "token_usado")
    fail(`motivo errado: ${reusoReset.motivo}`);
  ok("rejeitou token de reset reutilizado");

  console.log("\nLimpando...");
  await db.passwordResetToken.deleteMany({ where: { usuarioId: usuario.id } });
  await db.emailVerificationToken.deleteMany({ where: { usuarioId: usuario.id } });
  await db.usuario.delete({ where: { id: usuario.id } });
  ok("usuário e tokens removidos");

  console.log("\n=== TODOS OS CENÁRIOS PASSARAM ===\n");
  await db.$disconnect();
}

main().catch(async (e) => {
  console.error("\nFalha inesperada:", e);
  await db.$disconnect();
  process.exit(1);
});
