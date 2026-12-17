/**
 * Aluno virtual do teste de carga, que usa as contas criadas pelo scripts/carga/preparar-banco.ts.
 *
 *   CENARIO=aquecimento  um aluno passa por todas as telas
 *   CENARIO=rajada       ALUNOS chegam em JANELA_S segundos
 *   CENARIO=sustentado   ALUNOS navegam por DURACAO, com pausa de leitura
 *   CENARIO=ip_unico     a rajada com todos no mesmo IP
 *
 * Cada aluno manda o próprio X-Forwarded-For, e, com PROXIES_CONFIAVEIS=1, o app usa esse IP nos
 * limites de tentativas.
 */
import exec from "k6/execution";
import http from "k6/http";
import { sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

const BASE = __ENV.BASE || "http://app:3000";
const CENARIO = __ENV.CENARIO || "aquecimento";
const ALUNOS = Number(__ENV.ALUNOS || 1);
const JANELA_S = Number(__ENV.JANELA_S || 10);
const DURACAO = __ENV.DURACAO || "5m";
const RODADA = Number(__ENV.RODADA || 1);
const PRIMEIRA_CONTA = Number(__ENV.PRIMEIRA_CONTA || 1);
const SENHA = __ENV.SENHA || "";
const ACAO_PDF = __ENV.ACAO_PDF || "";
const FRACAO_PDF = Number(__ENV.FRACAO_PDF || 0);
const SAIDA = __ENV.SAIDA || "";
const LIMITE_LOGIN_MS = Number(__ENV.LIMITE_LOGIN_MS || 3000);
const LIMITE_TELA_MS = Number(__ENV.LIMITE_TELA_MS || 2000);
const LIMITE_FALHAS = Number(__ENV.LIMITE_FALHAS || 0.01);

if (!SENHA) throw new Error("SENHA não definida.");
if (["aquecimento", "rajada", "sustentado", "ip_unico"].indexOf(CENARIO) < 0) throw new Error(`CENARIO desconhecido: ${CENARIO}`);

function segundos(duracao) {
  let total = 0;
  const re = /(\d+)\s*(h|m|s)/g;
  let m;
  while ((m = re.exec(duracao))) total += Number(m[1]) * { h: 3600, m: 60, s: 1 }[m[2]];
  return total || 300;
}
const ESPALHAR_S = Math.min(60, segundos(DURACAO) / 3);

const USA_PDF = Boolean(ACAO_PDF) && (CENARIO === "aquecimento" || FRACAO_PDF > 0);

function ascii(s) {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff;
  return b;
}

/**
 * Monta o corpo que o navegador envia ao chamar lerHistoricosAction. O React põe os campos do
 * FormData com o prefixo "_1_" e, por último, a parte "0" com os argumentos (["$K1"]). A ordem
 * importa, porque o servidor lê a parte "0" assim que ela chega, e os arquivos já precisam estar lá.
 */
function corpoDosHistoricos() {
  const limite = `----matrizeCarga${Math.floor(Math.random() * 1e12).toString(16)}`;
  const partes = [
    { nome: "_1_validavel", arquivo: "historico-validavel.pdf", dados: open("/pdfs/validavel.pdf", "b") },
    { nome: "_1_visual", arquivo: "historico-visual.pdf", dados: open("/pdfs/visual.pdf", "b") },
    { nome: "0", dados: '["$K1"]' },
  ];
  const pedacos = [];
  for (const p of partes) {
    let cabecalho = `--${limite}\r\nContent-Disposition: form-data; name="${p.nome}"`;
    if (p.arquivo) cabecalho += `; filename="${p.arquivo}"\r\nContent-Type: application/pdf`;
    pedacos.push(ascii(`${cabecalho}\r\n\r\n`), typeof p.dados === "string" ? ascii(p.dados) : new Uint8Array(p.dados), ascii("\r\n"));
  }
  pedacos.push(ascii(`--${limite}--\r\n`));
  const corpo = new Uint8Array(pedacos.reduce((t, b) => t + b.length, 0));
  let pos = 0;
  for (const b of pedacos) {
    corpo.set(b, pos);
    pos += b.length;
  }
  return { corpo: corpo.buffer, tipo: `multipart/form-data; boundary=${limite}` };
}
const HISTORICOS = USA_PDF ? corpoDosHistoricos() : null;

const m = {
  login: new Trend("login_ms", true),
  inicio: new Trend("inicio_ms", true),
  pagina: new Trend("pagina_ms", true),
  prefetch: new Trend("prefetch_ms", true),
  estatico: new Trend("estatico_ms", true),
  pdf: new Trend("pdf_ms", true),
  falhas: new Rate("falhas"),
  iniciados: new Counter("alunos_iniciados"),
  logados: new Counter("alunos_logados"),
  completos: new Counter("alunos_completos"),
};
const TIPOS_DE_ERRO = [
  "credenciais",
  "muitas_tentativas",
  "sistema_ocupado",
  "csrf",
  "5xx",
  "tempo",
  "rede",
  "conteudo",
  "estatico",
  "pdf_recusado",
  "outro",
];
const erros = {};
for (const t of TIPOS_DE_ERRO) erros[t] = new Counter(`erro_${t}`);

/** Toda métrica com limite precisa existir mesmo sem erro, para que o zero apareça no resumo. */
function zerarContadores() {
  for (const t of TIPOS_DE_ERRO) erros[t].add(0);
  m.iniciados.add(0);
  m.logados.add(0);
  m.completos.add(0);
}

const PAGINAS = [
  ["/aluno", "inicio", 20],
  ["/aluno/matriz", "matriz", 20],
  ["/aluno/horarios", "horarios", 15],
  ["/aluno/planejador", "semana", 25],
  ["/aluno/equivalencias", "equivalencias", 10],
  ["/aluno/perfil", "perfil", 10],
];
const PREFETCH = ["/aluno/matriz", "/aluno/horarios", "/aluno/equivalencias", "/aluno/perfil", "/aluno/planejador"];

function limites() {
  const t = {};
  if (CENARIO === "rajada") {
    t.login_ms = [`p(95)<${LIMITE_LOGIN_MS}`];
    t.inicio_ms = [`p(95)<${LIMITE_TELA_MS}`];
    t.falhas = [`rate<${LIMITE_FALHAS}`];
    t.erro_muitas_tentativas = ["count<1"];
  }
  if (CENARIO === "sustentado") {
    t.inicio_ms = [`p(95)<${LIMITE_TELA_MS}`];
    t.pagina_ms = [`p(95)<${LIMITE_TELA_MS}`];
    t.falhas = [`rate<${LIMITE_FALHAS}`];
    t.erro_muitas_tentativas = ["count<1"];
  }
  if (CENARIO === "sustentado" || CENARIO === "aquecimento") {
    for (const [, nome] of PAGINAS) t[`pagina_ms{pagina:${nome}}`] = ["p(95)>=0"];
  }
  return t;
}

function cenarios() {
  if (CENARIO === "aquecimento") {
    return { aquecimento: { executor: "per-vu-iterations", vus: 1, iterations: 1, maxDuration: "5m", exec: "aquecimento" } };
  }
  if (CENARIO === "sustentado") {
    return { sustentado: { executor: "constant-vus", vus: ALUNOS, duration: DURACAO, gracefulStop: "30s", exec: "sustentado" } };
  }
  return {
    [CENARIO]: {
      executor: "constant-arrival-rate",
      rate: ALUNOS,
      timeUnit: `${JANELA_S}s`,
      duration: `${JANELA_S}s`,
      preAllocatedVUs: ALUNOS,
      maxVUs: ALUNOS,
      gracefulStop: "90s",
      exec: "rajada",
    },
  };
}

export const options = {
  scenarios: cenarios(),
  thresholds: limites(),
  summaryTrendStats: ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)", "count"],
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 matrize-carga",
};

