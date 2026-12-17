// Acha o id de uma Server Action num build do Next. O id muda a cada build e é o que vai no
// cabeçalho Next-Action. O rodar.ts executa este arquivo dentro do container do app:
//   docker exec -i -e ACAO=lerHistoricosAction <app> node - < scripts/carga/achar-acao.cjs
// Fora do container: RAIZ_NEXT=.next node scripts/carga/achar-acao.cjs
const fs = require("node:fs");
const path = require("node:path");

const NOME = process.env.ACAO || "lerHistoricosAction";
const RAIZ = process.env.RAIZ_NEXT || "/app/.next";

function* arquivos(pasta) {
  for (const e of fs.readdirSync(pasta, { withFileTypes: true })) {
    const f = path.join(pasta, e.name);
    if (e.isDirectory()) yield* arquivos(f);
    else if (f.endsWith(".js")) yield f;
  }
}

const aspas = String.raw`\\?"`;
const padroes = [
  new RegExp(String.raw`createServerReference\)?\(${aspas}([0-9a-f]{20,})${aspas},[^()]*?${aspas}${NOME}${aspas}\)`, "g"),
  new RegExp(String.raw`${aspas}([0-9a-f]{20,})${aspas}:${aspas}${NOME}${aspas}`, "g"),
];

const encontrados = new Set();
for (const f of arquivos(path.join(RAIZ, "static"))) {
  const texto = fs.readFileSync(f, "utf8");
  if (!texto.includes(NOME)) continue;
  for (const re of padroes) for (const m of texto.matchAll(re)) encontrados.add(m[1]);
}
const manifesto = JSON.parse(fs.readFileSync(path.join(RAIZ, "server", "server-reference-manifest.json"), "utf8"));
const validos = [...encontrados].filter((id) => Boolean(manifesto.node && manifesto.node[id]));
process.stdout.write(JSON.stringify({ encontrados: [...encontrados], validos }));
