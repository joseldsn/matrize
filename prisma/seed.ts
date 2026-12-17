import bcrypt from "bcryptjs";
import { PrismaClient, Role } from "@prisma/client";

import { emailEhInstitucional } from "../src/lib/auth/dominios";

const prisma = new PrismaClient();

const SENHA_DEMO_COORDENACAO = "MatrizeCoord123!";
const SENHA_DEMO_ALUNO = "MatrizeAluno123!";

interface UsuarioSeed {
  email: string;
  senha: string;
  nome: string;
  role: Role;
  cursoAtualId?: string | null;
}

async function upsertUsuario({ email, senha, nome, role, cursoAtualId }: UsuarioSeed) {
  const emailNormalizado = email.trim().toLowerCase();

  if (!emailEhInstitucional(emailNormalizado)) {
    throw new Error(`Email não institucional: ${emailNormalizado}`);
  }
  if (senha.length < 8) {
    throw new Error(`Senha curta para ${emailNormalizado}.`);
  }

  const existente = await prisma.usuario.findUnique({ where: { email: emailNormalizado } });
  if (existente) {
    console.log(`[seed] ${role} já existe: ${emailNormalizado}.`);
    return existente;
  }

  const senhaHash = await bcrypt.hash(senha, 12);
  const usuario = await prisma.usuario.create({
    data: {
      email: emailNormalizado,
      senhaHash,
      nome,
      role,
      ativo: true,
      emailVerificadoEm: new Date(),
      primeirosPassosEm: new Date(),
      cursoAtualId: cursoAtualId ?? null,
    },
  });

  console.log(`[seed] ${role} criado: ${usuario.email}.`);
  return usuario;
}

async function main() {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? "").trim().toLowerCase();
  const adminSenha = process.env.SEED_ADMIN_SENHA ?? "";
  const adminNome = (process.env.SEED_ADMIN_NOME ?? "").trim();

  if (!adminEmail || !adminSenha || !adminNome) {
    throw new Error(
      "Defina SEED_ADMIN_EMAIL, SEED_ADMIN_SENHA e SEED_ADMIN_NOME no .env antes de rodar o seed.",
    );
  }

  await upsertUsuario({
    email: adminEmail,
    senha: adminSenha,
    nome: adminNome,
    role: Role.ADMIN_GERAL,
  });

  const universidade = await prisma.universidade.upsert({
    where: { sigla: "UFU" },
    create: {
      nome: "Universidade Federal de Uberlândia",
      sigla: "UFU",
      cidade: "Uberlândia",
      estado: "MG",
    },
    update: {},
  });
  console.log(`[seed] Universidade demo: ${universidade.sigla} (${universidade.id}).`);

  const cursoExistente = await prisma.curso.findFirst({
    where: { universidadeId: universidade.id, nome: "Sistemas de Informação" },
  });
  const curso = cursoExistente
    ? cursoExistente
    : await prisma.curso.create({
        data: {
          universidadeId: universidade.id,
          nome: "Sistemas de Informação",
          codigo: "SI",
          grau: "Bacharelado",
          turno: "Integral",
          campus: "Santa Mônica",
        },
      });
  console.log(`[seed] Curso demo: ${curso.nome} (${curso.id}).`);

  const coordUsuario = await upsertUsuario({
    email: "coord@ufu.br",
    senha: SENHA_DEMO_COORDENACAO,
    nome: "Coordenação Demo",
    role: Role.COORDENACAO,
  });

  const vinculoExistente = await prisma.coordenacaoCurso.findFirst({
    where: { usuarioId: coordUsuario.id, cursoId: curso.id },
  });
  if (!vinculoExistente) {
    await prisma.coordenacaoCurso.create({
      data: { usuarioId: coordUsuario.id, cursoId: curso.id },
    });
    console.log(`[seed] CoordenacaoCurso criada: ${coordUsuario.email} -> ${curso.nome}.`);
  } else {
    console.log(`[seed] CoordenacaoCurso já existe: ${coordUsuario.email} -> ${curso.nome}.`);
  }

  const alunoDemo = await upsertUsuario({
    email: "aluno@ufu.br",
    senha: SENHA_DEMO_ALUNO,
    nome: "Aluno Demo",
    role: Role.ALUNO,
    cursoAtualId: curso.id,
  });

  console.log("\n[seed] Senhas de teste (apenas em desenvolvimento):");
  console.log(`  ADMIN_GERAL:  ${adminEmail} / definida em SEED_ADMIN_SENHA`);
  console.log(`  COORDENACAO:  coord@ufu.br / ${SENHA_DEMO_COORDENACAO}`);
  console.log(`  ALUNO:        aluno@ufu.br / ${SENHA_DEMO_ALUNO}`);

  const modoDemo = process.env.SEED_DEMO?.trim().toLowerCase();
  if (modoDemo === "full" || modoDemo === "reset") {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "SEED_DEMO bloqueado em produção. Rode em desenvolvimento (NODE_ENV != production).",
      );
    }
    const { seedDemo } = await import("./seed-demo");
    await seedDemo({
      prisma,
      cursoId: curso.id,
      alunoId: alunoDemo.id,
      modo: modoDemo,
    });
  } else {
    console.log("[seed] dados demo não criados (SEED_DEMO ausente).");
  }
}

main()
  .catch((erro) => {
    console.error("[seed] Falha:", erro);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