const emailDoAluno = (i) => `carga.aluno${String(i).padStart(4, "0")}@exemplo.invalid`;

function ipDoAluno(i) {
  if (CENARIO === "ip_unico") return "10.250.0.1";
  return `10.${20 + (RODADA % 200)}.${Math.floor(i / 250) + 1}.${(i % 250) + 1}`;
}

function cabecalhos(ip, extra) {
  return Object.assign({ "X-Forwarded-For": ip, "Accept-Language": "pt-BR,pt;q=0.9", "Accept-Encoding": "gzip, deflate, br" }, extra || {});
}

const rsc = () => Math.floor(Math.random() * 36 ** 5).toString(36);

const avisados = {};
function falhou(tipo, etapa, r) {
  erros[tipo].add(1, { etapa });
  m.falhas.add(true, { etapa });
  if (avisados[tipo] || (CENARIO !== "aquecimento" && exec.vu.idInTest % 25 !== 1)) return;
  avisados[tipo] = true;
  const corpo = r && typeof r.body === "string" ? r.body.slice(0, 300).replace(/\s+/g, " ") : "";
  const destino = r && r.headers ? r.headers["Location"] || "" : "";
  console.warn(`[${etapa}] ${tipo}: status ${r ? r.status : "?"} ${r && r.error ? r.error : ""} ${destino} ${corpo}`);
}
const deuCerto = (etapa) => m.falhas.add(false, { etapa });

