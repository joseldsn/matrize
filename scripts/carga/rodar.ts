/**
 * Orquestra o teste de carga descrito em carga/LEIAME.md.
 *
 *   pnpm carga:rapido    bateria curta nos dois perfis
 *   pnpm carga           bateria completa
 *   pnpm carga:descer    apaga os containers e o volume do teste
 *
 * Os subcomandos são subir, preparar, rodar, relatorio, descer e tudo
 * (pnpm exec tsx scripts/carga/rodar.ts <subcomando>), e as opções estão no carga/LEIAME.md.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const RAIZ = process.cwd();
const PROJETO = "matrize-carga";
const BANCO = "matrize_carga";
const ARQ_ENV = path.join(RAIZ, "carga", ".env.carga");
const ARQ_ESTADO = path.join(RAIZ, "carga", ".estado.json");
const PASTA_RESULTADOS = path.join(RAIZ, "carga", "resultados");
const PASTA_PDFS = path.join(RAIZ, "carga", "pdfs");
const URL_APP = "http://127.0.0.1:3900";
const IMAGEM_K6 = "grafana/k6:1.8.2";
const ACAO_PDF = "lerHistoricosAction";
const COMPOSE = ["compose", "--env-file", ARQ_ENV, "-p", PROJETO, "-f", "docker-compose.prod.yml", "-f", "docker-compose.carga.yml"];

type Perfil = "minimo" | "recomendado";
const PERFIS: Record<Perfil, { rotulo: string; cpuset: string; memApp: string; memDb: string; nucleos: number }> = {
  minimo: { rotulo: "Mínimo (2 vCPU, 4 GB)", cpuset: "0-1", memApp: "2560m", memDb: "1024m", nucleos: 2 },
  recomendado: { rotulo: "Recomendado (4 vCPU, 8 GB)", cpuset: "0-3", memApp: "5120m", memDb: "2560m", nucleos: 4 },
};
const CPUSET_K6 = "4-15";
const NUCLEOS_K6 = 12;

interface Opcoes {
  comando: string;
  perfis: Perfil[];
  rapido: boolean;
  niveis: number[];
  niveisSustentado: number[];
  rodadas: number;
  duracao: string;
  alunos: number;
  semBuild: boolean;
  pasta?: string;
}

function lerOpcoes(argv: string[]): Opcoes {
  const comando = argv[0] ?? "";
  const valor = (nome: string) => {
    const i = argv.indexOf(nome);
    if (i < 0) return undefined;
    const v = argv[i + 1];
    if (!v || v.startsWith("--")) throw new Error(`${nome} exige um valor.`);
    return v;
  };
  const lista = (v: string) => v.split(",").map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n > 0);
  const rapido = argv.includes("--rapido");
  const perfil = valor("--perfil") ?? "ambos";
  if (!["minimo", "recomendado", "ambos"].includes(perfil)) throw new Error("--perfil é minimo, recomendado ou ambos.");
  const o: Opcoes = {
    comando,
    perfis: perfil === "ambos" ? ["minimo", "recomendado"] : [perfil as Perfil],
    rapido,
    niveis: lista(valor("--niveis") ?? (rapido ? "5,20" : "10,25,50,75,100,150,200,300,500")),
    niveisSustentado: lista(valor("--niveis-sustentado") ?? (rapido ? "5,20" : "50,100,200,300,500")),
    rodadas: Number(valor("--rodadas") ?? (rapido ? 1 : 3)),
    duracao: valor("--duracao") ?? (rapido ? "1m" : "5m"),
    alunos: Number(valor("--alunos") ?? 600),
    semBuild: argv.includes("--sem-build"),
    pasta: valor("--pasta"),
  };
  const maior = Math.max(...o.niveis, ...o.niveisSustentado, rapido ? 0 : 150);
  if (maior > o.alunos) throw new Error(`O maior nível (${maior}) passa do número de alunos falsos (--alunos ${o.alunos}).`);
  if (!Number.isInteger(o.rodadas) || o.rodadas < 1) throw new Error("--rodadas precisa ser um inteiro positivo.");
  return o;
}

interface Saida {
  status: number;
  stdout: string;
  stderr: string;
}

function executarSync(cmd: string, args: string[], o: { env?: NodeJS.ProcessEnv; input?: string; herdar?: boolean; permitirFalha?: boolean; shell?: boolean } = {}): Saida {
  const r = spawnSync(cmd, args, {
    cwd: RAIZ,
    env: o.env ?? process.env,
    input: o.input,
    encoding: "utf8",
    shell: o.shell,
    maxBuffer: 256 * 1024 * 1024,
    stdio: o.herdar ? ["ignore", "inherit", "inherit"] : ["pipe", "pipe", "pipe"],
  });
  const s = { status: r.status ?? -1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
  if (s.status !== 0 && !o.permitirFalha) {
    throw new Error(`${cmd} ${args.slice(0, 12).join(" ")} falhou (${s.status}).\n${(s.stderr || s.stdout).trim().slice(-2000)}`);
  }
  return s;
}

function executar(cmd: string, args: string[], o: { env?: NodeJS.ProcessEnv; input?: string; limiteMs?: number } = {}): Promise<Saida & { estourou: boolean }> {
  return new Promise((resolver) => {
    const filho = spawn(cmd, args, { cwd: RAIZ, env: o.env ?? process.env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let estourou = false;
    filho.stdout.setEncoding("utf8").on("data", (t: string) => (stdout += t));
    filho.stderr.setEncoding("utf8").on("data", (t: string) => (stderr += t));
    if (o.input !== undefined) filho.stdin.end(o.input);
    else filho.stdin.end();
    const prazo = o.limiteMs
      ? setTimeout(() => {
          estourou = true;
          filho.kill();
        }, o.limiteMs)
      : undefined;
    filho.on("close", (status) => {
      if (prazo) clearTimeout(prazo);
      resolver({ status: status ?? -1, stdout, stderr, estourou });
    });
    filho.on("error", (e) => {
      if (prazo) clearTimeout(prazo);
      resolver({ status: -1, stdout, stderr: `${stderr}${e.message}`, estourou });
    });
  });
}

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

function lerEnvCarga(): Record<string, string> {
  if (!fs.existsSync(ARQ_ENV)) throw new Error("Falta o carga/.env.carga. Rode pnpm carga:rapido (ou o subcomando subir).");
  const env: Record<string, string> = {};
  for (const linha of fs.readFileSync(ARQ_ENV, "utf8").split(/\r?\n/)) {
    const m = linha.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]!] = m[2]!;
  }
  for (const k of ["POSTGRES_PASSWORD", "AUTH_SECRET", "CARGA_SENHA_ALUNOS", "APP_PORTA"]) {
    if (!env[k]) throw new Error(`O carga/.env.carga não tem ${k}. Apague o arquivo para gerar outro.`);
  }
  return env;
}

function garantirEnvCarga(): void {
  if (fs.existsSync(ARQ_ENV)) return;
  fs.mkdirSync(path.dirname(ARQ_ENV), { recursive: true });
  fs.writeFileSync(
    ARQ_ENV,
    [
      `# Gerado por scripts/carga/rodar.ts em ${new Date().toISOString()}. Só do teste de carga no PC`,
      "# (carga/LEIAME.md); nunca usar estes valores num servidor. Fora do git.",
      `POSTGRES_PASSWORD=${crypto.randomBytes(24).toString("hex")}`,
      `AUTH_SECRET=${crypto.randomBytes(32).toString("base64")}`,
      `CARGA_SENHA_ALUNOS=Carga-${crypto.randomBytes(6).toString("hex")}`,
      "APP_PORTA=127.0.0.1:3900",
      "",
    ].join("\n"),
  );
  console.log("carga/.env.carga gerado (senhas aleatórias, fora do git).");
}

function envDoPerfil(perfil: Perfil): Record<string, string> {
  const p = PERFIS[perfil];
  return { CARGA_CPUSET: p.cpuset, CARGA_MEM_APP: p.memApp, CARGA_MEM_DB: p.memDb, CARGA_CPUSET_K6: CPUSET_K6 };
}

function ambienteCompose(perfil: Perfil): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const k of ["POSTGRES_PASSWORD", "AUTH_SECRET", "APP_PORTA", "PRISMA_CONEXOES", "PRISMA_ESPERA_S", "COMPOSE_PROJECT_NAME", "COMPOSE_FILE", "COMPOSE_PROFILES"]) {
    delete env[k];
  }
  return { ...env, ...lerEnvCarga(), ...envDoPerfil(perfil) };
}

function compose(args: string[], perfil: Perfil = "recomendado", o: { herdar?: boolean; permitirFalha?: boolean } = {}): Saida {
  return executarSync("docker", [...COMPOSE, ...args], { env: ambienteCompose(perfil), ...o });
}

function conferirCompose(): void {
  const c = JSON.parse(compose(["config", "--format", "json"]).stdout) as {
    name?: string;
    services?: Record<string, { env_file?: unknown[]; environment?: Record<string, string>; ports?: { host_ip?: string; published?: string | number }[] }>;
    volumes?: Record<string, { name?: string }>;
  };
  const app = c.services?.app;
  const db = c.services?.db;
  const erros: string[] = [];
  if (c.name !== PROJETO) erros.push(`o projeto é ${c.name}, não ${PROJETO}`);
  if (!app || !db) erros.push("faltam os serviços app e db");
  if (app?.env_file?.length) erros.push("o app lê um env_file (o .env de desenvolvimento)");
  if (app?.environment?.AUTH_URL) erros.push("o app recebeu AUTH_URL (veio de algum .env)");
  if (!/@db:5432\/matrize_carga\?/.test(app?.environment?.DATABASE_URL ?? "")) erros.push("o DATABASE_URL do app não aponta para o matrize_carga");
  if (db?.environment?.POSTGRES_DB !== BANCO) erros.push(`o banco não é o ${BANCO}`);
  for (const [nome, s] of [
    ["app", app],
    ["db", db],
  ] as const) {
    for (const p of s?.ports ?? []) if (p.host_ip !== "127.0.0.1") erros.push(`a porta do ${nome} sai do 127.0.0.1`);
  }
  if (!(db?.ports ?? []).some((p) => String(p.published) === "55432")) erros.push("o banco não está na porta 55432");
  for (const v of Object.values(c.volumes ?? {})) if (!v.name?.startsWith(`${PROJETO}_`)) erros.push(`o volume ${v.name} não é do projeto`);
  if (erros.length) throw new Error(`O compose do teste não passou na conferência: ${erros.join("; ")}.`);
}

function idDoServico(servico: "app" | "db"): string {
  const id = compose(["ps", "-q", servico]).stdout.trim().split(/\r?\n/)[0] ?? "";
  if (!id) throw new Error(`O serviço ${servico} do teste não está de pé. Rode pnpm carga:rapido.`);
  return id;
}

const nomeDoContainer = (id: string) => executarSync("docker", ["inspect", "--format", "{{.Name}}", id]).stdout.trim().replace(/^\//, "");

/**
 * O prazo usa um setTimeout comum porque o AbortSignal.timeout não mantém o processo vivo. Sem nada
 * vivo, o Node sairia no meio da espera com código 0.
 */
