// Exercita mover e promover disciplinas no quadro da matriz contra o banco local, usando a
// coordenação fictícia do pnpm db:ficticios:aplicar. Uso: pnpm exec tsx scripts/smoke-e2.ts
import { PrismaClient, StatusMatriz, TipoDisciplina } from "@prisma/client";

import {
  moverDisciplinaVisual,
  reordenarColuna,
} from "../src/modules/disciplinas/service";
import {
  aplicarVisualComoOficial,
  publicarMatriz,
} from "../src/modules/matrizes/service";

const db = new PrismaClient();

interface ColunaSnapshot {
  codigo: string;
  periodoVisual: number;
  ordemVisual: number;
  periodoRecomendado: number;
}

async function snapshot(matrizId: string): Promise<ColunaSnapshot[]> {
  const lista = await db.disciplina.findMany({
    where: { matrizCurricularId: matrizId },
    orderBy: [{ periodoVisual: "asc" }, { ordemVisual: "asc" }],
    select: {
      codigo: true,
      periodoVisual: true,
      ordemVisual: true,
      periodoRecomendado: true,
    },
  });
  return lista;
}

function imprimir(rotulo: string, snap: ColunaSnapshot[]) {
  console.log(`\n[${rotulo}]`);
  for (const s of snap) {
    console.log(
      `  ${s.codigo}  pv=${s.periodoVisual} ord=${s.ordemVisual}  pRec=${s.periodoRecomendado}`,
    );
  }
}

function assertEq<T>(rotulo: string, esperado: T, obtido: T) {
  const eOk = JSON.stringify(esperado) === JSON.stringify(obtido);
  console.log(`  ${eOk ? "OK " : "FAIL"} ${rotulo}`);
  if (!eOk) {
    console.log(`       esperado: ${JSON.stringify(esperado)}`);
    console.log(`       obtido:   ${JSON.stringify(obtido)}`);
    process.exitCode = 1;
  }
}

