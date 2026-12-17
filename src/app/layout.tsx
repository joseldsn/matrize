import type { Metadata, Viewport } from "next";
import { Noto_Sans, Noto_Sans_Mono } from "next/font/google";

import { LeitorMensagens } from "@/components/ds/leitor-mensagens";
import { ProvedorToast } from "@/components/ds/toast";
import { lerMensagem } from "@/lib/mensagens-servidor";
import { Cutucador } from "@/lib/use-transicao-vigiada";

import "./globals.css";

const notoSans = Noto_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const notoSansMono = Noto_Sans_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: { template: "%s | MATRIZE", default: "MATRIZE" },
  description:
    "Plataforma centralizada de matrizes curriculares, horários oficiais e planejamento acadêmico.",
  // Com o sizes no ICO, o Chrome prefere o SVG, que fica branco no tema escuro do navegador.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/logos/matrize-favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/logos/matrize-apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Sem cover, os valores de env(safe-area-inset-*) ficam zerados.
  viewportFit: "cover",
  themeColor: "#FFFFFF",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const mensagem = await lerMensagem();
  return (
    <html lang="pt-BR" className={`${notoSans.variable} ${notoSansMono.variable}`}>
      <body className="mz min-h-screen bg-fundo font-sans text-texto antialiased">
        {/* O #app fica inert quando há folha ou diálogo aberto, por isso as camadas e os toasts ficam fora dele. */}
        <ProvedorToast>
          <div id="app">{children}</div>
          <LeitorMensagens codigo={mensagem?.codigo} id={mensagem?.id} />
        </ProvedorToast>
        <Cutucador />
      </body>
    </html>
  );
}
