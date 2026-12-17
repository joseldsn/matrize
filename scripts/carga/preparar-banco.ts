import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { Prisma, Role, StatusHistorico, StatusImportacaoHistorico, StatusMatriz, StatusPeriodo, TipoDisciplina } from "@prisma/client";

import { gerarHashSenha } from "../../src/lib/auth/senhas";
import { db } from "../../src/lib/db";
import { confirmarImportacao, lerHistoricos } from "../../src/modules/historico-importacao/historicos";
import { adicionarOfertaNaSemana } from "../../src/modules/planejamentos/service";

import { CURRICULO_SINTETICO, CURSO_SINTETICO, gerarHistoricos, PASTA_PDFS } from "./historicos";

const BANCO = "matrize_carga";
const PORTA = "55432";
const RAIZ = process.cwd();
const TURMAS_POR_SEMANA = 5;

export const emailDoAluno = (i: number) => `carga.aluno${String(i).padStart(4, "0")}@exemplo.invalid`;
const numeroDoEmail = (email: string) => Number(email.match(/^carga\.aluno(\d+)@/)?.[1] ?? 0);
const DAS_CONTAS = { startsWith: "carga.aluno", endsWith: "@exemplo.invalid" };

function lerAlunos(argv: string[]): number {
  const i = argv.indexOf("--alunos");
  const n = i >= 0 ? Number(argv[i + 1]) : 600;
  if (!Number.isInteger(n) || n < 2 || n > 9999) throw new Error("--alunos precisa ser um inteiro de 2 a 9999.");
  return n;
}

function conferirUrl(): void {
  let u: URL;
  try {
    u = new URL(process.env.DATABASE_URL ?? "");
  } catch {
    throw new Error("DATABASE_URL ausente ou inválido. Rode pelo pnpm carga ou pelo pnpm carga:rapido.");
  }
  const local = u.hostname === "127.0.0.1" || u.hostname === "localhost";
  if (!local || u.port !== PORTA || u.pathname !== `/${BANCO}`) {
    throw new Error(`preparar-banco.ts só roda no ${BANCO} em 127.0.0.1:${PORTA} (recebeu ${u.hostname}:${u.port}${u.pathname}).`);
  }
}

const SQL_RETRATO = `SELECT (SELECT count(*) FROM _prisma_migrations) || '|' ||
  (SELECT count(*) FROM "Usuario") || '|' ||
  (SELECT coalesce(max("atualizadoEm")::text, '') FROM "Usuario") || '|' ||
  (SELECT count(*) FROM "AuditoriaLog");`;

function retratoDev(): string | null {
  try {
    return execFileSync("docker", ["exec", "-i", "matrize-postgres", "psql", "-U", "matrize", "-d", "matrize_dev", "-tA"], {
      input: SQL_RETRATO,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
  } catch {
    return null;
  }
}

function tsx(script: string, args: string[]): void {
  const comando = `pnpm exec tsx ${script} ${args.join(" ")}`;
  console.log(`\n$ ${comando}`);
  const r = spawnSync(comando, { cwd: RAIZ, stdio: "inherit", shell: true, env: { ...process.env, NODE_ENV: "development" } });
  if (r.status !== 0) throw new Error(`Falhou: ${comando}`);
}

function emLotes<T>(lista: T[], tamanho: number): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < lista.length; i += tamanho) lotes.push(lista.slice(i, i + tamanho));
  return lotes;
}

interface OfertaCandidata {
  id: string;
  turma: string;
  disciplinaId: string;
  disciplina: { codigo: string; periodoRecomendado: number; tipo: TipoDisciplina };
  horarios: { diaSemana: string; horaInicio: string; horaFim: string }[];
}

const chocam = (a: OfertaCandidata, b: OfertaCandidata) =>
  a.horarios.some((x) => b.horarios.some((y) => x.diaSemana === y.diaSemana && x.horaInicio < y.horaFim && y.horaInicio < x.horaFim));

