/**
 * Importa o dataset da FACOM (dados/ufu/facom) no banco de desenvolvimento.
 *
 *   pnpm db:facom                  simula, sem gravar
 *   pnpm db:facom:aplicar          grava
 *   pnpm db:facom -- --verificar   só valida o dataset e os ciclos, sem banco
 *   pnpm db:facom:reset            desfaz o que o dataset criou
 *
 *   --publicar             publica as matrizes depois de importar
 *   --atualizar-conteudo   atualiza as ementas de matriz publicada do dataset
 *   --completar-publicada  com --atualizar-conteudo, troca códigos e cria o que falta, sem apagar
 *   --grade <slug>         só esta grade (repetível)
 *   --forcar               no reset, apaga também os históricos e as ofertas ligados
 *   --raiz <dir>           outra raiz do dataset
 *   --permitir-remoto      aceita banco fora de localhost
 *
 * O script recusa NODE_ENV=production e nunca mexe em matriz publicada que não seja do dataset.
 */

import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { carregarDataset, ErroDataset } from "./importar-facom/carregar";
import {
  importarDataset,
  verificarDataset,
  type OpcoesImportacao,
  type RelatorioGrade,
} from "./importar-facom/importar";
import { resetarDataset } from "./importar-facom/reset";

interface Flags {
  aplicar: boolean;
  publicar: boolean;
  atualizarConteudo: boolean;
  completarPublicada: boolean;
  verificar: boolean;
  reset: boolean;
  forcar: boolean;
  permitirRemoto: boolean;
  grades: string[];
  raiz: string;
}

function parseFlags(argv: string[]): Flags {
  const flags: Flags = {
    aplicar: false,
    publicar: false,
    atualizarConteudo: false,
    completarPublicada: false,
    verificar: false,
    reset: false,
    forcar: false,
    permitirRemoto: false,
    grades: [],
    raiz: path.join("dados", "ufu", "facom"),
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case "--": break;
      case "--aplicar": flags.aplicar = true; break;
      case "--publicar": flags.publicar = true; break;
      case "--atualizar-conteudo": flags.atualizarConteudo = true; break;
      case "--completar-publicada": flags.completarPublicada = true; break;
      case "--verificar": flags.verificar = true; break;
      case "--reset": flags.reset = true; break;
      case "--forcar": flags.forcar = true; break;
      case "--permitir-remoto": flags.permitirRemoto = true; break;
      case "--grade": {
        const valor = argv[++i];
        if (!valor) throw new Error("--grade exige um slug (ex.: --grade bcc-2023-1).");
        flags.grades.push(valor);
        break;
      }
      case "--raiz": {
        const valor = argv[++i];
        if (!valor) throw new Error("--raiz exige um diretório.");
        flags.raiz = valor;
        break;
      }
      default:
        throw new Error(`Flag desconhecida: ${arg}`);
    }
  }
  if (flags.completarPublicada && !flags.atualizarConteudo) {
    throw new Error("--completar-publicada exige --atualizar-conteudo.");
  }
  return flags;
}

function urlBancoEhLocal(): boolean | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return null;
  }
}

function imprimirRelatorioGrade(r: RelatorioGrade): void {
  const d = r.disciplinas;
  console.log(`\n▸ ${r.grade}: matriz ${r.matriz}${r.publicada ? " (PUBLICADA)" : ""}`);
  if (r.motivoPulo) console.log(`    motivo: ${r.motivoPulo}`);
  console.log(
    `    disciplinas: ${d.criadas} criada(s), ${d.atualizadas} atualizada(s), ` +
      `${d.inalteradas} inalterada(s), ${d.puladas} pulada(s)`,
  );
  console.log(
    `    detalhes (ementa etc.): ${r.detalhes.criados} criado(s), ` +
      `${r.detalhes.atualizados} atualizado(s), ${r.detalhes.inalterados} inalterado(s)`,
  );
  console.log(
    `    pré-requisitos: ${r.preRequisitos.criados} criado(s), ` +
      `${r.preRequisitos.existentes} já existiam, ${r.preRequisitos.pulados} pulado(s)`,
  );
  if (r.pendentesConferencia > 0) {
    console.log(`    pendentes de conferência: ${r.pendentesConferencia} disciplina(s)`);
  }
  if (r.carga) {
    const c = r.carga;
    const valores =
      c.total === null
        ? "não informada"
        : `${c.total} h (mínimo de ${c.optativas ?? "?"} h em optativas, ${c.complementares ?? "?"} h de complementares)`;
    const maximo =
      c.maximoSemestre === null ? "" : `; máximo de ${c.maximoSemestre} h por semestre`;
    console.log(`    carga exigida: ${valores}${maximo}${c.mudou ? ", gravada" : ", inalterada"}`);
  }
  if (r.proveniencia) {
    const p = r.proveniencia;
    console.log(`    proveniência da matriz: ${p.length ? `gravada (${p.join(", ")})` : "inalterada"}`);
  }
  if (r.completacao) {
    const c = r.completacao;
    console.log(
      `    completar publicada: ${c.renomeadas.length ? `código trocado em ${c.renomeadas.join(", ")}` : "nenhum código trocado"}; ` +
        `${c.criadas.length ? `criada(s) ${c.criadas.join(", ")}` : "nada a criar"}; ` +
        `${c.reposicionadas} reposicionada(s) no quadro`,
    );
  }
  for (const a of r.avisos) console.log(`    aviso: ${a}`);
}

