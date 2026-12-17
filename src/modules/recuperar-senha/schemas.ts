import { z } from "zod";

import { errosPorCampo, type ErrosCampos } from "@/lib/formularios";

export const solicitarResetSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email({ message: "Informe um email válido." })
    .max(255),
});

export type SolicitarResetInput = z.infer<typeof solicitarResetSchema>;

export const redefinirSenhaSchema = z
  .object({
    token: z.string().min(16, { message: "Link inválido." }).max(255),
    senha: z
      .string()
      .min(8, { message: "A senha precisa ter ao menos 8 caracteres." })
      .max(255),
    confirmarSenha: z.string().min(1, { message: "Confirme a nova senha." }).max(255),
  })
  .refine((d) => d.senha === d.confirmarSenha, {
    message: "As senhas não conferem.",
    path: ["confirmarSenha"],
  });

export type RedefinirSenhaInput = z.infer<typeof redefinirSenhaSchema>;

export const CAMPOS_NOVA_SENHA = ["senha", "confirmarSenha"] as const;
export type CampoNovaSenha = (typeof CAMPOS_NOVA_SENHA)[number];

const novaSenhaSchema = redefinirSenhaSchema.innerType().pick({ senha: true, confirmarSenha: true });

export function validarNovaSenha(v: Record<CampoNovaSenha, string>): ErrosCampos<CampoNovaSenha> {
  const r = novaSenhaSchema.safeParse(v);
  const erros = r.success ? {} : errosPorCampo<CampoNovaSenha>(r.error);
  if (!erros.confirmarSenha && v.confirmarSenha && v.senha !== v.confirmarSenha) {
    erros.confirmarSenha = "As senhas não conferem.";
  }
  return erros;
}

export const CAMPOS_TROCAR_SENHA = ["senhaAtual", "senha", "confirmarSenha"] as const;
export type CampoTrocarSenha = (typeof CAMPOS_TROCAR_SENHA)[number];

export function validarTrocaSenha(v: Record<CampoTrocarSenha, string>): ErrosCampos<CampoTrocarSenha> {
  const erros: ErrosCampos<CampoTrocarSenha> = {};
  if (!v.senhaAtual) erros.senhaAtual = "Informe a senha atual.";
  Object.assign(erros, validarNovaSenha(v));
  if (v.senhaAtual && !erros.senha && v.senha === v.senhaAtual) erros.senha = "A nova senha precisa ser diferente da atual.";
  return erros;
}
