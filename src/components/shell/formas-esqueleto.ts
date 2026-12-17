// O formato sai do endereço porque o loading.tsx de uma seção também cobre as subrotas. Os endereços
// que não aparecem aqui ficam com o esqueleto genérico.
export type FormaTela = "lista" | "agenda" | "quadro" | "tabela" | "inicio" | "formulario" | "tarefa";

const TAREFAS = new Set(["/admin/importar", "/coordenacao/horarios/importar", "/coordenacao/matriz/importar"]);

const TABELAS = new Set([
  "/coordenacao/horarios",
  "/coordenacao/matriz",
  "/coordenacao/equivalencias",
  "/coordenacao/equivalencias/externas",
  "/coordenacao/equivalencias/instituicoes",
  "/coordenacao/auditoria",
  "/admin/universidades",
  "/admin/cursos",
  "/admin/coordenacoes",
  "/admin/matrizes",
  "/admin/periodos",
  "/admin/auditoria",
]);

const FORMULARIOS = new Set(["nova", "novo", "editar", "duplicar"]);

const NAO_MATRIZ = new Set(["nova", "importar", "modelos"]);

export function formaDoEndereco(caminho: string): FormaTela {
  const limpo = caminho.length > 1 ? caminho.replace(/\/+$/, "") : caminho;
  const partes = limpo.split("/").filter(Boolean);
  if (TAREFAS.has(limpo)) return "tarefa";
  if (FORMULARIOS.has(partes.at(-1) ?? "")) return "formulario";
  if (limpo === "/aluno") return "inicio";
  if (limpo === "/aluno/horarios" || limpo === "/aluno/planejador") return "agenda";
  if (limpo === "/aluno/matriz") return "quadro";
  if (partes.length === 3 && partes[0] === "coordenacao" && partes[1] === "matriz" && !NAO_MATRIZ.has(partes[2]!)) return "quadro";
  if (partes.length === 3 && partes[0] === "admin" && partes[1] === "matrizes") return "quadro";
  if (TABELAS.has(limpo)) return "tabela";
  return "lista";
}
