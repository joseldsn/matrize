import type { Metadata } from "next";

import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { MolduraPublica, emailDoEndereco } from "@/components/shell/publico";

import { ReenvioForm } from "./reenvio-form";

export const metadata: Metadata = { title: "Confirme seu email" };

export default async function VerificarEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const email = emailDoEndereco((await searchParams).email);

  return (
    <MolduraPublica titulo="Confirme seu email">
      {email ? (
        <p className="mz-texto">
          Enviamos um link para <strong className="mz-forte">{email}</strong>. Ele vale por 24 horas.
        </p>
      ) : (
        <p className="mz-texto">Informe o email da conta para receber um novo link de confirmação.</p>
      )}
      <ReenvioForm email={email} />
      <Link href="/login" className="mz-link mz-link--alvo">
        Voltar para o login
      </Link>
    </MolduraPublica>
  );
}
