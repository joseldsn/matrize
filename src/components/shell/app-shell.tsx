import type { Role } from "@prisma/client";

import { db } from "@/lib/db";

import { Casca } from "./casca";

export interface AppShellProps {
  usuarioId: string;
  role: Role;
  nome: string;
  semNavegacao?: boolean;
  children: React.ReactNode;
}

export async function AppShell({ usuarioId, role, nome, semNavegacao, children }: AppShellProps) {
  const dados = await db.usuario.findUnique({
    where: { id: usuarioId },
    select: {
      email: true,
      cursoAtual: { select: { nome: true } },
      matrizCurricular: { select: { nome: true } },
      coordenacoes: {
        where: { ativa: true },
        select: { curso: { select: { nome: true } } },
        orderBy: { curso: { nome: "asc" } },
      },
    },
  });

  let curso: string | undefined;
  let contexto: string | undefined;
  let semVinculo = false;
  if (role === "ALUNO") {
    curso = dados?.cursoAtual?.nome;
    contexto = [curso, dados?.matrizCurricular?.nome].filter(Boolean).join(" · ") || undefined;
  } else if (role === "COORDENACAO") {
    const cursos = dados?.coordenacoes.map((c) => c.curso.nome) ?? [];
    semVinculo = cursos.length === 0;
    curso = cursos.length ? cursos.join(", ") : undefined;
    contexto = curso;
  }

  return (
    <Casca
      papel={role}
      semVinculo={semVinculo}
      semNavegacao={semNavegacao}
      usuario={{ nome, email: dados?.email ?? "", curso }}
      contexto={contexto}
    >
      {children}
    </Casca>
  );
}
