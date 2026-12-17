import { redirect } from "next/navigation";

export default async function HistoricoAlunoPage({
  searchParams,
}: {
  searchParams: Promise<{ matrizId?: string }>;
}) {
  const { matrizId } = await searchParams;
  redirect(matrizId ? `/aluno/matriz?matriz=${encodeURIComponent(matrizId)}` : "/aluno/matriz");
}
