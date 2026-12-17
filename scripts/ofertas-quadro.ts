/**
 * Grava as turmas de um semestre a partir dos quadros de horários (dados/ufu/facom/quadros).
 *
 *   pnpm db:ofertas-quadro              prévia, sem gravar
 *   pnpm db:ofertas-quadro:aplicar      grava e publica o período
 *   pnpm db:ofertas-quadro:verificar    sai com 1 se o banco não estiver como os arquivos
 *
 *   --arquivo <caminho>   outro quadro (repetível)
 *   --permitir-remoto     aceita banco fora de localhost
 *
 * Cada turma vai para a disciplina da matriz publicada mais recente do curso que tem o código. Rodar
 * de novo não duplica nada, só atualiza as turmas que este script gravou e nunca apaga.
 */

import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Prisma, PrismaClient, StatusMatriz, StatusPeriodo, StatusValidacaoDado } from "@prisma/client";

import {
  ARQUIVOS_PADRAO,
  carregarQuadro,
  dataDoArquivo,
  decidirAcao,
  ErroQuadro,
  horariosPorExtenso,
  NOME_DATASET,
  ofertaDesejada,
  rotuloPeriodo,
  type Acao,
  type OfertaDesejada,
  type OfertaQuadro,
  type Quadro,
} from "./ofertas-quadro/dados";

const PREFIXO = "[ofertas-quadro]";
const CURSOS_DATASET = path.join("dados", "ufu", "facom", "cursos.json");

interface Flags {
  aplicar: boolean;
  publicar: boolean;
  verificar: boolean;
  permitirRemoto: boolean;
  arquivos: string[];
}

function lerFlags(argv: string[]): Flags {
  const flags: Flags = { aplicar: false, publicar: false, verificar: false, permitirRemoto: false, arquivos: [] };
  const valor = (i: number, flag: string) => {
    const v = argv[i];
    if (!v || v.startsWith("--")) throw new Error(`${flag} exige um valor.`);
    return v;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case "--": break;
      case "--aplicar": flags.aplicar = true; break;
      case "--publicar": flags.publicar = true; break;
      case "--verificar": flags.verificar = true; break;
      case "--permitir-remoto": flags.permitirRemoto = true; break;
      case "--arquivo": flags.arquivos.push(valor(++i, arg)); break;
      default:
        throw new Error(`Flag desconhecida: ${arg}`);
    }
  }
  if (flags.verificar && flags.aplicar) throw new Error("--verificar não grava; use uma flag ou a outra.");
  if (flags.arquivos.length === 0) flags.arquivos = ARQUIVOS_PADRAO;
  return flags;
}

function hostDoBanco(): { local: boolean | null; rotulo: string | null } {
  const url = process.env.DATABASE_URL;
  if (!url) return { local: null, rotulo: null };
  try {
    const u = new URL(url);
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "::1" || u.hostname === "[::1]";
    return { local, rotulo: `${u.hostname}${u.port ? `:${u.port}` : ""}` };
  } catch {
    return { local: null, rotulo: null };
  }
}

async function acharCurso(prisma: PrismaClient, slug: string) {
  const cursos = JSON.parse(readFileSync(CURSOS_DATASET, "utf8")) as Array<{ slug: string; nome: string; codigo: string | null }>;
  const doDataset = cursos.find((c) => c.slug === slug);
  if (!doDataset) throw new ErroQuadro(`O curso "${slug}" não está em ${CURSOS_DATASET}.`);
  const curso = await prisma.curso.findFirst({
    where: { nome: doDataset.nome, universidade: { sigla: "UFU" } },
    select: { id: true, nome: true, codigo: true },
  });
  if (curso && doDataset.codigo && curso.codigo !== doDataset.codigo) {
    throw new ErroQuadro(`O curso ${curso.nome} está com o código ${curso.codigo ?? "vazio"} no banco; o dataset diz ${doDataset.codigo}.`);
  }
  return curso;
}

interface LinhaRelatorio {
  oferta: OfertaQuadro;
  acao: Acao | "pular";
  motivo: string | null;
  disciplinaId: string | null;
  matriz: string | null;
  existenteId: string | null;
  desejada: OfertaDesejada;
  horariosMudam: boolean;
}

interface Plano {
  arquivo: string;
  quadro: Quadro;
  sha256: string;
  curso: { id: string; nome: string; codigo: string | null };
  periodo: { id: string; nome: string; status: StatusPeriodo } | null;
  linhas: LinhaRelatorio[];
  foraDoArquivo: string[];
  publicar: boolean;
}

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

