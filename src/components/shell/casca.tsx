"use client";

import type { Role } from "@prisma/client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { logoutAction } from "@/app/logout/actions";
import { Icone } from "@/components/ds/base";
import { depoisDoHistorico, Folha } from "@/components/ds/camadas";
import { Lista, LinhaLista } from "@/components/ds/listas";
import type { ItemMenu } from "@/components/ds/menu";
import { BarraLateral, CabecalhoConta, LinkPular } from "@/components/ds/navegacao";
import { BarraInferior, BarraSuperiorDesktop } from "@/components/ds/navegacao-cliente";
import { cx } from "@/components/ds/util";
import { useEntradaDaTela } from "@/lib/use-entrada-da-tela";
import { useNavegar } from "@/lib/use-transicao-vigiada";

import { itensLaterais, localizar, NAVEGACAO, NAVEGACAO_SEM_VINCULO } from "./destinos";
import { FaixaInstitucional } from "./faixa-institucional";

const ID_FORM_SAIR = "mz-sair";

function sair() {
  (document.getElementById(ID_FORM_SAIR) as HTMLFormElement | null)?.requestSubmit();
}

export interface UsuarioCasca {
  nome: string;
  email: string;
  curso?: string;
}

export function Casca({
  papel,
  semVinculo,
  semNavegacao,
  usuario,
  contexto,
  children,
}: {
  papel: Role;
  semVinculo?: boolean;
  semNavegacao?: boolean;
  usuario: UsuarioCasca;
  contexto?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { push } = useNavegar();
  const nav = semVinculo ? NAVEGACAO_SEM_VINCULO : NAVEGACAO[papel];
  const { destino, subativo, ativoBarra } = localizar(nav, pathname);
  const principal = useRef<HTMLElement>(null);
  useEntradaDaTela(principal, pathname);

  const [mais, setMais] = useState(false);
  const pendente = useRef<(() => void) | null>(null);
  const fecharMaisE = (acao: () => void) => {
    pendente.current = acao;
    setMais(false);
  };
  useEffect(() => {
    const acao = pendente.current;
    if (mais || !acao) return;
    pendente.current = null;
    depoisDoHistorico(acao);
  }, [mais]);

  const perfil = nav.mais.find((d) => d.id === "perfil");
  // "Rever os primeiros passos" fica sempre no menu da conta, porque o layout não é refeito a cada
  // navegação e o item não pode depender de o caminho estar aberto ou encerrado.
  const passos = nav.primeirosPassos;
  const manual = nav.manual;
  const itemSair: ItemMenu = { rotulo: "Sair", icone: "arrow-right-from-bracket", aoSelecionar: sair };
  const itensConta: ItemMenu[] = semNavegacao
    ? [itemSair]
    : [
        ...(perfil ? [{ rotulo: perfil.rotulo, icone: perfil.icone, href: perfil.href }] : []),
        ...(passos ? [{ rotulo: "Primeiros passos", icone: "list-check" as const, href: passos }] : []),
        ...(manual ? [{ rotulo: "Manual", icone: "book-open" as const, href: manual }] : []),
        itemSair,
      ];

  return (
    <div className={cx("mz-casca", semNavegacao && "mz-casca--sem-navegacao")}>
      <LinkPular />
      <FaixaInstitucional />
      <BarraSuperiorDesktop
        contexto={semNavegacao ? undefined : contexto}
        usuario={usuario.nome}
        perfil={nav.rotuloPerfil}
        itensConta={itensConta}
        inicio={nav.inicio}
      />
      {semNavegacao ? null : (
        <div className="mz-casca-lateral mz-so-desktop">
          <BarraLateral
            itens={itensLaterais(nav)}
            ativo={destino?.id}
            subativo={subativo}
            rodape={
              <li>
                <button type="submit" form={ID_FORM_SAIR} className="mz-lateral-item">
                  <Icone nome="arrow-right-from-bracket" tamanho={20} />
                  <span>Sair</span>
                </button>
              </li>
            }
          />
        </div>
      )}
      <header className="mz-barra-sup mz-so-celular mz-casca-barra">
        <div className="mz-barra-sup-linha">
          <span className="mz-barra-sup-titulo mz-casca-barra-titulo">{destino?.rotulo ?? "MATRIZE"}</span>
        </div>
      </header>

      <main ref={principal} id="conteudo" tabIndex={-1} className="mz-casca-principal">
        {children}
      </main>

      {semNavegacao ? null : (
        <div className={cx("mz-casca-inferior", "mz-so-celular", nav.barra.length < 4 && "mz-casca-inferior--curta")}>
          <BarraInferior
            itens={nav.barra.map((d) => ({ ...d, rotulo: d.rotuloBarra ?? d.rotulo }))}
            ativo={ativoBarra}
            aoAbrirMais={() => setMais(true)}
            maisAberto={mais}
          />
        </div>
      )}
      <Folha aberta={mais} aoFechar={() => setMais(false)} titulo="Mais" altura="auto" alca>
        <CabecalhoConta nome={usuario.nome} email={usuario.email} perfil={nav.rotuloPerfil} curso={usuario.curso} />
        {nav.mais.length ? (
          <Lista rotulo="Mais opções">
            {nav.mais.map((d) => (
              <LinhaLista
                key={d.id}
                icone={d.icone}
                titulo={d.rotuloMais ?? d.rotulo}
                href={d.href}
                aoClicar={() => fecharMaisE(() => push(d.href))}
                atual={d.id === destino?.id}
                chevron
              />
            ))}
          </Lista>
        ) : null}
        <Lista rotulo="Conta">
          {passos ? (
            <LinhaLista
              icone="list-check"
              titulo="Primeiros passos"
              href={passos}
              aoClicar={() => fecharMaisE(() => push(passos))}
              atual={pathname === passos}
              chevron
            />
          ) : null}
          {manual ? (
            <LinhaLista
              icone="book-open"
              titulo="Manual"
              href={manual}
              aoClicar={() => fecharMaisE(() => push(manual))}
              atual={pathname === manual}
              chevron
            />
          ) : null}
          <LinhaLista icone="arrow-right-from-bracket" titulo="Sair" aoClicar={() => fecharMaisE(sair)} />
        </Lista>
      </Folha>

      <form id={ID_FORM_SAIR} action={logoutAction} hidden />
    </div>
  );
}
