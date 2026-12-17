import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string; disciplinaId: string }>;
}): Promise<never> {
  const { id, disciplinaId } = await params;
  redirect(`/coordenacao/matriz/${id}?disciplina=${encodeURIComponent(disciplinaId)}`);
}
