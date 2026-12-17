/**
 * Grava as equivalências do quadro do BSI 2016-1 com o BCC
 * (dados/ufu/facom/quadros/equivalencias-bsi-antigo.json). Cada par vira uma equivalência total e
 * aprovada, usada pelo "Onde mais cursar".
 *
 *   pnpm db:equivalencias-bsi            prévia, sem gravar
 *   pnpm db:equivalencias-bsi:aplicar    grava
 *   pnpm db:equivalencias-bsi:remover    remove as equivalências do quadro
 *
 * Aceita --curso-origem, --matriz-origem, --curso-equivalente, --arquivo e --permitir-remoto. Rodar de
 * novo não duplica nada, e status, parecer e `ativa` ficam como a coordenação deixou.
 */

import os from "node:os";
import { Prisma, PrismaClient, StatusEquivalencia, StatusPeriodo, StatusMatriz } from "@prisma/client";

import {
  CAMINHO_PADRAO,
  carregarQuadro,
  chaveEquivalencia,
  decidirAcao,
  ErroQuadro,
  NOME_DATASET,
  observacaoDoItem,
  rotuloPeriodo,
  type Acao,
  type CabecalhoDesejado,
  type ItemDesejado,
  type ItemQuadro,
} from "./equivalencias-bsi-antigo/dados";

const PREFIXO = "[equivalencias-bsi]";

interface Flags {
  aplicar: boolean;
  remover: boolean;
  permitirRemoto: boolean;
  cursoOrigem: string;
  matrizOrigem: string;
  cursoEquivalente: string;
  arquivo: string;
}

function lerFlags(argv: string[]): Flags {
  const flags: Flags = {
    aplicar: false,
    remover: false,
    permitirRemoto: false,
    cursoOrigem: "115728BN",
    matrizOrigem: "BSI 2016-1",
    cursoEquivalente: "1452BI",
    arquivo: CAMINHO_PADRAO,
  };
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
      case "--remover": flags.remover = true; break;
      case "--permitir-remoto": flags.permitirRemoto = true; break;
      case "--curso-origem": flags.cursoOrigem = valor(++i, arg); break;
      case "--matriz-origem": flags.matrizOrigem = valor(++i, arg); break;
      case "--curso-equivalente": flags.cursoEquivalente = valor(++i, arg); break;
      case "--arquivo": flags.arquivo = valor(++i, arg); break;
      default:
        throw new Error(`Flag desconhecida: ${arg}`);
    }
  }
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

async function acharCurso(prisma: PrismaClient, chave: string) {
  const cursos = await prisma.curso.findMany({
    where: { OR: [{ nome: chave }, { codigo: chave }] },
    select: { id: true, nome: true, codigo: true },
  });
  if (cursos.length > 1) {
    throw new Error(`"${chave}" corresponde a ${cursos.length} cursos (${cursos.map((c) => c.nome).join(", ")}). Use o nome exato.`);
  }
  return cursos[0] ?? null;
}

interface LinhaRelatorio {
  item: ItemQuadro;
  chave: string;
  acao: Acao | "pular";
  motivo: string | null;
  origem: { id: string; cargaHoraria: number } | null;
  equivalente: { id: string; cargaHoraria: number; matriz: string } | null;
  turmas: number;
  existenteId: string | null;
  cabecalho: CabecalhoDesejado | null;
  itens: ItemDesejado[];
  itensMudam: boolean;
}

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

async function remover(prisma: PrismaClient, flags: Flags): Promise<void> {
  const onde = { chaveImportacao: { startsWith: `${NOME_DATASET}:` } };
  const total = await prisma.equivalencia.count({ where: onde });
  if (!flags.aplicar) {
    console.log(`${PREFIXO} prévia da remoção: ${plural(total, "equivalência deste quadro seria removida", "equivalências deste quadro seriam removidas")}.`);
    console.log(`${PREFIXO} nada foi gravado (rode com --remover --aplicar para remover).`);
    return;
  }
  const r = await prisma.equivalencia.deleteMany({ where: onde });
  console.log(`${PREFIXO} ${plural(r.count, "equivalência removida", "equivalências removidas")} (os itens caem junto).`);
}