function tipoDoStatus(r) {
  if (r.status === 0) return r.error_code === 1050 ? "tempo" : "rede";
  if (r.status >= 500) return "5xx";
  return "outro";
}

function entrar(i, ip, jar) {
  const h = cabecalhos(ip);
  const csrf = http.get(`${BASE}/api/auth/csrf`, { jar, headers: h, tags: { nome: "csrf" }, timeout: "60s" });
  let token = null;
  if (csrf.status === 200) {
    try {
      token = csrf.json("csrfToken");
    } catch (e) {
      token = null;
    }
  }
  if (!token) {
    falhou(csrf.status === 200 ? "conteudo" : tipoDoStatus(csrf), "login", csrf);
    return false;
  }
  const r = http.post(
    `${BASE}/api/auth/callback/credentials`,
    { csrfToken: token, email: emailDoAluno(i), senha: SENHA, callbackUrl: `${BASE}/aluno` },
    { jar, redirects: 0, headers: h, tags: { nome: "login" }, timeout: "60s" },
  );
  m.login.add(r.timings.duration);
  const destino = r.headers["Location"] || "";
  const sessao = Object.keys(jar.cookiesForURL(BASE)).some((n) => n.indexOf("authjs.session-token") === 0);
  if (r.status === 302 && sessao && destino.indexOf("error=") < 0) {
    deuCerto("login");
    return true;
  }
  let tipo = tipoDoStatus(r);
  if (/code=muitas-tentativas/.test(destino)) tipo = "muitas_tentativas";
  else if (/code=sistema-ocupado/.test(destino)) tipo = "sistema_ocupado";
  else if (/error=MissingCSRF/i.test(destino)) tipo = "csrf";
  else if (/error=/.test(destino)) tipo = "credenciais";
  falhou(tipo, "login", r);
  return false;
}

