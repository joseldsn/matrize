import { randomBytes } from "node:crypto";

import { db } from "@/lib/db";
import { emailEhInstitucional } from "@/lib/auth/dominios";
import { segundosParaOutroLink } from "@/lib/auth/intervalo-links";
import { gerarHashSenha } from "@/lib/auth/senhas";
import { enviarEmail, urlBaseApp } from "@/lib/email/enviar";
import { RegraDeNegocio } from "@/lib/erros";
import {
  cadastroAlunoSchema,
  type CadastroAlunoInput,
} from "./schemas";

const VALIDADE_TOKEN_VERIFICACAO_HORAS = 24;

const MSG_FALHA_EMAIL =
  "Não foi possível enviar o email de confirmação agora. Tente de novo em alguns minutos.";

/**
 * Lê VERIFICACAO_EMAIL_ATIVA ("true" ou "false"). Sem a variável, a confirmação fica ligada quando há
 * SMTP_HOST, porque sem servidor de email o link nunca chegaria e o aluno ficaria preso no login.
 */
export function verificacaoEmailAtiva(): boolean {
  const valor = process.env.VERIFICACAO_EMAIL_ATIVA?.trim().toLowerCase();
  if (valor === "true") return true;
  if (valor === "false") return false;
  return Boolean(process.env.SMTP_HOST);
}

async function ultimoLinkVerificacao(usuarioId: string): Promise<Date | null> {
  const ultimo = await db.emailVerificationToken.findFirst({
    where: { usuarioId },
    orderBy: { criadoEm: "desc" },
    select: { criadoEm: true },
  });
  return ultimo?.criadoEm ?? null;
}

function gerarToken(): string {
  return randomBytes(32).toString("hex");
}

function dataExpiracaoVerificacao(): Date {
  const agora = new Date();
  return new Date(agora.getTime() + VALIDADE_TOKEN_VERIFICACAO_HORAS * 3600 * 1000);
}

async function enviarEmailVerificacao(opts: {
  para: string;
  nome: string;
  token: string;
}): Promise<void> {
  const link = `${urlBaseApp()}/verificar-email/${opts.token}`;
  await enviarEmail({
    para: opts.para,
    assunto: "Confirme seu email no Matrize",
    textoSimples: [
      `Olá, ${opts.nome}.`,
      "",
      "Clique no link abaixo para confirmar seu email e ativar sua conta no Matrize:",
      link,
      "",
      `O link expira em ${VALIDADE_TOKEN_VERIFICACAO_HORAS} horas.`,
      "",
      "Se você não criou esta conta, ignore este email.",
    ].join("\n"),
    html: `
      <p>Olá, ${opts.nome}.</p>
      <p>Clique no link abaixo para confirmar seu email e ativar sua conta no Matrize:</p>
      <p><a href="${link}">${link}</a></p>
      <p>O link expira em ${VALIDADE_TOKEN_VERIFICACAO_HORAS} horas.</p>
      <p>Se você não criou esta conta, ignore este email.</p>
    `,
  });
}

export type ResultadoCadastro = {
  ok: true;
  emailUsado: string;
  verificacaoPendente: boolean;
  contaNova: boolean;
};

/**
 * Se o email já tem cadastro, reenvia o link (quando ainda não foi verificado) ou só responde ok. Com
 * a confirmação ligada, a tela não diz qual dos casos aconteceu, para não revelar quem tem conta.
 */