async function planejar(prisma: PrismaClient, arquivo: string, flags: Flags): Promise<Plano | null> {
  const { quadro, sha256 } = carregarQuadro(arquivo);
  const rotulo = rotuloPeriodo(quadro.periodo);
  console.log(`\n${PREFIXO} ${arquivo}: ${quadro.ofertas.length} turmas de ${rotulo} (sha256 ${sha256.slice(0, 12)}; ${quadro.statusValidacao})`);

  const curso = await acharCurso(prisma, quadro.curso);
  if (!curso) {
    console.log(`${PREFIXO} o curso "${quadro.curso}" não está no banco (rode o db:facom:aplicar antes). Nada foi feito.`);
    return null;
  }

  const codigos = [...new Set(quadro.ofertas.map((o) => o.codigo))];
  const pool = await prisma.disciplina.findMany({
    where: { ativa: true, codigo: { in: codigos }, matriz: { cursoId: curso.id, status: StatusMatriz.PUBLICADA } },
    select: { id: true, codigo: true, matriz: { select: { nome: true, anoInicio: true } } },
    orderBy: [{ matriz: { anoInicio: "desc" } }, { periodoRecomendado: "asc" }, { codigo: "asc" }],
  });
  const disciplinaPorCodigo = new Map<string, (typeof pool)[number]>();
  for (const d of pool) if (!disciplinaPorCodigo.has(d.codigo)) disciplinaPorCodigo.set(d.codigo, d);

  const periodo = await prisma.periodoLetivo.findUnique({
    where: { cursoId_ano_semestre: { cursoId: curso.id, ano: quadro.periodo.ano, semestre: quadro.periodo.semestre } },
    select: { id: true, nome: true, status: true },
  });
  if (periodo?.status === StatusPeriodo.ARQUIVADO) {
    throw new ErroQuadro(`O período ${periodo.nome} do ${curso.nome} está arquivado e é somente leitura. Nada foi feito.`);
  }
  const existentes = periodo
    ? await prisma.ofertaDisciplina.findMany({
        where: { periodoLetivoId: periodo.id },
        select: {
          id: true,
          disciplinaId: true,
          turma: true,
          professor: true,
          sala: true,
          campus: true,
          modalidade: true,
          observacoes: true,
          fonteUrl: true,
          fonteDocumento: true,
          coletadoEm: true,
          ativa: true,
          disciplina: { select: { codigo: true } },
          importacaoLote: { select: { dataset: true } },
          horarios: { select: { diaSemana: true, horaInicio: true, horaFim: true } },
        },
      })
    : [];
  const existentePorChave = new Map(existentes.map((o) => [`${o.disciplinaId}|${o.turma.toUpperCase()}`, o]));

  const linhas = quadro.ofertas.map((oferta): LinhaRelatorio => {
    const desejada = ofertaDesejada(oferta, quadro);
    const d = disciplinaPorCodigo.get(oferta.codigo);
    if (!d) {
      return {
        oferta,
        acao: "pular",
        motivo: `${oferta.codigo} não está ativa em matriz publicada do ${curso.nome}`,
        disciplinaId: null,
        matriz: null,
        existenteId: null,
        desejada,
        horariosMudam: false,
      };
    }
    const e = existentePorChave.get(`${d.id}|${oferta.turma}`) ?? null;
    const decisao = decidirAcao(e ? { ...e, datasetDoLote: e.importacaoLote?.dataset ?? null } : null, desejada);
    return {
      oferta,
      acao: decisao.acao,
      motivo: decisao.diferencas.join(", ") || null,
      disciplinaId: d.id,
      matriz: d.matriz.nome,
      existenteId: e?.id ?? null,
      desejada,
      horariosMudam: decisao.horariosMudam,
    };
  });

  const noArquivo = new Set(linhas.filter((l) => l.disciplinaId).map((l) => `${l.disciplinaId}|${l.oferta.turma}`));
  const foraDoArquivo = existentes
    .filter((o) => o.importacaoLote?.dataset === NOME_DATASET && !noArquivo.has(`${o.disciplinaId}|${o.turma.toUpperCase()}`))
    .map((o) => `${o.disciplina.codigo} ${o.turma}`);

  const ativas = existentes.filter((o) => o.ativa).length + linhas.filter((l) => l.acao === "criar").length;
  const plano: Plano = {
    arquivo,
    quadro,
    sha256,
    curso,
    periodo,
    linhas,
    foraDoArquivo,
    publicar: flags.publicar && periodo?.status !== StatusPeriodo.PUBLICADO && ativas > 0,
  };
  relatar(plano);
  return plano;
}