function abrirInicio(ip, jar) {
  const r = http.get(`${BASE}/aluno`, {
    jar,
    redirects: 0,
    headers: cabecalhos(ip, { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" }),
    tags: { nome: "inicio" },
    timeout: "60s",
  });
  m.inicio.add(r.timings.duration);
  if (r.status !== 200) {
    falhou(tipoDoStatus(r), "inicio", r);
    return null;
  }
  if (r.body.indexOf("Olá,") < 0) {
    falhou("conteudo", "inicio", r);
    return null;
  }
  deuCerto("inicio");
  return r.body;
}

function baixarEstaticos(html, ip, jar) {
  const urls = {};
  const re = /\/_next\/static\/[^"'\s<>\\)]+/g;
  let x;
  while ((x = re.exec(html))) urls[x[0]] = true;
  const lista = Object.keys(urls);
  if (!lista.length) return;
  const respostas = http.batch(
    lista.map((u) => ["GET", `${BASE}${u}`, null, { jar, headers: cabecalhos(ip), tags: { nome: "estatico" }, responseType: "none", timeout: "60s" }]),
  );
  let ok = true;
  for (const r of respostas) {
    m.estatico.add(r.timings.duration);
    if (r.status !== 200) {
      ok = false;
      falhou(r.status === 0 || r.status >= 500 ? tipoDoStatus(r) : "estatico", "estatico", r);
    }
  }
  if (ok) deuCerto("estatico");
}

function prefetch(ip, jar) {
  const respostas = http.batch(
    PREFETCH.map((p) => [
      "GET",
      `${BASE}${p}?_rsc=${rsc()}`,
      null,
      {
        jar,
        redirects: 0,
        headers: cabecalhos(ip, { RSC: "1", "Next-Router-Prefetch": "1", Accept: "*/*" }),
        tags: { nome: "prefetch" },
        timeout: "60s",
      },
    ]),
  );
  for (const r of respostas) {
    m.prefetch.add(r.timings.duration);
    if (r.status === 200) deuCerto("prefetch");
    else falhou(tipoDoStatus(r), "prefetch", r);
  }
}

function abrirTela(caminho, nome, ip, jar) {
  const r = http.get(`${BASE}${caminho}?_rsc=${rsc()}`, {
    jar,
    redirects: 0,
    headers: cabecalhos(ip, { RSC: "1", Accept: "*/*" }),
    tags: { nome: "pagina", pagina: nome },
    timeout: "60s",
  });
  m.pagina.add(r.timings.duration, { pagina: nome });
  if (r.status !== 200) return falhou(tipoDoStatus(r), "pagina", r);
  const tipo = r.headers["Content-Type"] || "";
  if (tipo.indexOf("text/x-component") < 0 || /(^|\n)[0-9a-f]+:E\{/.test(r.body)) return falhou("conteudo", "pagina", r);
  deuCerto("pagina");
}

const PESO_TOTAL = PAGINAS.reduce((t, p) => t + p[2], 0);
function sortearTela() {
  let n = Math.random() * PESO_TOTAL;
  for (const p of PAGINAS) {
    n -= p[2];
    if (n < 0) return p;
  }
  return PAGINAS[0];
}

function enviarHistoricos(ip, jar) {
  const r = http.post(`${BASE}/aluno/perfil/historicos`, HISTORICOS.corpo, {
    jar,
    redirects: 0,
    headers: cabecalhos(ip, {
      "Next-Action": ACAO_PDF,
      "Content-Type": HISTORICOS.tipo,
      Accept: "text/x-component",
      Origin: BASE,
    }),
    tags: { nome: "pdf" },
    timeout: "120s",
  });
  m.pdf.add(r.timings.duration);
  if (r.status !== 200) return falhou(tipoDoStatus(r), "pdf", r);
  if (r.body.indexOf('"ok":true') >= 0) return deuCerto("pdf");
  falhou(r.body.indexOf('"ok":false') >= 0 ? "pdf_recusado" : "conteudo", "pdf", r);
}

const pausa = () => 5 + Math.random() * 15;

function chegar(i, ip, jar) {
  m.iniciados.add(1);
  if (!entrar(i, ip, jar)) return false;
  m.logados.add(1);
  const html = abrirInicio(ip, jar);
  if (!html) return false;
  baixarEstaticos(html, ip, jar);
  prefetch(ip, jar);
  m.completos.add(1);
  return true;
}

export function aquecimento() {
  zerarContadores();
  const jar = new http.CookieJar();
  const ip = ipDoAluno(PRIMEIRA_CONTA);
  if (!chegar(PRIMEIRA_CONTA, ip, jar)) return;
  for (const [caminho, nome] of PAGINAS) abrirTela(caminho, nome, ip, jar);
  if (USA_PDF) enviarHistoricos(ip, jar);
}

export function rajada() {
  zerarContadores();
  const i = PRIMEIRA_CONTA + exec.scenario.iterationInTest;
  chegar(i, ipDoAluno(i), new http.CookieJar());
}

let aluno = null;

export function sustentado() {
  if (!aluno) {
    zerarContadores();
    const vu = exec.vu.idInTest;
    const i = PRIMEIRA_CONTA + vu - 1;
    const cadaPdf = FRACAO_PDF > 0 ? Math.max(1, Math.round(1 / FRACAO_PDF)) : 0;
    aluno = { i, ip: ipDoAluno(i), jar: new http.CookieJar(), chegou: null, pdf: USA_PDF && cadaPdf > 0 && vu % cadaPdf === 0 };
    sleep(Math.random() * ESPALHAR_S);
  }
  if (aluno.chegou === null) {
    aluno.chegou = chegar(aluno.i, aluno.ip, aluno.jar);
    sleep(pausa());
    return;
  }
  if (!aluno.chegou) {
    sleep(30);
    return;
  }
  if (aluno.pdf) {
    aluno.pdf = false;
    enviarHistoricos(aluno.ip, aluno.jar);
  } else {
    const [caminho, nome] = sortearTela();
    abrirTela(caminho, nome, aluno.ip, aluno.jar);
  }
  sleep(pausa());
}

function ms(v) {
  return v === undefined || v === null ? "-" : `${Math.round(v)} ms`;
}

export function handleSummary(data) {
  const valor = (nome, est) => (data.metrics[nome] && data.metrics[nome].values ? data.metrics[nome].values[est] : undefined);
  const falhas = valor("falhas", "rate");
  const linha =
    `${CENARIO} com ${ALUNOS} aluno(s): login p95 ${ms(valor("login_ms", "p(95)"))}, Início p95 ${ms(valor("inicio_ms", "p(95)"))}, ` +
    `telas p95 ${ms(valor("pagina_ms", "p(95)"))}, PDF p95 ${ms(valor("pdf_ms", "p(95)"))}, ` +
    `falhas ${falhas === undefined ? "-" : `${(falhas * 100).toFixed(2)}%`}\n`;
  const saida = { stdout: linha };
  if (SAIDA) {
    saida[SAIDA] = JSON.stringify({
      cenario: CENARIO,
      alunos: ALUNOS,
      rodada: RODADA,
      janelaS: JANELA_S,
      duracao: DURACAO,
      fracaoPdf: FRACAO_PDF,
      metrics: data.metrics,
      state: data.state,
    });
  }
  return saida;
}