async function saudeResponde(): Promise<boolean> {
  const controle = new AbortController();
  const prazo = setTimeout(() => controle.abort(), 5000);
  try {
    return (await fetch(`${URL_APP}/api/saude`, { signal: controle.signal })).ok;
  } catch {
    return false;
  } finally {
    clearTimeout(prazo);
  }
}

async function esperarSaude(limiteS = 300): Promise<void> {
  const fim = Date.now() + limiteS * 1000;
  while (Date.now() < fim) {
    if (await saudeResponde()) return;
    await dormir(2000);
  }
  compose(["logs", "--tail", "40", "app"], "recomendado", { herdar: true, permitirFalha: true });
  throw new Error(`O app não respondeu em ${URL_APP}/api/saude em ${limiteS} s.`);
}

async function subirPerfil(perfil: Perfil, recriar: boolean): Promise<void> {
  compose(["up", "-d", "--no-build", ...(recriar ? ["--force-recreate"] : []), "db", "app"], perfil, { herdar: true });
  await esperarSaude();
}

function limitesDoContainer(id: string): { cpuset: string; memoria: number } {
  const [cpuset, memoria] = executarSync("docker", ["inspect", "--format", "{{.HostConfig.CpusetCpus}}|{{.HostConfig.Memory}}", id]).stdout.trim().split("|");
  return { cpuset: cpuset ?? "", memoria: Number(memoria) };
}

