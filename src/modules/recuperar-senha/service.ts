// O solicitarReset responde ok em todos os casos, para não revelar se o email tem conta. O token vale
// 1 h, e redefinir a senha invalida os outros tokens pendentes.

import { randomBytes } from "node:crypto";

import { db } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { segundosParaOutroLink } from "@/lib/auth/intervalo-links";
import { gerarHashSenha, verificarSenha } from "@/lib/auth/senhas";
import { enviarEmail, urlBaseApp } from "@/lib/email/enviar";
import { RecursoNaoEncontrado, RegraDeNegocio } from "@/lib/erros";
import { temErros, type ErrosCampos } from "@/lib/formularios";
import { textoDoLimite } from "@/lib/limite-tentativas";
import { consumir, zerar } from "@/lib/limite-tentativas-servidor";
import {
  redefinirSenhaSchema,
  validarTrocaSenha,
  type CampoTrocarSenha,
  type RedefinirSenhaInput,
} from "./schemas";

const VALIDADE_TOKEN_RESET_MINUTOS = 60;

function gerarToken(): string {
  return randomBytes(32).toString("hex");
}

function dataExpiracaoReset(): Date {
  return new Date(Date.now() + VALIDADE_TOKEN_RESET_MINUTOS * 60 * 1000);
}

async function enviarEmailReset(opts: {
  para: string;
  nome: string;
  token: string;
}): Promise<void> {
  const link = `${urlBaseApp()}/redefinir-senha/${opts.token}`;
  await enviarEmail({
    para: opts.para,
    assunto: "Redefinição de senha - Matrize",
    textoSimples: [
      `Olá, ${opts.nome}.`,
      "",
      "Recebemos um pedido para redefinir sua senha no Matrize. Use o link",
      "abaixo para criar uma nova senha:",
      link,
      "",
      `O link expira em ${VALIDADE_TOKEN_RESET_MINUTOS} minutos.`,
      "",
      "Se você não pediu esta redefinição, ignore este email - sua senha",
      "atual continua valendo.",
    ].join("\n"),
    html: `
      <p>Olá, ${opts.nome}.</p>
      <p>Recebemos um pedido para redefinir sua senha no Matrize. Use o link abaixo para criar uma nova senha:</p>
      <p><a href="${link}">${link}</a></p>
      <p>O link expira em ${VALIDADE_TOKEN_RESET_MINUTOS} minutos.</p>
      <p>Se você não pediu esta redefinição, ignore este email - sua senha atual continua valendo.</p>
    `,
  });
}

export async function solicitarReset(emailBruto: string): Promise<{ ok: true }> {
  const email = emailBruto.trim().toLowerCase();
  if (!email) return { ok: true };

  const usuario = await db.usuario.findUnique({ where: { email } });
  if (!usuario || !usuario.ativo) return { ok: true };

  const ultimo = await db.passwordResetToken.findFirst({
    where: { usuarioId: usuario.id },
    orderBy: { criadoEm: "desc" },
    select: { criadoEm: true },
  });
  if (segundosParaOutroLink(ultimo?.criadoEm) > 0) return { ok: true };

  await db.passwordResetToken.updateMany({
    where: { usuarioId: usuario.id, usadoEm: null },
    data: { usadoEm: new Date() },
  });

  const token = gerarToken();
  await db.passwordResetToken.create({
    data: {
      usuarioId: usuario.id,
      token,
      expiraEm: dataExpiracaoReset(),
    },
  });

  // A falha de SMTP vai para o log, e não para a tela, para não revelar que a conta existe.
  try {
    await enviarEmailReset({ para: email, nome: usuario.nome, token });
  } catch (e) {
    console.error("[recuperar-senha] falha ao enviar email de redefinição:", e);
  }
  return { ok: true };
}

export type MotivoLinkInvalido = "token_invalido" | "token_expirado" | "token_usado";

export type ResultadoRedefinicao =
  | { ok: true; email: string }
  | { ok: false; motivo: MotivoLinkInvalido };