async function escolherSemanas(alunoId: string, matrizId: string, periodoId: string) {
  const feitas = new Set(
    (
      await db.historicoAlunoDisciplina.findMany({
        where: { alunoId, status: { in: [StatusHistorico.APROVADA, StatusHistorico.CURSANDO] } },
        select: { disciplinaId: true },
      })
    ).map((h) => h.disciplinaId),
  );
  const ofertas: OfertaCandidata[] = await db.ofertaDisciplina.findMany({
    where: { periodoLetivoId: periodoId, ativa: true, disciplina: { matrizCurricularId: matrizId } },
    select: {
      id: true,
      turma: true,
      disciplinaId: true,
      disciplina: { select: { codigo: true, periodoRecomendado: true, tipo: true } },
      horarios: { select: { diaSemana: true, horaInicio: true, horaFim: true } },
    },
  });
  const candidatas = ofertas
    .filter((o) => !feitas.has(o.disciplinaId) && o.horarios.length > 0)
    .sort(
      (a, b) =>
        Number(a.disciplina.tipo !== TipoDisciplina.OBRIGATORIA) - Number(b.disciplina.tipo !== TipoDisciplina.OBRIGATORIA) ||
        a.disciplina.periodoRecomendado - b.disciplina.periodoRecomendado ||
        a.disciplina.codigo.localeCompare(b.disciplina.codigo) ||
        a.turma.localeCompare(b.turma),
    );
  const semChoque: OfertaCandidata[] = [];
  for (const o of candidatas) {
    if (semChoque.length >= TURMAS_POR_SEMANA) break;
    if (semChoque.some((s) => s.disciplinaId === o.disciplinaId || chocam(s, o))) continue;
    semChoque.push(o);
  }
  if (semChoque.length < 3) throw new Error(`Só ${semChoque.length} turma(s) sem choque para a semana; confira o db:ofertas-quadro.`);
  const base = semChoque.slice(0, TURMAS_POR_SEMANA - 1);
  const choque = candidatas.find((o) => !semChoque.some((s) => s.disciplinaId === o.disciplinaId) && base.some((s) => chocam(s, o)));
  if (!choque) console.warn("aviso: nenhuma turma choca com a semana; a semana com choque fica igual à outra.");
  return { semChoque, comChoque: choque ? [...base, choque] : semChoque };
}

async function montarSemana(alunoId: string, periodoId: string, turmas: OfertaCandidata[]): Promise<void> {
  const existente = await db.planejamentoAluno.findUnique({
    where: { alunoId_periodoLetivoId: { alunoId, periodoLetivoId: periodoId } },
    select: { _count: { select: { ofertas: true } } },
  });
  if (existente?._count.ofertas) return;
  for (const t of turmas) await adicionarOfertaNaSemana(alunoId, t.id);
}

