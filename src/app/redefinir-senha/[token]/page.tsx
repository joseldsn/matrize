import type { Metadata } from "next";

import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { BotaoLink } from "@/components/ds/botao";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { MolduraPublica } from "@/components/shell/publico";
import { validarTokenReset, type MotivoLinkInvalido } from "@/modules/recuperar-senha/service";

import { pedirNovoLinkRedefinicaoAction } from "./actions";
import { RedefinirSenhaForm } from "./redefinir-senha-form";

export const metadata: Metadata = { title: "Nova senha" };

const PROBLEMAS: Record<MotivoLinkInvalido, { titulo: string; texto: string }> = {
  token_invalido: {
    titulo: "Link de redefinição inválido",
    texto: "Este link não é reconhecido. Confira se copiou o endereço completo do email.",
  },
  token_expirado: {
    titulo: "Link de redefinição expirado",
    texto: "Este link passou da validade de 1 hora. Peça um novo.",
  },
  token_usado: {
    titulo: "Link de redefinição já usado ou substituído",
    texto: "Cada pedido gera um link novo e invalida o anterior. Use o do email mais recente ou peça outro.",
  },
};

export default async function RedefinirSenhaTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const resultado = await validarTokenReset(token);

  if (resultado.ok) {
    return (
      <MolduraPublica titulo={`Nova senha para ${resultado.email}`}>
        <RedefinirSenhaForm token={token} email={resultado.email} />
      </MolduraPublica>
    );
  }

  const problema = PROBLEMAS[resultado.motivo];
  return (
    <MolduraPublica titulo={problema.titulo} icone={{ nome: "circle-exclamation", tom: "atencao" }}>
      <p className="mz-texto">{problema.texto}</p>
      <div className="mz-pilha mz-pilha--justa">
        {resultado.email ? (
          <form action={pedirNovoLinkRedefinicaoAction}>
            <input type="hidden" name="token" value={token} />
            <BotaoEnviar larguraTotal>Pedir novo link</BotaoEnviar>
          </form>
        ) : (
          <BotaoLink href="/esqueci-senha" larguraTotal>
            Pedir novo link
          </BotaoLink>
        )}
        <Link href="/login" className="mz-link mz-link--alvo">
          Voltar para o login
        </Link>
      </div>
    </MolduraPublica>
  );
}