async function main(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));

  if (process.env.NODE_ENV === "production") {
    throw new Error("Importação bloqueada em produção (NODE_ENV=production).");
  }

  console.log(`[facom] dataset: ${flags.raiz}`);
  const ds = carregarDataset(flags.raiz);
  console.log(
    `[facom] versão ${ds.versao}: ${ds.cursos.length} curso(s), ${ds.fichas.size} ficha(s), ` +
      `${ds.grades.length} grade(s), ${ds.equivalencias.length} arquivo(s) de equivalência`,
  );
  if (ds.avisos.length > 0) {
    console.log(`[facom] avisos do dataset (${ds.avisos.length}):`);
    for (const a of ds.avisos) console.log(`  - ${a}`);
  }

  if (flags.verificar) {
    let falhou = false;
    for (const v of verificarDataset(ds)) {
      const status = v.ciclo ? `CICLO: ${v.ciclo.join(" -> ")}` : "ok";
      console.log(
        `[verificar] ${v.grade}: ${v.itensImportaveis} importável(is), ` +
          `${v.itensPulados} pulado(s): ${status}`,
      );
      for (const a of v.avisos) console.log(`    aviso: ${a}`);
      if (v.ciclo) falhou = true;
    }
    if (falhou) throw new Error("Verificação falhou: ciclo de pré-requisitos no dataset.");
    console.log("[verificar] dataset íntegro.");
    return;
  }

  const prisma = new PrismaClient();
  try {
    await prisma.$queryRaw`SELECT 1`;
    const local = urlBancoEhLocal();
    if (local === false && !flags.permitirRemoto) {
      throw new Error(
        "DATABASE_URL aponta para host remoto. Este script é para DEV local; " +
          "use --permitir-remoto se souber o que está fazendo.",
      );
    }
    if (local === null) {
      console.log("[facom] aviso: não foi possível determinar o host do banco pela DATABASE_URL.");
    }

    if (flags.reset) {
      const r = await resetarDataset(prisma, ds, { forcar: flags.forcar, grades: flags.grades });
      console.log("\n[reset] concluído:");
      for (const m of r.matrizesRemovidas) {
        console.log(`  - matriz ${m.grade} removida (${m.disciplinas} disciplina(s))`);
      }
      console.log(`  - equivalências do dataset removidas: ${r.equivalenciasRemovidas}`);
      const vf = r.vinculosForcados;
      if (vf.historicos + vf.ofertas + vf.planejamentoOfertas + vf.filas + vf.equivalenciasManuais > 0) {
        console.log(
          `  - vínculos removidos (--forcar): ${vf.historicos} histórico(s), ${vf.ofertas} oferta(s), ` +
            `${vf.planejamentoOfertas} planejamento(s), ${vf.filas} entrada(s) na fila de espera, ` +
            `${vf.equivalenciasManuais} equivalência(s) de fora do dataset`,
        );
      }
      for (const a of r.avisos) console.log(`  aviso: ${a}`);
      return;
    }

    const opcoes: OpcoesImportacao = {
      aplicar: flags.aplicar,
      publicar: flags.publicar,
      atualizarConteudo: flags.atualizarConteudo,
      completarPublicada: flags.completarPublicada,
      grades: flags.grades,
    };
    if (!flags.aplicar) {
      console.log("[facom] DRY-RUN: nada será gravado (rode com --aplicar para persistir).");
    }
    const relatorio = await importarDataset(prisma, ds, opcoes);

    for (const r of relatorio.grades) imprimirRelatorioGrade(r);
    const eq = relatorio.equivalencias;
    console.log(
      `\n▸ equivalências: ${eq.criadas} criada(s), ${eq.atualizadas} atualizada(s), ` +
        `${eq.inalteradas} inalterada(s), ${eq.puladas} pulada(s), ${eq.preservadas.length} preservada(s)`,
    );
    for (const c of eq.chavesTrocadas) console.log(`    chave trocada: ${c}`);
    if (eq.preservadas.length > 0) {
      console.log(
        "    preservadas: inativas ou com ação da coordenação na tela; o dataset não muda essas.",
      );
      for (const c of eq.preservadas) console.log(`    preservada: ${c}`);
    }
    if (eq.novas.length > 0 && eq.novas.length <= 10) for (const c of eq.novas) console.log(`    criada: ${c}`);
    for (const a of eq.avisos) console.log(`    aviso: ${a}`);

    console.log(
      relatorio.dryRun
        ? "\n[facom] dry-run concluído: banco intacto."
        : `\n[facom] aplicado: lote ${relatorio.loteId}.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((erro) => {
  if (erro instanceof ErroDataset) {
    console.error(`\n[facom] ${erro.message}`);
  } else {
    console.error(`\n[facom] Falha: ${erro instanceof Error ? erro.message : String(erro)}`);
  }
  process.exit(1);
});