async function main(): Promise<void> {
  const alunos = lerAlunos(process.argv.slice(2));
  conferirUrl();
  const senha = process.env.CARGA_SENHA_ALUNOS;
  if (!senha || senha.length < 8) throw new Error("CARGA_SENHA_ALUNOS ausente (vem do carga/.env.carga).");

  const [{ banco }] = await db.$queryRaw<{ banco: string }[]>`SELECT current_database() AS banco`;
  if (banco !== BANCO) throw new Error(`O banco conectado é ${banco}, não ${BANCO}.`);

  const antes = retratoDev();
  console.log(antes ? `matrize_dev antes: ${antes}` : "matrize-postgres parado: sem retrato da matrize_dev.");

  const bsi = await db.curso.findFirst({ where: { codigo: CURSO_SINTETICO.codigo }, select: { id: true } });
  const anoCurriculo = Number(CURRICULO_SINTETICO.slice(0, 4));
  const pronto =
    bsi &&
    (await db.matrizCurricular.count({ where: { cursoId: bsi.id, anoInicio: anoCurriculo, status: StatusMatriz.PUBLICADA } })) > 0 &&
    (await db.ofertaDisciplina.count({ where: { periodoLetivo: { cursoId: bsi.id, ano: 2026, semestre: 2, status: StatusPeriodo.PUBLICADO } } })) > 0;
  if (pronto) console.log("\n== Dados da FACOM já estão no banco.");
  else {
    console.log("\n== Dados públicos da FACOM");
    tsx("scripts/importar-facom.ts", ["--aplicar", "--publicar"]);
    tsx("scripts/ofertas-quadro.ts", ["--aplicar", "--publicar"]);
  }

  const curso = await db.curso.findFirstOrThrow({ where: { codigo: CURSO_SINTETICO.codigo }, select: { id: true, nome: true } });
  const matriz = await db.matrizCurricular.findFirstOrThrow({
    where: { cursoId: curso.id, anoInicio: anoCurriculo, status: StatusMatriz.PUBLICADA },
    select: { id: true, nome: true },
  });
  const periodo = await db.periodoLetivo.findFirstOrThrow({
    where: { cursoId: curso.id, ano: 2026, semestre: 2, status: StatusPeriodo.PUBLICADO },
    select: { id: true, nome: true },
  });

  console.log(`\n== ${alunos} alunos falsos em ${curso.nome}, ${matriz.nome}`);
  const hash = await gerarHashSenha(senha);
  const agora = new Date();
  for (const lote of emLotes(
    Array.from({ length: alunos }, (_, i) => i + 1),
    500,
  )) {
    await db.usuario.createMany({
      skipDuplicates: true,
      data: lote.map((i) => ({
        email: emailDoAluno(i),
        senhaHash: hash,
        nome: `Aluno Carga ${String(i).padStart(4, "0")}`,
        role: Role.ALUNO,
        ativo: true,
        emailVerificadoEm: agora,
        primeirosPassosEm: agora,
        cursoAtualId: curso.id,
        matrizCurricularId: matriz.id,
        anoIngresso: 2024,
        semestreIngresso: 1,
      })),
    });
  }
  await db.usuario.updateMany({ where: { email: DAS_CONTAS }, data: { senhaHash: hash } });
  const contas = (await db.usuario.findMany({ where: { email: DAS_CONTAS }, select: { id: true, email: true } }))
    .map((c) => ({ ...c, numero: numeroDoEmail(c.email) }))
    .filter((c) => c.numero >= 1 && c.numero <= alunos)
    .sort((a, b) => a.numero - b.numero);
  const modelo = contas[0]!;
  const segundo = contas[1]!;

  if (!fs.existsSync(path.join(PASTA_PDFS, "validavel.pdf")) || !fs.existsSync(path.join(PASTA_PDFS, "visual.pdf"))) {
    await gerarHistoricos(PASTA_PDFS);
  }
  let aplicada = await db.importacaoHistorico.findFirst({ where: { alunoId: modelo.id, status: StatusImportacaoHistorico.APLICADA } });
  if (!aplicada) {
    console.log("\n== Histórico do aluno 1 pelos serviços do app");
    const ler = (nome: string) => ({ nome: `historico-${nome}.pdf`, bytes: fs.readFileSync(path.join(PASTA_PDFS, `${nome}.pdf`)) });
    let previa = await lerHistoricos(modelo.id, ler("validavel"), ler("visual"));
    for (let tentativa = 0; ; tentativa++) {
      const aplicar = previa.plano.itens.filter((i) => i.marcado).map((i) => i.disciplinaId);
      const r = await confirmarImportacao(modelo.id, { importacaoId: previa.importacaoId, impressao: previa.impressao, aplicar });
      if (r.tipo === "aplicada") {
        console.log(`${r.resultado.gravadas} disciplina(s) gravada(s); ${previa.plano.foraDaMatriz.length} fora da matriz.`);
        break;
      }
      if (tentativa >= 1) throw new Error("A prévia do aluno 1 mudou duas vezes seguidas.");
      previa = r.previa;
    }
    aplicada = await db.importacaoHistorico.findFirstOrThrow({ where: { alunoId: modelo.id, status: StatusImportacaoHistorico.APLICADA } });
  }

  const perfil = await db.usuario.findUniqueOrThrow({
    where: { id: modelo.id },
    select: { cursoAtualId: true, matrizCurricularId: true, anoIngresso: true, semestreIngresso: true },
  });
  await db.usuario.updateMany({ where: { email: DAS_CONTAS }, data: perfil });

  const { semChoque, comChoque } = await escolherSemanas(modelo.id, perfil.matrizCurricularId ?? matriz.id, periodo.id);
  console.log(`\n== Semanas em ${periodo.nome}`);
  console.log(`sem choque: ${semChoque.map((o) => `${o.disciplina.codigo} ${o.turma}`).join(", ")}`);
  console.log(`com choque: ${comChoque.map((o) => `${o.disciplina.codigo} ${o.turma}`).join(", ")}`);
  await montarSemana(modelo.id, periodo.id, semChoque);

  const documentos = await db.documentoHistorico.findMany({ where: { importacaoId: aplicada.id } });
  const historico = await db.historicoAlunoDisciplina.findMany({ where: { alunoId: modelo.id } });
  const comImportacao = new Set(
    (
      await db.importacaoHistorico.findMany({
        where: { alunoId: { in: contas.map((c) => c.id) }, status: StatusImportacaoHistorico.APLICADA },
        select: { alunoId: true },
      })
    ).map((i) => i.alunoId),
  );
  const semHistorico = contas.filter((c) => !comImportacao.has(c.id));
  if (semHistorico.length) console.log(`\n== Histórico copiado para ${semHistorico.length} aluno(s)`);
  for (const lote of emLotes(semHistorico, 50)) {
    const importacoes = lote.map((c) => ({
      id: randomUUID(),
      alunoId: c.id,
      status: StatusImportacaoHistorico.APLICADA,
      versaoLeitor: aplicada.versaoLeitor,
      extraido: aplicada.extraido as Prisma.InputJsonValue,
      resultado: (aplicada.resultado ?? Prisma.JsonNull) as Prisma.InputJsonValue,
      criadoEm: aplicada.criadoEm,
      aplicadaEm: aplicada.aplicadaEm,
    }));
    await db.$transaction([
      db.importacaoHistorico.createMany({ data: importacoes }),
      db.documentoHistorico.createMany({
        data: importacoes.flatMap((imp) =>
          documentos.map((d) => ({
            id: randomUUID(),
            importacaoId: imp.id,
            tipo: d.tipo,
            nomeArquivo: d.nomeArquivo,
            tamanho: d.tamanho,
            sha256: d.sha256,
            conteudo: d.conteudo,
            emitidoEm: d.emitidoEm,
          })),
        ),
      }),
      db.historicoAlunoDisciplina.createMany({
        skipDuplicates: true,
        data: lote.flatMap((c) =>
          historico.map((h) => ({
            id: randomUUID(),
            alunoId: c.id,
            disciplinaId: h.disciplinaId,
            status: h.status,
            nota: h.nota,
            frequencia: h.frequencia,
            periodoCursado: h.periodoCursado,
            situacaoDocumento: h.situacaoDocumento,
          })),
        ),
      }),
    ]);
  }

  await montarSemana(segundo.id, periodo.id, comChoque);
  const turmasDe = async (alunoId: string) =>
    (
      await db.planejamentoAlunoOferta.findMany({
        where: { planejamento: { alunoId, periodoLetivoId: periodo.id } },
        select: { ofertaDisciplinaId: true },
      })
    ).map((o) => o.ofertaDisciplinaId);
  const semanaA = await turmasDe(modelo.id);
  const semanaB = await turmasDe(segundo.id);
  const comSemana = new Set(
    (
      await db.planejamentoAluno.findMany({
        where: { alunoId: { in: contas.map((c) => c.id) }, periodoLetivoId: periodo.id },
        select: { alunoId: true },
      })
    ).map((p) => p.alunoId),
  );
  const semSemana = contas.filter((c) => !comSemana.has(c.id));
  if (semSemana.length) console.log(`== Semana copiada para ${semSemana.length} aluno(s)`);
  for (const lote of emLotes(semSemana, 200)) {
    const planos = lote.map((c) => ({ id: randomUUID(), alunoId: c.id, periodoLetivoId: periodo.id, turmas: c.numero % 5 === 0 ? semanaB : semanaA }));
    await db.$transaction([
      db.planejamentoAluno.createMany({ data: planos.map(({ turmas: _turmas, ...p }) => p) }),
      db.planejamentoAlunoOferta.createMany({
        data: planos.flatMap((p) => p.turmas.map((ofertaDisciplinaId) => ({ id: randomUUID(), planejamentoAlunoId: p.id, ofertaDisciplinaId }))),
      }),
    ]);
  }

  const ids = contas.map((c) => c.id);
  const resumo = {
    alunos: contas.length,
    importacoes: await db.importacaoHistorico.count({ where: { alunoId: { in: ids }, status: StatusImportacaoHistorico.APLICADA } }),
    pdfs: await db.documentoHistorico.count({ where: { importacao: { alunoId: { in: ids } } } }),
    historico: await db.historicoAlunoDisciplina.count({ where: { alunoId: { in: ids } } }),
    semanas: await db.planejamentoAluno.count({ where: { alunoId: { in: ids }, periodoLetivoId: periodo.id } }),
    turmasNasSemanas: await db.planejamentoAlunoOferta.count({ where: { planejamento: { alunoId: { in: ids }, periodoLetivoId: periodo.id } } }),
  };
  console.log(
    `\n${resumo.alunos} alunos, ${resumo.importacoes} importações aplicadas, ${resumo.pdfs} PDFs, ` +
      `${resumo.historico} linhas de histórico, ${resumo.semanas} semanas com ${resumo.turmasNasSemanas} turmas.`,
  );
  if (resumo.importacoes < contas.length || resumo.semanas < contas.length) throw new Error("Faltou histórico ou semana para algum aluno.");

  const depois = retratoDev();
  if (antes !== null && depois !== antes) throw new Error(`A matrize_dev mudou: antes ${antes}, depois ${depois}.`);
  if (antes !== null) console.log(`matrize_dev igual ao início (${depois}).`);
  console.log(`${BANCO} pronto.`);
}

main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e instanceof Error ? e.message : e);
    await db.$disconnect();
    process.exit(1);
  });
