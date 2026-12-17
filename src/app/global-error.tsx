"use client";

import { LinkVigiado as Link } from "@/components/ds/link-vigiado";

const ESTILO = `
  body { margin: 0; background: #F8F9FA; color: #212529; font-family: "Noto Sans", system-ui, sans-serif; }
  .erro { max-width: 560px; margin: 0 auto; padding: 48px 16px; display: flex; flex-direction: column; gap: 16px; }
  .erro h1 { margin: 0; font-size: 28px; line-height: 36px; font-weight: 700; }
  .erro p { margin: 0; font-size: 16px; line-height: 24px; color: #495057; }
  .erro .acoes { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
  .erro button { min-height: 44px; padding: 0 24px; border: 0; border-radius: 999px; background: #155BCB; color: #FFFFFF; font: inherit; font-weight: 500; cursor: pointer; }
  .erro a { display: inline-flex; align-items: center; min-height: 44px; color: #155BCB; font-weight: 500; }
  .erro :focus-visible { outline: 2px solid #155BCB; outline-offset: 2px; }
`;

export default function ErroGlobal({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body>
        <title>Erro inesperado | MATRIZE</title>
        <style>{ESTILO}</style>
        <main className="erro">
          <h1>Erro inesperado</h1>
          <p>Algo deu errado ao carregar esta tela.</p>
          <div className="acoes">
            <button type="button" onClick={reset}>
              Tentar de novo
            </button>
            <Link href="/">Ir para o início</Link>
          </div>
        </main>
      </body>
    </html>
  );
}
