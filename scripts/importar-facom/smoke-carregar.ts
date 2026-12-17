// Carrega o dataset e mostra as contagens e os avisos, sem usar o banco.
// Uso: pnpm exec tsx scripts/importar-facom/smoke-carregar.ts [raiz]
import { carregarDataset } from "./carregar";

const raiz = process.argv[2] ?? "dados/ufu/facom";
try {
  const ds = carregarDataset(raiz);
  console.log("versao:", ds.versao);
  console.log("cursos:", ds.cursos.map((c) => c.slug).join(", "));
  console.log(
    `fichas: ${ds.fichas.size} | grades: ${ds.grades.length} | equivalencias: ${ds.equivalencias.length}`,
  );
  console.log(`avisos (${ds.avisos.length}):`);
  for (const a of ds.avisos) console.log("  -", a);
} catch (e) {
  console.error(String(e));
  process.exitCode = 1;
}
