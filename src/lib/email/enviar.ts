// Sem SMTP_HOST, o email é impresso no console em vez de enviado. Em desenvolvimento, o Mailhog do
// docker-compose.yml recebe tudo em http://localhost:8026.

import nodemailer, { type Transporter } from "nodemailer";

type EmailParams = {
  para: string;
  assunto: string;
  textoSimples: string;
  html: string;
};

let transporterCache: Transporter | null = null;

function obterTransporter(): Transporter | null {
  if (transporterCache) return transporterCache;

  const host = process.env.SMTP_HOST;
  if (!host) return null;

  const port = Number(process.env.SMTP_PORT ?? 1025);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const secure = process.env.SMTP_SECURE === "true";

  transporterCache = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user && pass ? { user, pass } : undefined,
    ignoreTLS: !secure,
  });

  return transporterCache;
}

export async function enviarEmail(params: EmailParams): Promise<void> {
  const from = process.env.MAIL_FROM ?? "Matrize <nao-responda@matrize.local>";
  const transporter = obterTransporter();

  if (!transporter) {
    console.warn(
      "[email] SMTP_HOST não configurado. Email não enviado de verdade.",
    );
    console.info(
      `[email] Para: ${params.para}\n        Assunto: ${params.assunto}\n        ${params.textoSimples}`,
    );
    return;
  }

  await transporter.sendMail({
    from,
    to: params.para,
    subject: params.assunto,
    text: params.textoSimples,
    html: params.html,
  });
}

export function urlBaseApp(): string {
  return process.env.APP_URL?.replace(/\/$/, "") ?? "http://localhost:3010";
}