async function main() {
  const coord = await db.usuario.findUniqueOrThrow({ where: { email: "coord.teste@ufu.br" } });
  const cursoId = (await db.coordenacaoCurso.findFirstOrThrow({
    where: { usuarioId: coord.id, ativa: true },
    select: { cursoId: true },
  })).cursoId;

  await db.matrizCurricular.deleteMany({
    where: { cursoId, nome: { startsWith: "[smoke-e2]" } },
  });

  const matriz = await db.matrizCurricular.create({
    data: { cursoId, nome: "[smoke-e2] Matriz", anoInicio: 2099 },
  });

  const codigos = [
    { codigo: "S1A", periodo: 1 },
    { codigo: "S1B", periodo: 1 },
    { codigo: "S1C", periodo: 1 },
    { codigo: "S2A", periodo: 2 },
    { codigo: "S2B", periodo: 2 },
    { codigo: "S3A", periodo: 3 },
  ];
  for (const c of codigos) {
    const ultima = await db.disciplina.findFirst({
      where: { matrizCurricularId: matriz.id, periodoVisual: c.periodo },
      orderBy: { ordemVisual: "desc" },
      select: { ordemVisual: true },
    });
    const proxima = ultima ? ultima.ordemVisual + 1 : 0;
    await db.disciplina.create({
      data: {
        matrizCurricularId: matriz.id,
        codigo: c.codigo,
        nome: c.codigo,
        periodoRecomendado: c.periodo,
        periodoVisual: c.periodo,
        ordemVisual: proxima,
        cargaHoraria: 60,
        tipo: TipoDisciplina.OBRIGATORIA,
      },
    });
  }

  imprimir("Estado inicial", await snapshot(matriz.id));

  const s1c = await db.disciplina.findFirstOrThrow({
    where: { matrizCurricularId: matriz.id, codigo: "S1C" },
  });
  await moverDisciplinaVisual(s1c.id, coord.id, 1, 0);
  const aposIntra = await snapshot(matriz.id);
  imprimir("Após mover S1C para topo da coluna 1", aposIntra);

  console.log("\n[Asserts: mover dentro da coluna]");
  const col1 = aposIntra
    .filter((d) => d.periodoVisual === 1)
    .map((d) => `${d.codigo}@${d.ordemVisual}`);
  assertEq("ordem da coluna 1", ["S1C@0", "S1A@1", "S1B@2"], col1);

  const s2b = await db.disciplina.findFirstOrThrow({
    where: { matrizCurricularId: matriz.id, codigo: "S2B" },
  });
  await moverDisciplinaVisual(s2b.id, coord.id, 1, 1);
  const aposInter = await snapshot(matriz.id);
  imprimir("Após mover S2B para coluna 1 posição 1", aposInter);

  console.log("\n[Asserts: mover entre colunas]");
  const col1b = aposInter
    .filter((d) => d.periodoVisual === 1)
    .map((d) => `${d.codigo}@${d.ordemVisual}`);
  assertEq("ordem coluna 1 após inserção", ["S1C@0", "S2B@1", "S1A@2", "S1B@3"], col1b);
  const col2 = aposInter
    .filter((d) => d.periodoVisual === 2)
    .map((d) => `${d.codigo}@${d.ordemVisual}`);
  assertEq("coluna 2 fechou o gap", ["S2A@0"], col2);

  const s2a = await db.disciplina.findFirstOrThrow({
    where: { matrizCurricularId: matriz.id, codigo: "S2A" },
  });
  await moverDisciplinaVisual(s2a.id, coord.id, 3, 999);
  const aposClamp = await snapshot(matriz.id);
  console.log("\n[Asserts: clamp]");
  const col3 = aposClamp
    .filter((d) => d.periodoVisual === 3)
    .map((d) => `${d.codigo}@${d.ordemVisual}`);
  assertEq("S2A clampada ao final da coluna 3", ["S3A@0", "S2A@1"], col3);

  const idsCol1 = aposClamp
    .filter((d) => d.periodoVisual === 1)
    .map((d) => d.codigo);
  console.log(`\nColuna 1 antes: ${idsCol1.join(",")}`);
  const reorderedCodigos = [...idsCol1].reverse();
  const idsReordered: string[] = [];
  for (const codigo of reorderedCodigos) {
    const d = await db.disciplina.findFirstOrThrow({
      where: { matrizCurricularId: matriz.id, codigo },
    });
    idsReordered.push(d.id);
  }
  await reordenarColuna(matriz.id, coord.id, 1, idsReordered);
  const aposReord = await snapshot(matriz.id);
  console.log("\n[Asserts: reordenarColuna]");
  const col1c = aposReord
    .filter((d) => d.periodoVisual === 1)
    .map((d) => `${d.codigo}@${d.ordemVisual}`);
  assertEq(
    "coluna 1 invertida sequencialmente",
    reorderedCodigos.map((c, i) => `${c}@${i}`),
    col1c,
  );

  console.log("\n[Asserts: reordenarColuna rejeita lista errada]");
  try {
    await reordenarColuna(matriz.id, coord.id, 1, [idsReordered[0]]);
    assertEq("deveria ter rejeitado", true, false);
  } catch (e) {
    const msg = (e as Error).message;
    console.log(`  OK  rejeitou com: "${msg}"`);
  }

  const antesAplicar = await snapshot(matriz.id);
  const divergentes = antesAplicar.filter(
    (d) => d.periodoRecomendado !== d.periodoVisual,
  );
  console.log(
    `\nAntes de aplicar: ${divergentes.length} disciplina(s) divergente(s).`,
  );
  const r = await aplicarVisualComoOficial(matriz.id, coord.id);
  console.log(`aplicarVisualComoOficial -> atualizadas=${r.atualizadas}`);
  const aposAplicar = await snapshot(matriz.id);
  const aindaDiverge = aposAplicar.filter(
    (d) => d.periodoRecomendado !== d.periodoVisual,
  );
  assertEq("nada mais diverge", 0, aindaDiverge.length);
  assertEq("count de atualizadas bate com divergentes anteriores", divergentes.length, r.atualizadas);

  const r2 = await aplicarVisualComoOficial(matriz.id, coord.id);
  assertEq("idempotente: 2ª chamada retorna 0", 0, r2.atualizadas);

  await db.disciplina.update({
    where: {
      matrizCurricularId_codigo: { matrizCurricularId: matriz.id, codigo: "S1A" },
    },
    data: { periodoVisual: 4, ordemVisual: 0 },
  });
  await publicarMatriz(matriz.id, coord.id);
  const aposPub = await snapshot(matriz.id);
  const s1aPub = aposPub.find((d) => d.codigo === "S1A")!;
  assertEq("publicar sincroniza periodoRecomendado de S1A", 4, s1aPub.periodoRecomendado);

  console.log("\n[Asserts: aplicar em PUBLICADA bloqueia]");
  try {
    await aplicarVisualComoOficial(matriz.id, coord.id);
    assertEq("deveria ter bloqueado", true, false);
  } catch (e) {
    console.log(`  OK  bloqueado com: "${(e as Error).message}"`);
  }

  console.log("\n[Asserts: mover em PUBLICADA bloqueia]");
  const s3a = await db.disciplina.findFirstOrThrow({
    where: { matrizCurricularId: matriz.id, codigo: "S3A" },
  });
  try {
    await moverDisciplinaVisual(s3a.id, coord.id, 1, 0);
    assertEq("deveria ter bloqueado", true, false);
  } catch (e) {
    console.log(`  OK  bloqueado com: "${(e as Error).message}"`);
  }

  if (process.exitCode === 1) {
    console.log(
      `\n[smoke-e2] Falhou; matriz "${matriz.nome}" (${matriz.id}) preservada para inspeção.`,
    );
    return;
  }
  await db.matrizCurricular.update({
    where: { id: matriz.id },
    data: { status: StatusMatriz.ARQUIVADA },
  });
  await db.matrizCurricular.delete({ where: { id: matriz.id } });
  console.log("\n[smoke-e2] OK: todos os asserts passaram. Matriz limpa.");
}

main()
  .catch((e) => {
    console.error("[smoke-e2] erro fatal:", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