function bytesDe(m: string): number {
  const x = m.trim().match(/^([\d.]+)\s*([kKMGT]?i?B)$/);
  if (!x) return 0;
  const n = Number(x[1]);
  const u = x[2]!.toUpperCase();
  const fator: Record<string, number> = { B: 1, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KIB: 1024, MIB: 1024 ** 2, GIB: 1024 ** 3, TIB: 1024 ** 4 };
  return n * (fator[u] ?? 1);
}
const bytesDoLimite = (m: string) => Number(m.replace(/m$/i, "")) * 1024 * 1024;

interface Estado {
  commit: string;
  sujo: boolean;
  branch: string;
  imagem: string;
  montadaEm: string;
  acaoPdf: string | null;
}

function lerEstado(): Estado | null {
  return fs.existsSync(ARQ_ESTADO) ? (JSON.parse(fs.readFileSync(ARQ_ESTADO, "utf8")) as Estado) : null;
}

function acaoDaImagem(idApp: string): string | null {
  const script = fs.readFileSync(path.join(RAIZ, "scripts", "carga", "achar-acao.cjs"), "utf8");
  const r = executarSync("docker", ["exec", "-i", "-e", `ACAO=${ACAO_PDF}`, idApp, "node", "-"], { input: script, permitirFalha: true });
  if (r.status !== 0) {
    console.warn(`aviso: não deu para procurar o id da ${ACAO_PDF} na imagem: ${r.stderr.trim().slice(-500)}`);
    return null;
  }
  const { encontrados, validos } = JSON.parse(r.stdout.trim() || "{}") as { encontrados?: string[]; validos?: string[] };
  if (!validos?.length && encontrados?.length) console.warn(`aviso: ids da ${ACAO_PDF} fora do manifesto do servidor: ${encontrados.join(", ")}.`);
  if ((validos?.length ?? 0) > 1) console.warn(`aviso: ${validos!.length} ids para a ${ACAO_PDF}; usando o primeiro.`);
  return validos?.[0] ?? null;
}

function git(args: string[]): string {
  return executarSync("git", ["--no-optional-locks", ...args], { permitirFalha: true }).stdout.trim();
}

async function subir(o: Opcoes): Promise<Estado> {
  garantirEnvCarga();
  conferirCompose();
  fs.mkdirSync(PASTA_PDFS, { recursive: true });
  fs.mkdirSync(PASTA_RESULTADOS, { recursive: true });
  if (!o.semBuild) {
    console.log("\n== Imagem de produção (Dockerfile), a partir desta pasta");
    compose(["build", "app"], "recomendado", { herdar: true });
  }
  if (executarSync("docker", ["image", "inspect", IMAGEM_K6], { permitirFalha: true }).status !== 0) {
    console.log(`\n== ${IMAGEM_K6}`);
    executarSync("docker", ["pull", IMAGEM_K6], { herdar: true });
  }
  console.log("\n== Banco e app do teste");
  await subirPerfil("recomendado", false);
  const idApp = idDoServico("app");
  const acaoPdf = acaoDaImagem(idApp);
  if (!acaoPdf) console.warn(`aviso: sem o id da ${ACAO_PDF}, o envio de PDF fica fora da bateria.`);
  const estado: Estado = {
    commit: git(["rev-parse", "--short", "HEAD"]),
    sujo: git(["status", "--porcelain", "--untracked-files=no"]).length > 0,
    branch: git(["rev-parse", "--abbrev-ref", "HEAD"]),
    imagem: executarSync("docker", ["inspect", "--format", "{{.Image}}", idApp]).stdout.trim(),
    montadaEm: new Date().toISOString(),
    acaoPdf,
  };
  fs.writeFileSync(ARQ_ESTADO, `${JSON.stringify(estado, null, 2)}\n`);
  console.log(`App de pé em ${URL_APP} (commit ${estado.commit}${estado.sujo ? " com mudanças sem commit" : ""}).`);
  return estado;
}

function preparar(o: Opcoes): void {
  const env = lerEnvCarga();
  console.log("\n== Banco de ensaio");
  const r = spawnSync(`pnpm exec tsx scripts/carga/preparar-banco.ts --alunos ${o.alunos}`, {
    cwd: RAIZ,
    shell: true,
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: `postgresql://matrize:${env.POSTGRES_PASSWORD}@127.0.0.1:55432/${BANCO}?schema=public`,
      CARGA_SENHA_ALUNOS: env.CARGA_SENHA_ALUNOS,
      NODE_ENV: "development",
    },
  });
  if (r.status !== 0) throw new Error("O preparo do banco falhou (mensagem acima).");
}

function descer(): void {
  if (!fs.existsSync(ARQ_ENV)) garantirEnvCarga();
  console.log(`Apagando os containers e o volume do projeto ${PROJETO}.`);
  compose(["--profile", "carga", "down", "-v", "--remove-orphans"], "recomendado", { herdar: true });
  console.log("Pronto. A imagem matrize-carga-app continua no Docker (docker image rm matrize-carga-app para apagar).");
}

interface Amostras {
  cpu: number[];
  mem: number[];
}

class Monitor {
  private stats?: ChildProcess;
  private sobra = "";
  private timer?: NodeJS.Timeout;
  readonly porPapel: Record<"app" | "db" | "k6", Amostras> = { app: { cpu: [], mem: [] }, db: { cpu: [], mem: [] }, k6: { cpu: [], mem: [] } };
  readonly conexoes: number[] = [];

  constructor(
    private readonly nomes: { app: string; db: string; k6: string },
    private readonly idDb: string,
  ) {}

  iniciar(): void {
    this.stats = spawn("docker", ["stats", "--format", "{{json .}}"], { stdio: ["ignore", "pipe", "ignore"] });
    this.stats.stdout!.setEncoding("utf8").on("data", (t: string) => this.ler(t));
    this.timer = setInterval(() => void this.contarConexoes(), 5000);
  }

