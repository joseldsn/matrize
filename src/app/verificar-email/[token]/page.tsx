import type { Metadata } from "next";

import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { BotaoLink } from "@/components/ds/botao";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { MolduraPublica } from "@/components/shell/publico";
import { verificarEmail, type MotivoLinkInvalido } from "@/modules/registro/service";

import { pedirNovoLinkVerificacaoAction } from "../actions";

export const metadata: Metadata = { title: "Confirmação do email" };

const PROBLEMAS: Record<MotivoLinkInvalido, { titulo: string; texto: string }> = {
  token_invalido: {
    titulo: "Link inválido",
    texto: "Este link de confirmação não é reconhecido. Confira se copiou o endereço completo do email.",
  },
  token_expirado: {
    titulo: "Link expirado",
    texto: "Este link passou da validade de 24 horas. Peça um novo.",
  },
  token_usado: {
    titulo: "Link já usado ou substituído por um mais novo",
    texto: "Cada pedido gera um link novo e invalida o anterior. Use o do email mais recente ou peça outro.",
  },
};

const loginCom = (email: string) => `/login?email=${encodeURIComponent(email)}`;

export default async function VerificarEmailTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const resultado = await verificarEmail(token);

  if (resultado.ok) {
    const ja = resultado.emailJaEstavaVerificado;
    return (
      <MolduraPublica titulo={ja ? "Email já confirmado" : "Email confirmado"} icone={{ nome: "circle-check", tom: "sucesso" }}>
        <p className="mz-texto">{ja ? "Sua conta já estava pronta." : "Sua conta está pronta."}</p>
        <BotaoLink href={loginCom(resultado.email)} larguraTotal>
          Entrar
        </BotaoLink>
      </MolduraPublica>
    );
  }

  const problema = PROBLEMAS[resultado.motivo];
  const { email, contaConfirmada } = resultado;
  return (
    <MolduraPublica titulo={problema.titulo} icone={{ nome: "circle-exclamation", tom: "atencao" }}>
      <p className="mz-texto">
        {contaConfirmada ? "Sua conta já está confirmada. Entre com seu email e senha." : problema.texto}
      </p>
      <div className="mz-pilha mz-pilha--justa">
        {email && contaConfirmada ? (
          <BotaoLink href={loginCom(email)} larguraTotal>
            Entrar
          </BotaoLink>
        ) : email ? (
          <form action={pedirNovoLinkVerificacaoAction}>
            <input type="hidden" name="token" value={token} />
            <BotaoEnviar larguraTotal>Pedir novo link</BotaoEnviar>
          </form>
        ) : (
          <BotaoLink href="/verificar-email" larguraTotal>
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