export async function cadastrarAluno(
  input: CadastroAlunoInput,
): Promise<ResultadoCadastro> {
  const parsed = cadastroAlunoSchema.safeParse(input);
  if (!parsed.success) {
    throw new RegraDeNegocio(parsed.error.errors[0]?.message ?? "Dados inválidos.");
  }

  const { nome, email, senha } = parsed.data;
  const verificar = verificacaoEmailAtiva();

  if (!emailEhInstitucional(email)) {
    throw new RegraDeNegocio(
      "O cadastro é restrito a emails institucionais (@ufu.br).",
    );
  }

  const existente = await db.usuario.findUnique({ where: { email } });

  if (existente) {
    // A conta já existe, mas a tela não diz isso. O email só sai de novo se a conta ainda não foi
    // verificada, para não mandar spam a contas ativas.
    if (!existente.emailVerificadoEm && existente.ativo) {
      if (verificar && segundosParaOutroLink(await ultimoLinkVerificacao(existente.id)) === 0) {
        await db.emailVerificationToken.updateMany({
          where: { usuarioId: existente.id, usadoEm: null },
          data: { usadoEm: new Date() },
        });
        const token = gerarToken();
        await db.emailVerificationToken.create({
          data: {
            usuarioId: existente.id,
            token,
            expiraEm: dataExpiracaoVerificacao(),
          },
        });
        try {
          await enviarEmailVerificacao({ para: email, nome: existente.nome, token });
        } catch (e) {
          console.error("[cadastro] falha ao reenviar email de verificação:", e);
          throw new RegraDeNegocio(MSG_FALHA_EMAIL);
        }
      } else if (!verificar) {
        await db.usuario.update({
          where: { id: existente.id },
          data: { emailVerificadoEm: new Date() },
        });
      }
    }
    return { ok: true, emailUsado: email, verificacaoPendente: verificar, contaNova: false };
  }

  const senhaHash = await gerarHashSenha(senha);

  const usuario = await db.usuario.create({
    data: {
      email,
      nome,
      senhaHash,
      role: "ALUNO",
      emailVerificadoEm: verificar ? null : new Date(),
    },
  });

  if (verificar) {
    const token = gerarToken();
    await db.emailVerificationToken.create({
      data: {
        usuarioId: usuario.id,
        token,
        expiraEm: dataExpiracaoVerificacao(),
      },
    });

    try {
      await enviarEmailVerificacao({ para: email, nome, token });
    } catch (e) {
      // Sem o email, a conta ficaria presa e a senha escolhida agora seria ignorada numa nova tentativa.
      // Por isso a criação é desfeita (o token cai junto, em cascata), e o aluno pode tentar de novo.
      console.error("[cadastro] falha ao enviar email de verificação:", e);
      await db.usuario.delete({ where: { id: usuario.id } });
      throw new RegraDeNegocio(MSG_FALHA_EMAIL);
    }
  }

  return { ok: true, emailUsado: email, verificacaoPendente: verificar, contaNova: true };
}

export type MotivoLinkInvalido = "token_invalido" | "token_expirado" | "token_usado";

export type ResultadoVerificacao =
  | { ok: true; emailJaEstavaVerificado: boolean; email: string }
  | {
      ok: false;
      motivo: MotivoLinkInvalido;
      email?: string;
      contaConfirmada?: boolean;
    };

export async function verificarEmail(token: string): Promise<ResultadoVerificacao> {
  if (!token || typeof token !== "string" || token.length < 16) {
    return { ok: false, motivo: "token_invalido" };
  }

  const registro = await db.emailVerificationToken.findUnique({
    where: { token },
    include: { usuario: true },
  });

  if (!registro) return { ok: false, motivo: "token_invalido" };
  const dono = { email: registro.usuario.email, contaConfirmada: registro.usuario.emailVerificadoEm !== null };
  if (registro.usadoEm) return { ok: false, motivo: "token_usado", ...dono };
  if (registro.expiraEm.getTime() < Date.now())
    return { ok: false, motivo: "token_expirado", ...dono };

  const jaVerificado = registro.usuario.emailVerificadoEm !== null;

  await db.$transaction([
    db.usuario.update({
      where: { id: registro.usuarioId },
      data: { emailVerificadoEm: jaVerificado ? registro.usuario.emailVerificadoEm : new Date() },
    }),
    db.emailVerificationToken.update({
      where: { id: registro.id },
      data: { usadoEm: new Date() },
    }),
  ]);

  return { ok: true, emailJaEstavaVerificado: jaVerificado, email: registro.usuario.email };
}

export async function reenviarVerificacao(emailBruto: string): Promise<{ ok: true }> {
  if (!verificacaoEmailAtiva()) return { ok: true };

  const email = emailBruto.trim().toLowerCase();
  if (!email) return { ok: true };

  const usuario = await db.usuario.findUnique({ where: { email } });
  if (!usuario || !usuario.ativo || usuario.emailVerificadoEm) {
    return { ok: true };
  }
  if (segundosParaOutroLink(await ultimoLinkVerificacao(usuario.id)) > 0) return { ok: true };

  await db.emailVerificationToken.updateMany({
    where: { usuarioId: usuario.id, usadoEm: null },
    data: { usadoEm: new Date() },
  });
  const token = gerarToken();
  await db.emailVerificationToken.create({
    data: {
      usuarioId: usuario.id,
      token,
      expiraEm: dataExpiracaoVerificacao(),
    },
  });

  // A falha de SMTP vai para o log, e não para a tela, para não revelar que a conta existe.
  try {
    await enviarEmailVerificacao({ para: email, nome: usuario.nome, token });
  } catch (e) {
    console.error("[cadastro] falha ao reenviar email de verificação:", e);
  }
  return { ok: true };
}

export async function pedirNovoLinkVerificacao(token: string): Promise<string | null> {
  if (!token || token.length < 16) return null;
  const registro = await db.emailVerificationToken.findUnique({
    where: { token },
    select: { usuario: { select: { email: true } } },
  });
  if (!registro) return null;
  await reenviarVerificacao(registro.usuario.email);
  return registro.usuario.email;
}
