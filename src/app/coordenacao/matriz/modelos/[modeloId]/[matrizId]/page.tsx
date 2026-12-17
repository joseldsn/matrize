import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ matrizId: string }> }): Promise<never> {
  const { matrizId } = await params;
  redirect(`/coordenacao/matriz/${matrizId}`);
}
