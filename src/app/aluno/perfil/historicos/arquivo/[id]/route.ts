// Só o próprio aluno baixa o arquivo. Documento de outra pessoa ou que não existe responde 404, sem
// dizer qual dos dois, e o PDF não fica em cache porque tem dados pessoais.
import { obterSessao } from "@/lib/auth/session";
import { documentoDoAluno } from "@/modules/historico-importacao/historicos";

const naoEncontrado = () => new Response("Arquivo não encontrado.", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(_pedido: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessao();
  if (sessao?.user?.role !== "ALUNO") return naoEncontrado();
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return naoEncontrado();
  const documento = await documentoDoAluno(sessao.user.id, id);
  if (!documento) return naoEncontrado();

  const ascii = documento.nomeArquivo.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/["\\]/g, "") || "historico.pdf";
  return new Response(new Uint8Array(documento.conteudo), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(documento.tamanho),
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(documento.nomeArquivo)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