function relatar(p: Plano): void {
  const rotulo = rotuloPeriodo(p.quadro.periodo);
  const estado = p.periodo ? `existe (${p.periodo.status.toLowerCase()})` : "não existe e será criado como rascunho";
  console.log(`${PREFIXO} curso: ${p.curso.nome} (${p.curso.codigo ?? "sem código"}); período ${rotulo}: ${estado}`);
  for (const l of p.linhas) {
    const turma = `${l.oferta.codigo} ${l.oferta.turma}`.padEnd(22);
    const matriz = (l.matriz ?? "-").padEnd(24);
    const horarios = horariosPorExtenso(l.desejada.horarios).padEnd(48);
    console.log(`  ${turma} ${matriz} ${horarios} ${l.acao}${l.motivo ? ` (${l.motivo})` : ""}`);
  }
  for (const t of p.foraDoArquivo) console.log(`  ${t.padEnd(22)} gravada por este script e fora do arquivo: fica como está`);
  const contar = (a: LinhaRelatorio["acao"]) => p.linhas.filter((l) => l.acao === a).length;
  console.log(
    `${PREFIXO} ${p.linhas.length} turmas: ${contar("criar")} criar, ${contar("atualizar")} atualizar, ` +
      `${contar("manter")} manter, ${contar("pular")} pular, ${contar("conflito")} conflito.`,
  );
  if (p.publicar) console.log(`${PREFIXO} o período ${rotulo} será publicado.`);
  else if (p.periodo?.status !== StatusPeriodo.PUBLICADO) console.log(`${PREFIXO} o período ${rotulo} fica como rascunho (use --publicar).`);
}

function estaEmDia(p: Plano): boolean {
  return p.periodo?.status === StatusPeriodo.PUBLICADO && p.linhas.every((l) => l.acao === "manter") && p.foraDoArquivo.length === 0;
}