async function main(): Promise<void> {
  const flags = lerFlags(process.argv.slice(2));

  if (process.env.NODE_ENV === "production") {
    throw new Error("Bloqueado em produção (NODE_ENV=production).");
  }

  const { quadro, sha256 } = carregarQuadro(flags.arquivo);
  console.log(
    `${PREFIXO} quadro: ${flags.arquivo} (${quadro.itens.length} pares, sha256 ${sha256.slice(0, 12)}; ` +
      `planilha oficial de ${quadro.fonte.dataDocumento}, ${quadro.statusValidacao})`,
  );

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
    if (host.local === null) {
      console.log(`${PREFIXO} aviso: não deu para saber o host do banco pela DATABASE_URL.`);
    }

    if (flags.remover) {
      await remover(prisma, flags);
      return;
    }

    const cursoOrigem = await acharCurso(prisma, flags.cursoOrigem);
    if (!cursoOrigem) {
      console.log(`${PREFIXO} o curso de origem "${flags.cursoOrigem}" não está no banco (rode o db:facom:aplicar antes). Nada foi feito.`);
      return;
    }
    const matrizOrigem = await prisma.matrizCurricular.findFirst({
      where: { cursoId: cursoOrigem.id, nome: flags.matrizOrigem },
      select: { id: true, nome: true },
    });
    if (!matrizOrigem) {
      console.log(`${PREFIXO} a matriz "${flags.matrizOrigem}" não está no curso ${cursoOrigem.nome}. Nada foi feito.`);
      return;
    }
    const cursoEq = await acharCurso(prisma, flags.cursoEquivalente);
    if (!cursoEq) {
      console.log(`${PREFIXO} o curso "${flags.cursoEquivalente}" não está no banco (rode o db:facom:aplicar antes). Nada foi feito.`);
      return;
    }
    const siglaEq = cursoEq.codigo ?? cursoEq.nome;

    const disciplinasOrigem = await prisma.disciplina.findMany({
      where: { matrizCurricularId: matrizOrigem.id, codigo: { in: quadro.itens.map((i) => i.origem) } },
      select: { id: true, codigo: true, cargaHoraria: true, ativa: true },
    });
    const origemPorCodigo = new Map(disciplinasOrigem.map((d) => [d.codigo, d]));

    const pool = await prisma.disciplina.findMany({
      where: {
        ativa: true,
        codigo: { in: quadro.itens.map((i) => i.equivalente) },
        matriz: { cursoId: cursoEq.id, status: StatusMatriz.PUBLICADA },
      },
      select: { id: true, codigo: true, cargaHoraria: true, matriz: { select: { anoInicio: true } } },
      orderBy: [{ matriz: { anoInicio: "desc" } }, { codigo: "asc" }],
    });
    const eqPorCodigo = new Map<string, (typeof pool)[number]>();
    for (const d of pool) if (!eqPorCodigo.has(d.codigo)) eqPorCodigo.set(d.codigo, d);

    const periodosOrigem = await prisma.periodoLetivo.findMany({
      where: { cursoId: cursoOrigem.id, status: StatusPeriodo.PUBLICADO },
      select: { ano: true, semestre: true },
      distinct: ["ano", "semestre"],
      orderBy: [{ ano: "asc" }, { semestre: "asc" }],
    });
    const turmasPorDisciplina = new Map<string, number>();
    if (periodosOrigem.length > 0 && eqPorCodigo.size > 0) {
      const ofertas = await prisma.ofertaDisciplina.findMany({
        where: {
          ativa: true,
          disciplinaId: { in: [...eqPorCodigo.values()].map((d) => d.id) },
          periodoLetivo: {
            status: StatusPeriodo.PUBLICADO,
            OR: periodosOrigem.map((p) => ({ ano: p.ano, semestre: p.semestre })),
          },
        },
        select: { disciplinaId: true },
      });
      for (const o of ofertas) turmasPorDisciplina.set(o.disciplinaId, (turmasPorDisciplina.get(o.disciplinaId) ?? 0) + 1);
    }
    const semestres = periodosOrigem.map(rotuloPeriodo).join(", ") || "nenhum";

    const chaves = quadro.itens.map(chaveEquivalencia);
    const existentes = await prisma.equivalencia.findMany({
      where: { chaveImportacao: { in: chaves } },
      select: {
        id: true,
        chaveImportacao: true,
        cursoId: true,
        tipo: true,
        escopo: true,
        cargaHoraria: true,
        observacoes: true,
        statusValidacao: true,
        fonteUrl: true,
        coletadoEm: true,
        itens: { select: { disciplinaId: true, disciplinaExternaId: true, lado: true } },
      },
    });
    const existentePorChave = new Map(existentes.map((e) => [e.chaveImportacao, e]));

    const coletadoEm = new Date(quadro.fonte.coletadoEm);
    const linhas = quadro.itens.map((item): LinhaRelatorio => {
      const chave = chaveEquivalencia(item);
      const o = origemPorCodigo.get(item.origem) ?? null;
      const e = eqPorCodigo.get(item.equivalente) ?? null;
      const base = {
        item,
        chave,
        origem: o ? { id: o.id, cargaHoraria: o.cargaHoraria } : null,
        equivalente: e ? { id: e.id, cargaHoraria: e.cargaHoraria, matriz: `${siglaEq} ${e.matriz.anoInicio}` } : null,
        turmas: e ? (turmasPorDisciplina.get(e.id) ?? 0) : 0,
        existenteId: existentePorChave.get(chave)?.id ?? null,
      };
      if (!o || !e) {
        const motivo = !o
          ? `${item.origem} não está na matriz ${matrizOrigem.nome}`
          : `${item.equivalente} não está em matriz publicada do ${siglaEq}`;
        return { ...base, acao: "pular", motivo, cabecalho: null, itens: [], itensMudam: false };
      }
      const cabecalho: CabecalhoDesejado = {
        cursoId: cursoOrigem.id,
        tipo: "TOTAL",
        escopo: "INTERNA",
        cargaHoraria: o.cargaHoraria,
        observacoes: observacaoDoItem(item, quadro),
        statusValidacao: quadro.statusValidacao,
        fonteUrl: quadro.fonte.url,
        coletadoEm,
      };
      const itens: ItemDesejado[] = [
        { disciplinaId: o.id, lado: "ORIGEM" },
        { disciplinaId: e.id, lado: "EQUIVALENTE" },
      ];
      const d = decidirAcao(existentePorChave.get(chave) ?? null, cabecalho, itens);
      const motivo =
        d.acao === "atualizar" || d.acao === "conflito"
          ? d.diferencas.join(", ")
          : !o.ativa
            ? `${item.origem} está inativa na matriz de origem`
            : null;
      return { ...base, acao: d.acao, motivo, cabecalho, itens, itensMudam: d.itensMudam };
    });

    console.log(
      `${PREFIXO} origem: ${cursoOrigem.nome}, matriz ${matrizOrigem.nome}; equivalente: ${cursoEq.nome} (${siglaEq}); ` +
        `semestres publicados da origem: ${semestres}`,
    );
    if (!flags.aplicar) console.log(`${PREFIXO} PRÉVIA: nada será gravado (rode com --aplicar para gravar).`);
    console.log("");
    for (const l of linhas) {
      const par = `${l.item.origem} > ${l.item.equivalente}`.padEnd(20);
      const ch = l.origem && l.equivalente ? `${l.origem.cargaHoraria} h / ${l.equivalente.cargaHoraria} h` : "-";
      const matriz = l.equivalente?.matriz ?? "-";
      const turmas = periodosOrigem.length ? plural(l.turmas, "turma", "turmas") : "-";
      console.log(
        `  ${par} ${matriz.padEnd(9)} ${ch.padEnd(13)} ${turmas.padEnd(9)} ${l.acao}${l.motivo ? ` (${l.motivo})` : ""}`,
      );
    }

    const contar = (a: LinhaRelatorio["acao"]) => linhas.filter((l) => l.acao === a).length;
    const validos = linhas.filter((l) => l.acao !== "pular");
    const comTurma = validos.filter((l) => l.turmas > 0).length;
    console.log(
      `\n${PREFIXO} ${quadro.itens.length} pares: ${contar("criar")} criar, ${contar("atualizar")} atualizar, ` +
        `${contar("manter")} manter, ${contar("pular")} pular, ${contar("conflito")} conflito.`,
    );
    console.log(
      `${PREFIXO} turmas publicadas em ${semestres}: ${comTurma} equivalente(s) com turma, ` +
        `${validos.length - comTurma} sem turma.`,
    );

    if (!flags.aplicar) {
      console.log(`${PREFIXO} prévia concluída: banco intacto.`);
      return;
    }

    const aGravar = linhas.filter((l) => l.acao === "criar" || l.acao === "atualizar");
    if (aGravar.length === 0) {
      console.log(`${PREFIXO} nada a gravar: tudo já está como no quadro.`);
      return;
    }
    const loteId = await prisma.$transaction(
      async (tx) => {
        const lote = await tx.importacaoLote.create({
          data: {
            dataset: NOME_DATASET,
            versao: sha256.slice(0, 12),
            executor: os.userInfo().username,
            resumo: { status: "em_andamento" },
          },
          select: { id: true },
        });
        const agora = new Date();
        for (const l of aGravar) {
          const cabecalho = l.cabecalho!;
          if (l.acao === "criar") {
            await tx.equivalencia.create({
              data: {
                ...cabecalho,
                chaveImportacao: l.chave,
                // Nasce aprovada porque o padrão EM_ANALISE a esconderia do aluno. Rodar de novo não desfaz a decisão
                // que a coordenação tomar depois.
                status: StatusEquivalencia.APROVADA,
                analisadoEm: agora,
                importacaoLoteId: lote.id,
                itens: { createMany: { data: l.itens } },
              },
            });
          } else {
            await tx.equivalencia.update({
              where: { id: l.existenteId! },
              data: {
                ...cabecalho,
                importacaoLoteId: lote.id,
                ...(l.itensMudam ? { itens: { deleteMany: {}, createMany: { data: l.itens } } } : {}),
              },
            });
          }
        }
        const resumo = {
          status: "concluido",
          arquivo: flags.arquivo,
          sha256,
          fonte: quadro.fonte,
          origem: { curso: cursoOrigem.nome, matriz: matrizOrigem.nome },
          equivalente: { curso: cursoEq.nome, codigo: cursoEq.codigo },
          contagens: {
            criar: contar("criar"),
            atualizar: contar("atualizar"),
            manter: contar("manter"),
            pular: contar("pular"),
            conflito: contar("conflito"),
          },
          pares: linhas.map((l) => ({ chave: l.chave, acao: l.acao, motivo: l.motivo, turmas: l.turmas })),
        };
        await tx.importacaoLote.update({
          where: { id: lote.id },
          data: { resumo: resumo as Prisma.InputJsonValue },
        });
        return lote.id;
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
    console.log(`${PREFIXO} gravado: ${aGravar.length} equivalência(s), lote ${loteId}.`);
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
