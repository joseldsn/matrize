import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { cache } from "react";
import { z } from "zod";

import { db } from "@/lib/db";
import { sessaoVale, type ContaDaSessao } from "@/lib/auth/sessao-vale";
import { verificarSenha } from "@/lib/auth/senhas";
import { contaNoIp, ipDoPedido } from "@/lib/limite-tentativas";
import { consumir, devolver, zerar } from "@/lib/limite-tentativas-servidor";
import type { Role } from "@prisma/client";

/**
 * Lê a conta da sessão uma vez por requisição. Se o banco não responder, devolve "indisponivel" e a
 * sessão continua, para que uma falha passageira não deslogue ninguém.
 */
const contaDaSessao = cache(async (id: string): Promise<ContaDaSessao | null | "indisponivel"> => {
  try {
    return await db.usuario.findUnique({ where: { id }, select: { ativo: true, role: true } });
  } catch {
    return "indisponivel";
  }
});

const credenciaisSchema = z.object({
  email: z.string().email().max(255),
  senha: z.string().min(1).max(255),
});

export class MuitasTentativas extends CredentialsSignin {
  code = "muitas-tentativas";
  constructor(public readonly esperaMin: number) {
    super();
  }
}

/**
 * Login que não pôde ser conferido porque o banco não respondeu. Sem esta classe, o Auth.js mostraria
 * "Email ou senha inválidos.", e cada nova tentativa contaria para o limite do IP.
 */
export class SistemaOcupado extends CredentialsSignin {
  code = "sistema-ocupado";
}

async function devolverContadas(contadas: Array<Parameters<typeof devolver>>) {
  await Promise.allSettled(contadas.map(([tipo, valor]) => devolver(tipo, valor)));
}

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role;
      nome: string;
      cursoAtualId: string | null;
      emailVerificado: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    id?: string;
    role: Role;
    nome: string;
    cursoAtualId: string | null;
    emailVerificado: boolean;
  }
}

/**
 * Campos extras do JWT. O `declare module` não alcança o tipo JWT do @auth/core neste projeto, então o
 * tipo é local e os callbacks fazem a conversão.
 */
type CamposExtraJWT = {
  id: string;
  role: Role;
  nome: string;
  cursoAtualId: string | null;
  emailVerificado: boolean;
};

export const { auth, handlers, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [
    Credentials({
      name: "Credenciais",
      credentials: {
        email: { label: "Email", type: "email" },
        senha: { label: "Senha", type: "password" },
      },
      authorize: async (raw, request) => {
        const parsed = credenciaisSchema.safeParse(raw);
        if (!parsed.success) return null;

        const email = parsed.data.email.trim().toLowerCase();
        const senha = parsed.data.senha;

        const ip = ipDoPedido(request.headers);
        const conta = contaNoIp(email, ip);
        const chaves: Array<Parameters<typeof devolver>> = [
          ["login.conta", conta],
          ["login.ip", ip],
        ];
        const contagem = await Promise.allSettled(
          chaves.map(([tipo, valor]) => consumir(tipo, valor)),
        );
        if (contagem.some((c) => c.status === "rejected")) {
          console.error("[login] limite de tentativas sem banco", contagem);
          await devolverContadas(chaves.filter((_, i) => contagem[i].status === "fulfilled"));
          throw new SistemaOcupado();
        }
        const esperas = contagem.flatMap((c) =>
          c.status === "fulfilled" && !c.value.pode ? [c.value.esperaMin] : [],
        );
        if (esperas.length) throw new MuitasTentativas(Math.max(...esperas));

        let usuario;
        try {
          usuario = await db.usuario.findUnique({ where: { email } });
        } catch (erro) {
          console.error("[login] conta sem banco", erro);
          await devolverContadas(chaves);
          throw new SistemaOcupado();
        }
        if (!usuario || !usuario.ativo) return null;

        const senhaOk = await verificarSenha(senha, usuario.senhaHash);
        if (!senhaOk) return null;

        // Com a senha certa, a contagem da conta zera e o IP recebe a tentativa de volta. Se o banco falhar
        // aqui, o login vale mesmo assim, porque a senha já foi conferida.
        await Promise.allSettled([zerar("login.conta", conta), devolver("login.ip", ip)]);

        if (usuario.role === "ALUNO" && !usuario.emailVerificadoEm) return null;

        return {
          id: usuario.id,
          email: usuario.email,
          name: usuario.nome,
          nome: usuario.nome,
          role: usuario.role,
          cursoAtualId: usuario.cursoAtualId,
          emailVerificado: usuario.emailVerificadoEm !== null,
        };
      },
    }),
  ],
  callbacks: {
    jwt: async ({ token, user }) => {
      const t = token as typeof token & Partial<CamposExtraJWT>;
      if (user) {
        t.id = user.id ?? token.sub ?? "";
        t.role = user.role;
        t.nome = user.nome;
        t.cursoAtualId = user.cursoAtualId;
        t.emailVerificado = user.emailVerificado;
        return t;
      }
      // Devolver null apaga o cookie, e o middleware leva ao login. Sem isso, a sessão de uma conta que não
      // existe neste banco abriria as telas e quebraria na primeira gravação.
      if (!t.id) return null;
      const conta = await contaDaSessao(t.id);
      if (conta !== "indisponivel" && !sessaoVale(conta, t.role)) return null;
      return t;
    },
    session: ({ session, token }) => {
      const t = token as typeof token & CamposExtraJWT;
      session.user.id = t.id;
      session.user.role = t.role;
      session.user.nome = t.nome;
      session.user.cursoAtualId = t.cursoAtualId;
      session.user.emailVerificado = t.emailVerificado;
      return session;
    },
  },
});
