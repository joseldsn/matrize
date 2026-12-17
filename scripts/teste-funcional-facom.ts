// Confere, no banco local com os dados da FACOM, a permissão entre cursos e a duplicação e a
// exclusão de matriz. Uso: pnpm exec tsx scripts/teste-funcional-facom.ts

import { PrismaClient } from "@prisma/client";
import { duplicarMatriz, excluirMatriz } from "../src/modules/matrizes/service";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const coord = await prisma.usuario.findUnique({
    where: { email: "coord@ufu.br" },
    select: { id: true },
  });
  if (!coord) throw new Error("coord demo ausente (rode pnpm db:seed).");
  const bsi = await prisma.matrizCurricular.findFirst({
    where: { anoInicio: 2022, curso: { nome: "Sistemas de Informação" } },
    select: { id: true },
  });
  const bcc = await prisma.matrizCurricular.findFirst({
    where: { anoInicio: 2023, curso: { nome: "Ciência da Computação" } },
    select: { id: true },
  });
  if (!bsi || !bcc) throw new Error("matrizes do dataset ausentes (rode pnpm db:facom:aplicar).");

  try {
    await duplicarMatriz(bcc.id, coord.id, { novoNome: "Cópia indevida", novoAnoInicio: 2098 });
    console.log("FALHOU: duplicação do BCC deveria ser negada");
    process.exitCode = 1;
  } catch (e) {
    console.log("OK permissão: duplicar matriz do BCC negada ->", (e as Error).constructor.name);
  }

  const copia = await duplicarMatriz(bsi.id, coord.id, {
    novoNome: "BSI 2022-2 (cópia de teste)",
    novoAnoInicio: 2097,
  });
  const [nDisc, nPre] = await Promise.all([
    prisma.disciplina.count({ where: { matrizCurricularId: copia.id } }),
    prisma.preRequisitoDisciplina.count({ where: { matrizCurricularId: copia.id } }),
  ]);
  console.log(`OK duplicar: ${nDisc} disciplinas e ${nPre} pré-requisitos na cópia (esperado 89/27)`);

  await excluirMatriz(copia.id, coord.id);
  console.log("OK excluir: cópia de teste removida");
}

main()
  .catch((e) => {
    console.error("Falha:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