export async function redefinirSenha(
  input: RedefinirSenhaInput,
): Promise<ResultadoRedefinicao> {
  const parsed = redefinirSenhaSchema.safeParse(input);
  if (!parsed.success) {
    throw new RegraDeNegocio(parsed.error.errors[0]?.message ?? "Dados inválidos.");
  }
  const { token, senha } = parsed.data;

  const registro = await db.passwordResetToken.findUnique({
    where: { token },
    include: { usuario: { select: { email: true } } },
  });

  if (!registro) return { ok: false, motivo: "token_invalido" };
  if (registro.usadoEm) return { ok: false, motivo: "token_usado" };
  if (registro.expiraEm.getTime() < Date.now())
    return { ok: false, motivo: "token_expirado" };

  const senhaHash = await gerarHashSenha(senha);

  await db.$transaction([
    db.usuario.update({
      where: { id: registro.usuarioId },
      data: { senhaHash, senhaProvisoria: false },
    }),
    db.passwordResetToken.update({
      where: { id: registro.id },
      data: { usadoEm: new Date() },
    }),
    db.passwordResetToken.updateMany({
      where: {
        usuarioId: registro.usuarioId,
        usadoEm: null,
        id: { not: registro.id },
      },
      data: { usadoEm: new Date() },
    }),
  ]);

  return { ok: true, email: registro.usuario.email };
}

export async function validarTokenReset(token: string): Promise<
  | { ok: true; email: string; expiraEm: Date }
  | { ok: false; motivo: MotivoLinkInvalido; email?: string }
> {
  if (!token || typeof token !== "string" || token.length < 16) {
    return { ok: false, motivo: "token_invalido" };
  }
  const registro = await db.passwordResetToken.findUnique({
    where: { token },
    include: { usuario: { select: { email: true } } },
  });
  if (!registro) return { ok: false, motivo: "token_invalido" };
  const email = registro.usuario.email;
  if (registro.usadoEm) return { ok: false, motivo: "token_usado", email };
  if (registro.expiraEm.getTime() < Date.now())
    return { ok: false, motivo: "token_expirado", email };
  return { ok: true, email, expiraEm: registro.expiraEm };
}

export async function pedirNovoLinkRedefinicao(token: string): Promise<string | null> {
  if (!token || token.length < 16) return null;
  const registro = await db.passwordResetToken.findUnique({
    where: { token },
    select: { usuario: { select: { email: true } } },
  });
  if (!registro) return null;
  await solicitarReset(registro.usuario.email);
  return registro.usuario.email;
}

export type ResultadoTrocaSenha = { ok: true } | { ok: false; erros: ErrosCampos<CampoTrocarSenha> };

export async function trocarSenha(
  usuarioId: string,
  valores: Record<CampoTrocarSenha, string>,
): Promise<ResultadoTrocaSenha> {
  const erros = validarTrocaSenha(valores);
  if (temErros(erros)) return { ok: false, erros };

  const usuario = await db.usuario.findUnique({ where: { id: usuarioId }, select: { senhaHash: true, ativo: true } });
  if (!usuario?.ativo) throw new RecursoNaoEncontrado("Usuário");
  const limite = await consumir("senha-atual.conta", usuarioId);
  if (!limite.pode) return { ok: false, erros: { senhaAtual: textoDoLimite(limite.esperaMin) } };
  if (!(await verificarSenha(valores.senhaAtual, usuario.senhaHash))) {
    return { ok: false, erros: { senhaAtual: "Senha atual incorreta." } };
  }
  await zerar("senha-atual.conta", usuarioId);

  const senhaHash = await gerarHashSenha(valores.senha);
  await db.$transaction([
    db.usuario.update({ where: { id: usuarioId }, data: { senhaHash, senhaProvisoria: false } }),
    db.passwordResetToken.updateMany({ where: { usuarioId, usadoEm: null }, data: { usadoEm: new Date() } }),
  ]);
  await auditar({ usuarioId, acao: "senha.definir", entidade: "Usuario", entidadeId: usuarioId });
  return { ok: true };
}
