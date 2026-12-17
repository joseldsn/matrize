import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ periodo?: string }>;
}): Promise<never> {
  const { id } = await params;
  const { periodo } = await searchParams;
  const p = Number(periodo);
  redirect(`/coordenacao/matriz/${id}?disciplina=nova${Number.isInteger(p) && p > 0 ? `&periodo=${p}` : ""}`);
}
