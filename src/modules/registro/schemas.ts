import { z } from "zod";

import { emailEhInstitucional } from "@/lib/auth/dominios";
import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";

export const cadastroAlunoSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, { message: "Informe seu nome completo." })
    .max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email({ message: "Informe um email válido." })
    .max(255),
  senha: z
    .string()
    .min(8, { message: "A senha precisa ter ao menos 8 caracteres." })
    .max(255),
});

export type CadastroAlunoInput = z.infer<typeof cadastroAlunoSchema>;

export const CAMPOS_CADASTRO = ["nome", "email", "senha"] as const;
export type CampoCadastro = (typeof CAMPOS_CADASTRO)[number];

export const MSG_EMAIL_FORA_DO_DOMINIO = "Use o email @ufu.br.";

export function validarCadastro(v: Record<CampoCadastro, string>): ErrosCampos<CampoCadastro> {
  const r = cadastroAlunoSchema.safeParse(v);
  const erros = r.success ? {} : errosPorCampo<CampoCadastro>(r.error);
  if (!erros.email && !emailEhInstitucional(v.email)) erros.email = MSG_EMAIL_FORA_DO_DOMINIO;
  return erros;
}

export const reenvioVerificacaoSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email({ message: "Informe um email válido." })
    .max(255),
});

export type ReenvioVerificacaoInput = z.infer<typeof reenvioVerificacaoSchema>;
