import { z } from "zod";

import { DOMINIOS_INSTITUCIONAIS } from "@/lib/auth/dominios";

const dominiosLista = DOMINIOS_INSTITUCIONAIS.join(", ");

export const novaCoordenacaoSchema = z.discriminatedUnion("modo", [
  z.object({
    modo: z.literal("novoUsuario"),
    cursoId: z.string().uuid("Selecione um curso."),
    nome: z.string().trim().min(2, "Informe o nome.").max(255),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Informe um email válido.")
      .refine(
        (e) => DOMINIOS_INSTITUCIONAIS.some((d) => e.endsWith(d)),
        `Email precisa ser institucional (${dominiosLista}).`,
      ),
    senha: z
      .string()
      .min(8, "A senha precisa ter ao menos 8 caracteres.")
      .max(255),
  }),
  z.object({
    modo: z.literal("usuarioExistente"),
    cursoId: z.string().uuid("Selecione um curso."),
    usuarioId: z.string().uuid("Escolha a conta."),
  }),
]);

export type NovaCoordenacaoInput = z.infer<typeof novaCoordenacaoSchema>;
