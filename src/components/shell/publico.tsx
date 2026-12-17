import type { ReactNode } from "react";
import { z } from "zod";

import { Icone, Marca } from "@/components/ds/base";
import type { NomeIcone } from "@/components/ds/icones";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { LinkPular } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { cx, type Tom } from "@/components/ds/util";
import { FaixaInstitucional } from "@/components/shell/faixa-institucional";

export const TITULO_APRESENTACAO = "Matrizes curriculares e horários da UFU num lugar só";

export function CabecalhoPublico({
  titulo,
  inicio,
  className,
}: {
  titulo?: ReactNode;
  inicio?: boolean;
  className?: string;
}) {
  return (
    <header className={cx("mz-pub-topo", inicio && "mz-pub-topo--inicio", className)}>
      <div className="mz-pub-topo-linha">
        <Link href="/" className="mz-pub-marca">
          <Marca simbolo linha={null} />
          <span className="mz-vh">, página inicial</span>
        </Link>
      </div>
      {titulo ? <h1 className="mz-titulo-pagina mz-pub-titulo mz-pub-titulo--icone mz-so-celular">{titulo}</h1> : null}
    </header>
  );
}

export function ApresentacaoPublica({ principal }: { principal?: boolean }) {
  const Titulo = principal ? "h1" : "p";
  return (
    <div className="mz-pub-apresentacao mz-so-desktop">
      <Titulo className="mz-titulo-display">{TITULO_APRESENTACAO}</Titulo>
      <div className="mz-pilha mz-pub-frases">
        <p className="mz-texto mz-pub-frase">Alunos: veja o que falta no curso e monte a semana sem choque de horário.</p>
        <p className="mz-texto mz-pub-frase">Coordenações: mantenha matrizes, ofertas e análises de equivalência.</p>
      </div>
    </div>
  );
}

function TituloComIcone({ titulo, icone }: { titulo: ReactNode; icone?: { nome: NomeIcone; tom: Tom } }) {
  if (!icone) return <>{titulo}</>;
  return (
    <>
      <span className={cx("mz-pub-titulo-icone", `mz-tom-${icone.tom}`)}>
        <Icone nome={icone.nome} tamanho={24} />
      </span>
      {titulo}
    </>
  );
}

export function MolduraPublica({
  titulo,
  icone,
  voltar,
  children,
}: {
  titulo: string;
  icone?: { nome: NomeIcone; tom: Tom };
  voltar?: string;
  children: ReactNode;
}) {
  const conteudoTitulo = <TituloComIcone titulo={titulo} icone={icone} />;
  return (
    <div className="mz-pub">
      <LinkPular />
      <FaixaInstitucional />
      {voltar ? (
        <>
          <BarraSuperior titulo={titulo} voltar={voltar} />
          <CabecalhoPublico className="mz-so-desktop" />
        </>
      ) : (
        <CabecalhoPublico titulo={conteudoTitulo} />
      )}
      <main id="conteudo" tabIndex={-1} className="mz-pub-corpo">
        <ApresentacaoPublica />
        <section className="mz-pub-cartao" aria-labelledby="pub-titulo">
          <h1 id="pub-titulo" className="mz-titulo-pagina mz-pub-titulo--icone mz-so-desktop">
            {conteudoTitulo}
          </h1>
          {children}
        </section>
      </main>
    </div>
  );
}

export function emailDoEndereco(valor: string | string[] | undefined): string | undefined {
  if (typeof valor !== "string") return undefined;
  const r = z.string().trim().toLowerCase().email().max(255).safeParse(valor);
  return r.success ? r.data : undefined;
}