  private ler(texto: string): void {
    // eslint-disable-next-line no-control-regex
    const linhas = (this.sobra + texto).replace(/\x1b\[[0-9;]*[A-Za-z]/g, "").split(/\r?\n/);
    this.sobra = linhas.pop() ?? "";
    for (const l of linhas) {
      const i = l.indexOf("{");
      if (i < 0) continue;
      try {
        const s = JSON.parse(l.slice(i)) as { Name?: string; CPUPerc?: string; MemUsage?: string };
        const papel = (["app", "db", "k6"] as const).find((p) => this.nomes[p] === s.Name);
        if (!papel) continue;
        const cpu = Number.parseFloat(s.CPUPerc ?? "");
        if (Number.isFinite(cpu)) this.porPapel[papel].cpu.push(cpu);
        const mem = bytesDe((s.MemUsage ?? "").split("/")[0] ?? "");
        if (mem > 0) this.porPapel[papel].mem.push(mem);
      } catch {
      }
    }
  }

  private async contarConexoes(): Promise<void> {
    const r = await executar("docker", ["exec", "-i", this.idDb, "psql", "-U", "matrize", "-d", BANCO, "-tA"], {
      input: `SELECT count(*) - 1 FROM pg_stat_activity WHERE datname = '${BANCO}';`,
      limiteMs: 10_000,
    });
    const n = Number(r.stdout.trim());
    if (r.status === 0 && Number.isFinite(n)) this.conexoes.push(n);
  }

  parar(): void {
    if (this.timer) clearInterval(this.timer);
    this.stats?.kill();
  }
}

const maximo = (v: number[]) => (v.length ? Math.max(...v) : undefined);
const mediaDe = (v: number[]) => (v.length ? v.reduce((t, x) => t + x, 0) / v.length : undefined);
const AMOSTRAS_MINIMAS = 3;
const picoDeCpu = (v: number[]) => (v.length >= AMOSTRAS_MINIMAS ? maximo(v) : undefined);
const mediaDeCpu = (v: number[]) => (v.length >= AMOSTRAS_MINIMAS ? mediaDe(v) : undefined);

type Cenario = "aquecimento" | "linha_de_base" | "rajada" | "sustentado" | "sustentado_pdf" | "ip_unico";

interface Rodada {
  perfil: Perfil;
  cenario: Cenario;
  alunos: number;
  rodada: number;
  inicio: string;
  fim: string;
  codigoK6: number;
  aprovada: boolean | null;
  invalida?: string;
  motivos: string[];
  login95?: number;
  inicio95?: number;
  tela95?: number;
  prefetch95?: number;
  estatico95?: number;
  pdf95?: number;
  pdfMediana?: number;
  porTela: Record<string, number>;
  falhas?: number;
  erros: Record<string, number>;
  iniciados: number;
  logados: number;
  completos: number;
  cpuApp?: number;
  cpuAppMedia?: number;
  cpuDb?: number;
  cpuK6?: number;
  memApp?: number;
  memDb?: number;
  conexoes?: number;
  logApp: Record<string, number>;
  reinicios: number;
  arquivo: string;
}

interface Contexto {
  o: Opcoes;
  estado: Estado;
  pasta: string;
  inicio: Date;
  perfil: Perfil;
  ids: { app: string; db: string };
  nomes: { app: string; db: string };
  limites: Partial<Record<Perfil, { app: { cpuset: string; memoria: number }; db: { cpuset: string; memoria: number } }>>;
  rodadas: Rodada[];
  senha: string;
}

interface MetricaK6 {
  values?: Record<string, number>;
  thresholds?: Record<string, { ok: boolean }>;
}

const PADROES_DO_LOG: Record<string, RegExp> = {
  "pool do Prisma (P2024)": /P2024/,
  "transação (P2028)": /P2028/,
  "[login]": /\[login\]/,
  "[limite]": /\[limite\]/,
  "[historicos]": /\[historicos\]/,
  "erro do Next": /⨯|Error:/,
};

function psqlNoTeste(ctx: Contexto, sql: string): Saida {
  return executarSync("docker", ["exec", "-i", ctx.ids.db, "psql", "-U", "matrize", "-d", BANCO, "-v", "ON_ERROR_STOP=1", "-tA"], { input: sql });
}

async function esperarOcioso(ctx: Contexto): Promise<void> {
  await dormir(3000);
  const fim = Date.now() + 90_000;
  let calmas = 0;
  while (Date.now() < fim) {
    const r = executarSync("docker", ["stats", "--no-stream", "--format", "{{.CPUPerc}}", ctx.ids.app, ctx.ids.db], { permitirFalha: true });
    const cpus = r.stdout.split(/\r?\n/).filter(Boolean).map((l) => Number.parseFloat(l));
    if (cpus.length === 2 && cpus.every((c) => c < 15)) {
      if (++calmas >= 2) return;
    } else calmas = 0;
  }
}

function reiniciosDoApp(ctx: Contexto): string {
  return executarSync("docker", ["inspect", "--format", "{{.RestartCount}}|{{.State.StartedAt}}", ctx.ids.app], { permitirFalha: true }).stdout.trim();
}

async function rodada(
  ctx: Contexto,
  p: { cenario: Cenario; alunos: number; rodada: number; fracaoPdf?: number },
): Promise<Rodada> {
  const cenarioK6 = p.cenario === "linha_de_base" ? "aquecimento" : p.cenario === "sustentado_pdf" ? "sustentado" : p.cenario;
  psqlNoTeste(ctx, 'DELETE FROM "LimiteTentativa";');
  await esperarOcioso(ctx);

  const base = `${ctx.perfil}-${p.cenario}-${p.alunos}-r${p.rodada}`;
  const pastaHost = path.join(PASTA_RESULTADOS, ctx.pasta);
  const nomeK6 = `${PROJETO}-k6-${Date.now()}`;
  const env: Record<string, string> = {
    CENARIO: cenarioK6,
    ALUNOS: String(p.alunos),
    RODADA: String(ctx.rodadas.length + 1),
    SENHA: ctx.senha,
    ACAO_PDF: ctx.estado.acaoPdf && (cenarioK6 === "aquecimento" || p.fracaoPdf) ? ctx.estado.acaoPdf : "",
    FRACAO_PDF: String(p.fracaoPdf ?? 0),
    DURACAO: ctx.o.duracao,
    JANELA_S: "10",
    SAIDA: `/resultados/${ctx.pasta}/${base}.json`,
    K6_NO_USAGE_REPORT: "true",
  };
  const limiteMs = (cenarioK6 === "sustentado" ? segundos(ctx.o.duracao) + 30 + 180 : 10 + 90 + 120) * 1000 + (cenarioK6 === "aquecimento" ? 300_000 : 0);

  const reiniciosAntes = reiniciosDoApp(ctx);
  const monitor = new Monitor({ ...ctx.nomes, k6: nomeK6 }, ctx.ids.db);
  monitor.iniciar();
  const inicio = new Date();
  process.stdout.write(`${new Date().toLocaleTimeString("pt-BR")}  ${PERFIS[ctx.perfil].rotulo}, ${rotuloCenario(p.cenario)}, ${p.alunos} aluno(s), rodada ${p.rodada}... `);
  const r = await executar(
    "docker",
    [...COMPOSE, "run", "--rm", "-T", "--name", nomeK6, ...Object.entries(env).flatMap(([k, v]) => ["-e", `${k}=${v}`]), "k6", "run", "--quiet", "--no-color", "/scripts/aluno.js"],
    { env: ambienteCompose(ctx.perfil), limiteMs },
  );
  monitor.parar();
  if (r.estourou) executarSync("docker", ["rm", "-f", nomeK6], { permitirFalha: true });
  const fim = new Date();
  fs.writeFileSync(path.join(pastaHost, `${base}.log`), `${r.stdout}\n${r.stderr}`);

  const log = executarSync("docker", ["logs", "--since", inicio.toISOString(), ctx.ids.app], { permitirFalha: true });
  const linhasLog = `${log.stdout}\n${log.stderr}`.split(/\r?\n/);
  const logApp: Record<string, number> = {};
  for (const [rotulo, re] of Object.entries(PADROES_DO_LOG)) {
    const n = linhasLog.filter((l) => re.test(l)).length;
    if (n) logApp[rotulo] = n;
  }
  const reinicios = reiniciosDoApp(ctx) === reiniciosAntes ? 0 : 1;

  let metricas: Record<string, MetricaK6> = {};
  const arquivoJson = path.join(pastaHost, `${base}.json`);
  if (fs.existsSync(arquivoJson)) metricas = (JSON.parse(fs.readFileSync(arquivoJson, "utf8")) as { metrics: Record<string, MetricaK6> }).metrics ?? {};
  const v = (nome: string, est: string) => metricas[nome]?.values?.[est];
  const contagem = (nome: string) => v(nome, "count") ?? 0;

  const erros: Record<string, number> = {};
  for (const [nome, mt] of Object.entries(metricas)) {
    if (nome.startsWith("erro_") && !nome.includes("{") && (mt.values?.count ?? 0) > 0) erros[nome.slice(5)] = mt.values!.count!;
  }
  const porTela: Record<string, number> = {};
  for (const [nome, mt] of Object.entries(metricas)) {
    const x = nome.match(/^pagina_ms\{pagina:(\w+)\}$/);
    if (x && mt.values?.["p(95)"] !== undefined && (mt.values.count ?? 1) > 0) porTela[x[1]!] = mt.values["p(95)"]!;
  }

  const res: Rodada = {
    perfil: ctx.perfil,
    cenario: p.cenario,
    alunos: p.alunos,
    rodada: p.rodada,
    inicio: inicio.toISOString(),
    fim: fim.toISOString(),
    codigoK6: r.status,
    aprovada: null,
    motivos: [],
    login95: v("login_ms", "p(95)"),
    inicio95: v("inicio_ms", "p(95)"),
    tela95: v("pagina_ms", "p(95)"),
    prefetch95: v("prefetch_ms", "p(95)"),
    estatico95: v("estatico_ms", "p(95)"),
    pdf95: v("pdf_ms", "p(95)"),
    pdfMediana: v("pdf_ms", "med"),
    porTela,
    falhas: v("falhas", "rate"),
    erros,
    iniciados: contagem("alunos_iniciados"),
    logados: contagem("alunos_logados"),
    completos: contagem("alunos_completos"),
    cpuApp: picoDeCpu(monitor.porPapel.app.cpu),
    cpuAppMedia: mediaDeCpu(monitor.porPapel.app.cpu),
    cpuDb: picoDeCpu(monitor.porPapel.db.cpu),
    cpuK6: picoDeCpu(monitor.porPapel.k6.cpu),
    memApp: maximo(monitor.porPapel.app.mem),
    memDb: maximo(monitor.porPapel.db.mem),
    conexoes: maximo(monitor.conexoes),
    logApp,
    reinicios,
    arquivo: `${base}.json`,
  };
  avaliar(res, metricas, r);
  ctx.rodadas.push(res);
  escreverRelatorio(ctx);
  console.log(resumoDaRodada(res));
  return res;
}

function avaliar(res: Rodada, metricas: Record<string, MetricaK6>, r: { status: number; estourou: boolean }): void {
  const motivos = res.motivos;
  if (r.estourou) motivos.push("o k6 passou do tempo e foi parado");
  else if (r.status !== 0 && r.status !== 99) motivos.push(`o k6 terminou com o código ${r.status} (veja o .log da rodada)`);
  if (!Object.keys(metricas).length) motivos.push("o k6 não gravou o resumo");
  const rotulos: Record<string, string> = { login_ms: "login p95", inicio_ms: "Início p95", pagina_ms: "telas p95", falhas: "falhas", erro_muitas_tentativas: '"muitas tentativas"' };
  for (const [nome, mt] of Object.entries(metricas)) {
    if (!rotulos[nome]) continue;
    for (const [expr, t] of Object.entries(mt.thresholds ?? {})) {
      if (t.ok) continue;
      if (nome === "falhas") motivos.push(`falhas em ${pct(mt.values?.rate)} (limite ${expr.replace("rate<", "")})`);
      else if (nome === "erro_muitas_tentativas") motivos.push(`${mt.values?.count ?? "?"} "muitas tentativas"`);
      else motivos.push(`${rotulos[nome]} de ${seg(mt.values?.["p(95)"])} (limite ${seg(Number(expr.replace(/^p\(95\)</, "")))})`);
    }
  }
  if (res.cenario === "rajada" && res.completos < res.iniciados) motivos.push(`${res.iniciados - res.completos} de ${res.iniciados} alunos não chegaram ao Início`);
  if (res.cenario === "rajada" && res.iniciados < res.alunos - 1) motivos.push(`só ${res.iniciados} de ${res.alunos} alunos começaram`);
  if ((res.cenario === "sustentado" || res.cenario === "sustentado_pdf") && res.completos < res.alunos) {
    motivos.push(`${res.alunos - res.completos} de ${res.alunos} alunos não chegaram ao Início`);
  }
  if (res.reinicios) motivos.push("o app reiniciou durante a rodada (provável falta de memória)");
  if ((res.cpuK6 ?? 0) > NUCLEOS_K6 * 100 * 0.8) res.invalida = `o k6 usou ${Math.round(res.cpuK6!)}% de CPU e pode ter atrasado os pedidos`;

  if (res.cenario === "rajada" || res.cenario === "sustentado" || res.cenario === "sustentado_pdf") res.aprovada = motivos.length === 0;
  else if (res.cenario === "aquecimento" || res.cenario === "linha_de_base") {
    if (res.completos < 1) motivos.push("o aluno de teste não chegou ao Início");
    if (Object.keys(res.erros).length) motivos.push(`erros: ${Object.entries(res.erros).map(([k, n]) => `${k} ${n}`).join(", ")}`);
  }
}

function segundos(duracao: string): number {
  let total = 0;
  for (const m of duracao.matchAll(/(\d+)\s*(h|m|s)/g)) total += Number(m[1]) * { h: 3600, m: 60, s: 1 }[m[2] as "h" | "m" | "s"];
  return total || 300;
}

async function rodar(o: Opcoes, estado: Estado): Promise<string> {
  const env = lerEnvCarga();
  const agora = new Date();
  const pasta = `${agora.getFullYear()}${String(agora.getMonth() + 1).padStart(2, "0")}${String(agora.getDate()).padStart(2, "0")}_${String(agora.getHours()).padStart(2, "0")}${String(agora.getMinutes()).padStart(2, "0")}${o.rapido ? "_rapido" : ""}`;
  fs.mkdirSync(path.join(PASTA_RESULTADOS, pasta), { recursive: true });
  if (!fs.existsSync(path.join(PASTA_PDFS, "validavel.pdf"))) throw new Error("Faltam os PDFs sintéticos em carga/pdfs. Rode o subcomando preparar.");
  const ctx: Contexto = {
    o,
    estado,
    pasta,
    inicio: agora,
    perfil: o.perfis[0]!,
    ids: { app: "", db: "" },
    nomes: { app: "", db: "" },
    limites: {},
    rodadas: [],
    senha: env.CARGA_SENHA_ALUNOS!,
  };
  console.log(`\n== Bateria ${o.rapido ? "rápida" : "completa"}; resultados em carga/resultados/${pasta}/`);

  for (const perfil of o.perfis) {
    ctx.perfil = perfil;
    console.log(`\n== ${PERFIS[perfil].rotulo}: núcleos ${PERFIS[perfil].cpuset}, app ${PERFIS[perfil].memApp}, banco ${PERFIS[perfil].memDb}`);
    await subirPerfil(perfil, true);
    ctx.ids = { app: idDoServico("app"), db: idDoServico("db") };
    ctx.nomes = { app: nomeDoContainer(ctx.ids.app), db: nomeDoContainer(ctx.ids.db) };
    const limites = { app: limitesDoContainer(ctx.ids.app), db: limitesDoContainer(ctx.ids.db) };
    ctx.limites[perfil] = limites;
    const p = PERFIS[perfil];
    if (limites.app.cpuset !== p.cpuset || limites.db.cpuset !== p.cpuset || limites.app.memoria !== bytesDoLimite(p.memApp) || limites.db.memoria !== bytesDoLimite(p.memDb)) {
      throw new Error(`Os limites do perfil não foram aplicados: ${JSON.stringify(limites)}.`);
    }

    const aq = await rodada(ctx, { cenario: "aquecimento", alunos: 1, rodada: 1 });
    if (aq.motivos.length) {
      throw new Error(`O aquecimento falhou (${aq.motivos.join("; ")}). Veja carga/resultados/${pasta}/${aq.arquivo.replace(".json", ".log")}.`);
    }
    await rodada(ctx, { cenario: "linha_de_base", alunos: 1, rodada: 1 });

    let capacidadeRajada = 0;
    for (const n of o.niveis) {
      let passou = true;
      for (let r = 1; r <= o.rodadas && passou; r++) passou = (await rodada(ctx, { cenario: "rajada", alunos: n, rodada: r })).aprovada === true;
      if (!passou) break;
      capacidadeRajada = n;
    }
    let capacidadeNavegacao = 0;
    for (const n of o.niveisSustentado) {
      if (!((await rodada(ctx, { cenario: "sustentado", alunos: n, rodada: 1 })).aprovada === true)) break;
      capacidadeNavegacao = n;
    }
    if (estado.acaoPdf) await rodada(ctx, { cenario: "sustentado_pdf", alunos: capacidadeNavegacao || o.niveisSustentado[0]!, rodada: 1, fracaoPdf: 0.1 });
    if (!o.rapido) await rodada(ctx, { cenario: "ip_unico", alunos: 150, rodada: 1 });
    console.log(`${p.rotulo}: rajada até ${capacidadeRajada || "nenhum nível"}, navegação até ${capacidadeNavegacao || "nenhum nível"}.`);
  }
  escreverRelatorio(ctx);
  return path.join(PASTA_RESULTADOS, pasta, "relatorio.md");
}

const fmt = (n: number, casas = 0) => n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const seg = (msv?: number) => (msv === undefined ? "-" : msv < 1000 ? `${fmt(msv)} ms` : `${fmt(msv / 1000, 2)} s`);
const pct = (r?: number) => (r === undefined ? "-" : `${fmt(r * 100, r > 0 && r < 0.01 ? 2 : 1)}%`);
const gb = (b?: number) => (b === undefined ? "-" : b >= 1024 ** 3 ? `${fmt(b / 1024 ** 3, 1)} GB` : `${fmt(b / 1024 ** 2)} MB`);
const cpu = (c?: number) => (c === undefined ? "-" : `${fmt(c)}%`);

const NOMES_DAS_TELAS: [string, string][] = [
  ["inicio", "Início"],
  ["matriz", "Matriz"],
  ["horarios", "Horários"],
  ["semana", "Minha semana"],
  ["equivalencias", "Equivalências"],
  ["perfil", "Perfil"],
];
const telasEmOrdem = (porTela: Record<string, number>) =>
  NOMES_DAS_TELAS.filter(([k]) => porTela[k] !== undefined)
    .map(([k, nome]) => `${nome} ${seg(porTela[k])}`)
    .join(", ") || "-";

function rotuloCenario(c: Cenario): string {
  return {
    aquecimento: "aquecimento",
    linha_de_base: "linha de base",
    rajada: "rajada",
    sustentado: "navegação",
    sustentado_pdf: "navegação com 10% enviando PDF",
    ip_unico: "rajada num IP só",
  }[c];
}

function resumoDaRodada(r: Rodada): string {
  const resultado = r.invalida ? "INVÁLIDA" : r.aprovada === true ? "aprovada" : r.aprovada === false ? "REPROVADA" : "ok";
  const partes = [
    resultado,
    r.login95 !== undefined && `login p95 ${seg(r.login95)}`,
    r.inicio95 !== undefined && `Início p95 ${seg(r.inicio95)}`,
    r.tela95 !== undefined && `telas p95 ${seg(r.tela95)}`,
    r.pdf95 !== undefined && `PDF p95 ${seg(r.pdf95)}`,
    `falhas ${pct(r.falhas)}`,
    `CPU app ${cpu(r.cpuApp)}`,
  ].filter(Boolean);
  return `${partes.join(", ")}${r.motivos.length ? ` (${r.motivos.join("; ")})` : ""}`;
}

function capacidade(rodadas: Rodada[], perfil: Perfil, cenario: "rajada" | "sustentado", niveis: number[]): string {
  const doCenario = rodadas.filter((r) => r.perfil === perfil && r.cenario === cenario);
  if (!doCenario.length) return "não medida";
  let aprovado = 0;
  let reprovado: Rodada | undefined;
  for (const n of niveis) {
    const doNivel = doCenario.filter((r) => r.alunos === n);
    if (!doNivel.length) break;
    const falha = doNivel.find((r) => r.aprovada !== true);
    if (falha) {
      reprovado = falha;
      break;
    }
    aprovado = n;
  }
  const invalidas = doCenario.some((r) => r.invalida) ? " (há rodada inválida)" : "";
  if (!reprovado) return `${aprovado} alunos ou mais (todos os níveis passaram)${invalidas}`;
  const base = aprovado ? `${aprovado} alunos` : `abaixo de ${reprovado.alunos} alunos`;
  return `${base}; com ${reprovado.alunos}: ${reprovado.motivos[0] ?? "reprovou"}${invalidas}`;
}

function linhaTabela(r: Rodada): string {
  const resultado = r.invalida ? "inválida" : r.aprovada === true ? "aprovada" : r.aprovada === false ? "**reprovada**" : "informativa";
  const erros = Object.entries(r.erros)
    .map(([k, n]) => `${k.replace(/_/g, " ")} ${n}`)
    .join(", ");
  const log = Object.entries(r.logApp)
    .map(([k, n]) => `${k} ${n}`)
    .join(", ");
  const obs = [...r.motivos, r.invalida, erros && `erros: ${erros}`, log && `no log: ${log}`].filter(Boolean).join("; ");
  return `| ${rotuloCenario(r.cenario)} | ${r.alunos} | ${r.rodada} | ${resultado} | ${seg(r.login95)} | ${seg(r.inicio95)} | ${seg(r.tela95)} | ${seg(r.pdf95)} | ${pct(r.falhas)} | ${cpu(r.cpuApp)} | ${cpu(r.cpuDb)} | ${gb(r.memApp)} | ${gb(r.memDb)} | ${r.conexoes ?? "-"} | ${obs.replace(/\|/g, "/") || "-"} |`;
}

function escreverRelatorio(ctx: Contexto): void {
  const o = ctx.o;
  const e = ctx.estado;
  const processador = os.cpus()[0]?.model.trim() ?? "?";
  const l: string[] = [];
  l.push(`# Teste de carga do MATRIZE, ${ctx.inicio.toLocaleString("pt-BR")}`, "");
  if (o.rapido) {
    l.push(
      "> Bateria rápida: confere que tudo funciona de ponta a ponta (níveis pequenos, 1 rodada, navegação de 1 minuto). Não mede a capacidade; para isso, `pnpm carga`.",
      "",
    );
  }
  l.push(
    `- Imagem de produção (Dockerfile) do commit ${e.commit} na ${e.branch}${e.sujo ? ", com mudanças sem commit" : ""}, montada em ${new Date(e.montadaEm).toLocaleString("pt-BR")}.`,
    `- Banco de ensaio: ${o.alunos} alunos falsos do BSI 2022-2, cada um com o histórico de 5 semestres (2 PDFs sintéticos) e a semana de 2026/2 montada (1 em cada 5 com choque de horário). Dados públicos da FACOM: matrizes publicadas, equivalências e as ofertas 2026/2 do BSI e do BSI-MC.`,
    `- PC: ${processador}, ${os.cpus().length} threads. Cada perfil prende o app e o banco aos mesmos núcleos do Docker, como numa VM; o k6 (${IMAGEM_K6}) roda nos núcleos ${CPUSET_K6}.`,
    `- Critério de cada nível: login p95 até 3 s, Início e telas p95 até 2 s, menos de 1% de falhas e nenhum "muitas tentativas", em ${o.rodadas > 1 ? `todas as ${o.rodadas} rodadas` : "1 rodada"}. A rajada é de ${o.niveis.join(", ")} alunos chegando em 10 s; a navegação, de ${o.niveisSustentado.join(", ")} alunos por ${o.duracao}.`,
    "",
    "## Capacidade medida",
    "",
    "| Perfil | Rajada (login e Início em 10 s) | Navegação contínua | Navegação com 10% enviando PDF |",
    "|---|---|---|---|",
  );
  for (const perfil of o.perfis) {
    const pdf = ctx.rodadas.find((r) => r.perfil === perfil && r.cenario === "sustentado_pdf");
    const textoPdf = !pdf ? "não medida" : pdf.aprovada ? `passou com ${pdf.alunos} (PDF p95 ${seg(pdf.pdf95)})` : `reprovou com ${pdf.alunos}: ${pdf.motivos[0] ?? ""}`;
    l.push(`| ${PERFIS[perfil].rotulo} | ${capacidade(ctx.rodadas, perfil, "rajada", o.niveis)} | ${capacidade(ctx.rodadas, perfil, "sustentado", o.niveisSustentado)} | ${textoPdf} |`);
  }
  l.push("", 'A capacidade é o maior nível aprovado; o primeiro reprovado aparece nas tabelas, com o motivo.', "");

  for (const perfil of o.perfis) {
    const rodadas = ctx.rodadas.filter((r) => r.perfil === perfil);
    if (!rodadas.length) continue;
    const lim = ctx.limites[perfil];
    l.push(`## ${PERFIS[perfil].rotulo}`, "");
    if (lim) l.push(`Limites aplicados: núcleos ${lim.app.cpuset}, app ${gb(lim.app.memoria)}, banco ${gb(lim.db.memoria)}.`, "");
    const base = rodadas.find((r) => r.cenario === "linha_de_base");
    if (base) {
      const pdf = base.pdf95 !== undefined ? `; envio dos dois PDFs ${seg(base.pdf95)}` : "";
      l.push(
        `Linha de base (1 aluno, depois do aquecimento): login ${seg(base.login95)}, primeira carga do Início ${seg(base.inicio95)}; telas pela barra: ${telasEmOrdem(base.porTela)}${pdf}.`,
        "",
      );
    }
    l.push(
      "| Cenário | Alunos | Rodada | Resultado | Login p95 | Início p95 | Telas p95 | PDF p95 | Falhas | CPU app | CPU banco | Memória app | Memória banco | Conexões | Observações |",
      "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|",
      ...rodadas.filter((r) => r.cenario !== "aquecimento").map(linhaTabela),
      "",
    );
    const navegacao = rodadas.filter((r) => r.cenario === "sustentado" && Object.keys(r.porTela).length);
    if (navegacao.length) {
      l.push("Telas na navegação (p95):", "");
      for (const r of navegacao) {
        l.push(`- ${r.alunos} alunos: ${telasEmOrdem(r.porTela)}`);
      }
      l.push("");
    }
  }

  l.push(
    "## Como ler",
    "",
    "- p95: 95% dos pedidos levaram até esse tempo.",
    "- CPU em % de um núcleo do Docker: 100% é um inteiro. App e banco dividem 200% no mínimo e 400% no recomendado.",
    "- Telas: as navegações do aluno pela barra (Início, Matriz, Horários, Minha semana, Equivalências e Perfil), como o navegador pede depois do primeiro carregamento. O Início p95 é o do primeiro carregamento, logo depois do login.",
    "- Conexões: o pico de conexões do app no Postgres. O app abre dois pools do Prisma de até 10 conexões cada (o das páginas e o do middleware, que é um pacote à parte no build), então o teto é 20 por processo.",
    "- Os arquivos de cada rodada (resumo do k6 em JSON e log) ficam nesta pasta.",
    "",
    "## Limites desta medição",
    "",
    "- O processador do PC tende a ser mais rápido, por núcleo, que o de um servidor. Trate a capacidade como teto e peça a VM com folga.",
    "- Cada vCPU é uma thread: no Docker do PC, as threads 0 e 1 são o mesmo núcleo físico, como a vCPU das nuvens. Numa VM em que cada vCPU é um núcleo inteiro, sobra mais.",
    "- Sem proxy reverso e sem TLS, que na VM gastam um pouco de CPU.",
    "- A navegação vai sem o estado do roteador do navegador: o servidor monta a tela inteira, um pouco mais do que no uso real.",
    "- Os PDFs sintéticos não têm fontes embutidas; o histórico de verdade pesa mais na leitura.",
    "- As ofertas são só do BSI e do BSI-MC; a produção também tem as do BCC e do BIA.",
    "",
  );
  const pasta = path.join(PASTA_RESULTADOS, ctx.pasta);
  fs.writeFileSync(path.join(pasta, "relatorio.md"), l.join("\n"));
  fs.writeFileSync(
    path.join(pasta, "rodadas.json"),
    `${JSON.stringify({ opcoes: ctx.o, estado: ctx.estado, inicio: ctx.inicio.toISOString(), limites: ctx.limites, rodadas: ctx.rodadas }, null, 2)}\n`,
  );
}

function reescreverRelatorio(o: Opcoes): string {
  const pastas = fs.existsSync(PASTA_RESULTADOS) ? fs.readdirSync(PASTA_RESULTADOS).filter((p) => fs.existsSync(path.join(PASTA_RESULTADOS, p, "rodadas.json"))).sort() : [];
  const pasta = o.pasta ?? pastas.at(-1);
  if (!pasta) throw new Error("Nenhuma pasta de resultados com rodadas.json.");
  const salvo = JSON.parse(fs.readFileSync(path.join(PASTA_RESULTADOS, pasta, "rodadas.json"), "utf8")) as {
    opcoes: Opcoes;
    estado: Estado;
    inicio: string;
    limites: Contexto["limites"];
    rodadas: Rodada[];
  };
  escreverRelatorio({
    o: salvo.opcoes,
    estado: salvo.estado,
    pasta,
    inicio: new Date(salvo.inicio),
    perfil: salvo.opcoes.perfis[0]!,
    ids: { app: "", db: "" },
    nomes: { app: "", db: "" },
    limites: salvo.limites,
    rodadas: salvo.rodadas,
    senha: "",
  });
  return path.join(PASTA_RESULTADOS, pasta, "relatorio.md");
}

async function main(): Promise<void> {
  const o = lerOpcoes(process.argv.slice(2));
  const relativo = (f: string) => path.relative(RAIZ, f);
  switch (o.comando) {
    case "subir":
      await subir(o);
      break;
    case "preparar":
      preparar(o);
      break;
    case "rodar": {
      idDoServico("app");
      const estado = lerEstado() ?? (await subir({ ...o, semBuild: true }));
      console.log(`\nRelatório: ${relativo(await rodar(o, estado))}`);
      break;
    }
    case "relatorio":
      console.log(`Relatório: ${relativo(reescreverRelatorio(o))}`);
      break;
    case "descer":
      descer();
      break;
    case "tudo": {
      const estado = await subir(o);
      preparar(o);
      const relatorio = await rodar(o, estado);
      console.log(`\nRelatório: ${relativo(relatorio)}`);
      console.log(`O app do teste continua em ${URL_APP} (carga.aluno0001@exemplo.invalid, senha no carga/.env.carga). Para apagar tudo: pnpm carga:descer.`);
      break;
    }
    default:
      throw new Error("Uso: rodar.ts subir|preparar|rodar|relatorio|descer|tudo [--rapido] [--perfil minimo|recomendado|ambos] ...");
  }
}

const vivo = setInterval(() => undefined, 60_000);
main().then(
  () => {
    clearInterval(vivo);
    process.exit(0);
  },
  (e) => {
    console.error(`\n${e instanceof Error ? e.message : e}`);
    process.exit(1);
  },
);
