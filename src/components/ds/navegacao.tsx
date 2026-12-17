import type { CSSProperties, ReactNode } from "react";

import { Etiqueta, Icone, Selo } from "./base";
import type { NomeIcone } from "./icones";
import { LinkVigiado as Link } from "./link-vigiado";
import { IndicadorAtivo } from "./navegacao-cliente";
import { RolarAtivoAVista } from "./rolagem";
import { cx, type Status } from "./util";

export interface DestinoNavegacao {
  id: string;
  rotulo: string;
  icone: NomeIcone;
  href: string;
  subitens?: Array<{ id: string; rotulo: string; href: string }>;
}

export function LinkPular({ alvo = "#conteudo" }: { alvo?: string }) {
  return (
    <a className="mz-pular" href={alvo}>
      Ir para o conteúdo
    </a>
  );
}

export function BarraLateral({
  itens,
  ativo,
  subativo,
  rodape,
}: {
  itens: DestinoNavegacao[];
  ativo?: string;
  subativo?: string;
  rodape?: ReactNode;
}) {
  return (
    <nav className="mz-lateral" aria-label="Navegação principal">
      <IndicadorAtivo base="mz-lateral" chave={`${ativo ?? ""}|${subativo ?? ""}`} />
      <ul className="mz-lateral-lista">
        {itens.map((d) => {
          const naSecao = d.id === ativo;
          const atual = naSecao && !subativo;
          return (
            <li key={d.id}>
              <Link
                href={d.href}
                className={cx("mz-lateral-item", atual && "mz-lateral-item--ativo", naSecao && "mz-lateral-item--secao")}
                aria-current={atual ? "page" : undefined}
              >
                <Icone nome={d.icone} tamanho={20} />
                <span>{d.rotulo}</span>
              </Link>
              {d.subitens && naSecao ? (
                <ul className="mz-lateral-sub">
                  {d.subitens.map((s) => (
                    <li key={s.id}>
                      <Link
                        href={s.href}
                        className={cx("mz-lateral-item", "mz-lateral-item--sub", s.id === subativo && "mz-lateral-item--ativo")}
                        aria-current={s.id === subativo ? "page" : undefined}
                      >
                        <span>{s.rotulo}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
      {rodape ? <ul className="mz-lateral-lista mz-lateral-rodape">{rodape}</ul> : null}
    </nav>
  );
}

export function AcessoRapido({
  itens,
  colunas = 4,
  rotulo = "Acesso rápido",
}: {
  itens: Array<{ rotulo: string; icone: NomeIcone; href: string; meta?: ReactNode }>;
  colunas?: number;
  rotulo?: string;
}) {
  return (
    <nav aria-label={rotulo}>
      <ul className="mz-acesso" style={{ "--mz-acesso-colunas": String(colunas) } as CSSProperties}>
        {itens.map((it) => (
          <li key={it.href + it.rotulo}>
            <Link className="mz-acesso-item" href={it.href}>
              <Icone nome={it.icone} tamanho={24} />
              <span className="mz-acesso-rotulo">{it.rotulo}</span>
              {it.meta ? <span className="mz-acesso-meta">{it.meta}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export interface ItemTrilha {
  rotulo: string;
  href?: string;
}

export function Trilha({ itens }: { itens: ItemTrilha[] }) {
  return (
    <nav className="mz-trilha" aria-label="Você está em">
      <ol>
        {itens.map((x, i) => (
          <li key={i}>
            {i < itens.length - 1 && x.href ? <Link href={x.href}>{x.rotulo}</Link> : <span aria-current={i === itens.length - 1 ? "page" : undefined}>{x.rotulo}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function CabecalhoPagina({
  trilha,
  titulo,
  contexto,
  selo,
  formaSelo = "preenchido",
  salvamento,
  acoes,
  className,
  idTitulo,
}: {
  trilha?: ItemTrilha[];
  titulo: ReactNode;
  contexto?: ReactNode;
  selo?: Status;
  formaSelo?: "linha" | "preenchido";
  salvamento?: ReactNode;
  acoes?: ReactNode;
  className?: string;
  idTitulo?: string;
}) {
  return (
    <div className={cx("mz-cabecalho", className)}>
      {trilha && trilha.length ? <Trilha itens={trilha} /> : null}
      <div className="mz-cabecalho-linha">
        <div className="mz-cabecalho-textos">
          <div className="mz-cabecalho-titulo-linha">
            <h1 className="mz-titulo-pagina" id={idTitulo}>
              {titulo}
            </h1>
            {selo ? <Selo status={selo} forma={formaSelo} /> : null}
            {salvamento}
          </div>
          {contexto ? <p className="mz-cabecalho-contexto">{contexto}</p> : null}
        </div>
        {acoes ? <div className="mz-cabecalho-acoes">{acoes}</div> : null}
      </div>
    </div>
  );
}

// Abas que trocam de endereço usam links com aria-current, e não role="tab". Com `soDesktop`, a aba
// só aparece a partir de 1024 px, como a Semana do período.
export function Abas({
  itens,
  ativo,
  rotulo,
  className,
}: {
  itens: Array<{ id: string; rotulo: string; href: string; contagem?: ReactNode; soDesktop?: boolean }>;
  ativo: string;
  rotulo: string;
  className?: string;
}) {
  return (
    <nav className={cx("mz-abas", className)} aria-label={rotulo}>
      {itens.map((a) => (
        <Link
          key={a.id}
          href={a.href}
          scroll={false}
          className={cx("mz-aba", a.id === ativo && "mz-aba--ativa", a.soDesktop && "mz-so-desktop")}
          aria-current={a.id === ativo ? "page" : undefined}
        >
          <span>{a.rotulo}</span>
          {a.contagem !== undefined && a.contagem !== null && a.contagem !== "" ? <span className="mz-aba-contagem">{a.contagem}</span> : null}
        </Link>
      ))}
      <RolarAtivoAVista chave={ativo} />
    </nav>
  );
}

export function TituloSecao({
  titulo,
  acao,
  contagem,
  nivel = 2,
  id,
}: {
  titulo: ReactNode;
  acao?: { rotulo: string; href: string };
  contagem?: ReactNode;
  nivel?: 2 | 3;
  id?: string;
}) {
  const T = nivel === 3 ? "h3" : "h2";
  return (
    <div className="mz-titulo-secao">
      <T className="mz-titulo-secao-texto" id={id}>
        {titulo}
        {contagem !== undefined && contagem !== null ? <span className="mz-titulo-secao-contagem"> ({contagem})</span> : null}
      </T>
      {acao ? (
        <Link href={acao.href} className="mz-link">
          {acao.rotulo}
        </Link>
      ) : null}
    </div>
  );
}

export function CabecalhoConta({ nome, email, perfil, curso }: { nome: string; email: string; perfil?: string; curso?: string | null }) {
  return (
    <div className="mz-conta">
      <span className="mz-conta-inicial" aria-hidden="true">
        {nome.trim().charAt(0).toUpperCase() || "?"}
      </span>
      <span className="mz-conta-textos">
        <span className="mz-conta-nome">{nome}</span>
        <span className="mz-linha-meta">{email}</span>
        <span className="mz-conta-etiquetas">
          {perfil ? <Etiqueta>{perfil}</Etiqueta> : null}
          {curso ? <Etiqueta>{curso}</Etiqueta> : null}
        </span>
      </span>
    </div>
  );
}
