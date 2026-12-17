"use client";

import type { Role } from "@prisma/client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { Botao } from "@/components/ds/botao";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { useNavegar } from "@/lib/use-transicao-vigiada";

import { localizar, NAVEGACAO, perfilDoEndereco } from "./destinos";

/**
 * Quando notFound() ou um erro substitui a tela, o Next mantém o título antigo. Este componente
 * ajusta o título da aba e devolve o anterior ao sair.
 */
export function TituloDaAba({ titulo }: { titulo: string }) {
  useEffect(() => {
    const anterior = document.title;
    document.title = `${titulo} | MATRIZE`;
    return () => {
      document.title = anterior;
    };
  }, [titulo]);
  return null;
}

type Voltar = { rotulo: string; href: string };

function voltarDoEndereco(pathname: string): Voltar {
  const papel = perfilDoEndereco(pathname);
  return papel ? { rotulo: "Ir para o meu início", href: NAVEGACAO[papel].inicio } : { rotulo: "Ir para o início", href: "/" };
}

export function PaginaErro({ reset, voltar }: { reset?: () => void; voltar?: Voltar }) {
  const pathname = usePathname();
  const { back, refresh, iniciar } = useNavegar();
  const destino = voltar ?? voltarDoEndereco(pathname);
  const tentarDeNovo = () => {
    if (!reset) {
      if (window.history.length > 1) back();
      else refresh();
      return;
    }
    iniciar(() => {
      refresh();
      reset();
    });
  };
  return (
    <>
      <TituloDaAba titulo="Erro inesperado" />
      <BarraSuperior raiz titulo="Erro inesperado" />
      <CabecalhoPagina titulo="Erro inesperado" className="mz-so-desktop" />
      <div className="mz-conteudo mz-conteudo--estreito">
        <p className="mz-texto" role="alert">
          Algo deu errado ao carregar esta tela.
        </p>
        <div className="mz-pilha mz-pilha--justa">
          <Botao larguraTotal icone="arrows-rotate" onClick={tentarDeNovo}>
            Tentar de novo
          </Botao>
          <Link href={destino.href} className="mz-link mz-link--alvo">
            {destino.rotulo}
          </Link>
        </div>
      </div>
    </>
  );
}

export function VoltarParaSecao({ papel }: { papel: Role }) {
  const pathname = usePathname();
  const { destino } = localizar(NAVEGACAO[papel], pathname);
  if (!destino || destino.href === NAVEGACAO[papel].inicio) return null;
  return (
    <Link href={destino.href} className="mz-link mz-link--alvo">
      Voltar para {destino.rotulo}
    </Link>
  );
}