async function gravar(prisma: PrismaClient, p: Plano): Promise<void> {
  const aGravar = p.linhas.filter((l) => l.acao === "criar" || l.acao === "atualizar");
  if (aGravar.length === 0 && !p.publicar) {
    console.log(`${PREFIXO} nada a gravar no ${p.curso.nome}.`);
    return;
  }
  const fontePrincipal = p.quadro.fontes[0];
  const r = await prisma.$transaction(
    async (tx) => {
      const lote = await tx.importacaoLote.create({
        data: { dataset: NOME_DATASET, versao: p.sha256.slice(0, 12), executor: os.userInfo().username, resumo: { status: "em_andamento" } },
        select: { id: true },
      });
      const proveniencia = {
        statusValidacao: StatusValidacaoDado[p.quadro.statusValidacao],
        importacaoLoteId: lote.id,
      };
      const doPeriodo = {
        ...proveniencia,
        fonteUrl: fontePrincipal.url,
        fonteDocumento: p.quadro.documento,
        coletadoEm: dataDoArquivo(fontePrincipal.coletadoEm),
      };
      const periodo = p.periodo
        ? aGravar.length
          ? await tx.periodoLetivo.update({ where: { id: p.periodo.id }, data: doPeriodo, select: { id: true } })
          : p.periodo
        : await tx.periodoLetivo.create({
            data: {
              cursoId: p.curso.id,
              nome: rotuloPeriodo(p.quadro.periodo),
              ano: p.quadro.periodo.ano,
              semestre: p.quadro.periodo.semestre,
              ...doPeriodo,
            },
            select: { id: true },
          });

      const campos = (l: LinhaRelatorio) => ({
        professor: l.desejada.professor,
        sala: l.desejada.sala,
        campus: l.desejada.campus,
        modalidade: l.desejada.modalidade,
        observacoes: l.desejada.observacoes,
        fonteUrl: l.desejada.fonteUrl,
        fonteDocumento: l.desejada.fonteDocumento,
        coletadoEm: l.desejada.coletadoEm,
        ...proveniencia,
      });
      const novas = aGravar.filter((l) => l.acao === "criar").map((l) => ({ id: randomUUID(), l }));
      if (novas.length) {
        await tx.ofertaDisciplina.createMany({
          data: novas.map(({ id, l }) => ({ id, periodoLetivoId: periodo.id, disciplinaId: l.disciplinaId!, turma: l.oferta.turma, ...campos(l) })),
        });
      }
      const horariosNovos: Prisma.HorarioAulaCreateManyInput[] = novas.flatMap(({ id, l }) =>
        l.desejada.horarios.map((h) => ({ ofertaDisciplinaId: id, ...h })),
      );
      for (const l of aGravar.filter((x) => x.acao === "atualizar")) {
        await tx.ofertaDisciplina.update({ where: { id: l.existenteId! }, data: campos(l) });
        if (l.horariosMudam) {
          await tx.horarioAula.deleteMany({ where: { ofertaDisciplinaId: l.existenteId! } });
          horariosNovos.push(...l.desejada.horarios.map((h) => ({ ofertaDisciplinaId: l.existenteId!, ...h })));
        }
      }
      if (horariosNovos.length) await tx.horarioAula.createMany({ data: horariosNovos });

      if (p.publicar) {
        await tx.periodoLetivo.update({ where: { id: periodo.id }, data: { status: StatusPeriodo.PUBLICADO, publicadoEm: new Date() } });
      }

      const contar = (a: LinhaRelatorio["acao"]) => p.linhas.filter((l) => l.acao === a).length;
      const resumo = {
        status: "concluido",
        arquivo: p.arquivo,
        sha256: p.sha256,
        fontes: p.quadro.fontes,
        curso: { nome: p.curso.nome, codigo: p.curso.codigo },
        periodo: { id: periodo.id, nome: rotuloPeriodo(p.quadro.periodo), criado: !p.periodo, publicado: p.publicar },
        contagens: {
          criar: contar("criar"),
          atualizar: contar("atualizar"),
          manter: contar("manter"),
          pular: contar("pular"),
          conflito: contar("conflito"),
          horarios: horariosNovos.length,
        },
        turmas: p.linhas.map((l) => ({ turma: `${l.oferta.codigo} ${l.oferta.turma}`, acao: l.acao, motivo: l.motivo })),
      };
      await tx.importacaoLote.update({ where: { id: lote.id }, data: { resumo: resumo as Prisma.InputJsonValue } });
      return { loteId: lote.id, ofertas: aGravar.length, horarios: horariosNovos.length };
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
  console.log(
    `${PREFIXO} gravado: ${plural(r.ofertas, "oferta", "ofertas")} e ${plural(r.horarios, "horário", "horários")}` +
      `${p.publicar ? ", período publicado" : ""}; lote ${r.loteId}.`,
  );
}

async function main(): Promise<void> {
  const flags = lerFlags(process.argv.slice(2));

  if (process.env.NODE_ENV === "production") {
    throw new Error("Bloqueado em produção (NODE_ENV=production).");
  }

  const prisma = new PrismaClient();
  try {
    const host = hostDoBanco();
    if (host.local === false && !flags.permitirRemoto) {
      throw new Error(
        "DATABASE_URL aponta para host remoto. Este script é para o banco local de desenvolvimento; " +
          "use --permitir-remoto se souber o que está fazendo.",
      );
    }
    const [{ banco }] = await prisma.$queryRaw<{ banco: string }[]>`SELECT current_database() AS banco`;
    console.log(`${PREFIXO} banco: ${banco}${host.rotulo ? ` (${host.rotulo})` : ""}`);
    if (host.local === null) console.log(`${PREFIXO} aviso: não deu para saber o host do banco pela DATABASE_URL.`);
    if (flags.verificar) console.log(`${PREFIXO} VERIFICAÇÃO: só leitura.`);
    else if (!flags.aplicar) console.log(`${PREFIXO} PRÉVIA: nada será gravado (rode com --aplicar para gravar).`);

    const planos: Plano[] = [];
    for (const arquivo of flags.arquivos) {
      const plano = await planejar(prisma, arquivo, flags);
      if (plano) planos.push(plano);
    }

    if (flags.verificar) {
      const emDia = planos.filter(estaEmDia).length;
      const ok = planos.length === flags.arquivos.length && emDia === planos.length;
      console.log(`\n${PREFIXO} ${emDia} de ${flags.arquivos.length} arquivo(s) em dia com o banco (período publicado e turmas iguais).`);
      if (!ok) process.exitCode = 1;
      return;
    }
    if (!flags.aplicar) {
      console.log(`\n${PREFIXO} prévia concluída: banco intacto.`);
      return;
    }
    for (const plano of planos) await gravar(prisma, plano);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((erro) => {
  if (erro instanceof ErroQuadro) {
    console.error(`\n${PREFIXO} ${erro.message}`);
  } else {
    console.error(`\n${PREFIXO} Falha: ${erro instanceof Error ? erro.message : String(erro)}`);
  }
  process.exit(1);
});
