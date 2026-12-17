import { Children, Fragment, type MouseEvent, type ReactNode } from "react";

import { Icone, Marcador, Selo } from "./base";
import type { NomeIcone } from "./icones";
import { LinkVigiado as Link } from "./link-vigiado";
import { RolarAtivoAVista } from "./rolagem";
import { cx, type CorDs, type Status, type Tom } from "./util";

export function Lista({
  children,
  rotulo,
  plena,
  cartoes,
  className,
}: {
  children: ReactNode;
  rotulo?: string;
  plena?: boolean;
  cartoes?: boolean;
  className?: string;
}) {
  return (
    <ul className={cx("mz-lista", plena && "mz-lista--plena", cartoes && "mz-lista--cartoes", className)} aria-label={rotulo}>
      {Children.map(children, (c) =>
        c === null || c === undefined || c === false ? null : <li className="mz-lista-item">{c}</li>,
      )}
    </ul>
  );
}

export function CabecalhoGrupo({
  titulo,
  totais,
  fixo,
  id,
  nivel = 2,
}: {
  titulo: ReactNode;
  totais?: ReactNode;
  fixo?: boolean;
  id?: string;
  nivel?: 2 | 3;
}) {
  const T = nivel === 3 ? "h3" : "h2";
  return (
    <div className={cx("mz-grupo", fixo && "mz-grupo--fixo")}>
      <T className="mz-grupo-titulo" id={id}>
        {titulo}
      </T>
      {totais ? <span className="mz-grupo-totais">{totais}</span> : null}
    </div>
  );
}

export function SecaoRecolhivel({
  id,
  titulo,
  contagem,
  aberta,
  aoAlternar,
  nivel = 3,
  children,
}: {
  id: string;
  titulo: ReactNode;
  contagem?: ReactNode;
  aberta: boolean;
  aoAlternar: () => void;
  nivel?: 2 | 3;
  children: ReactNode;
}) {
  const T = nivel === 2 ? "h2" : "h3";
  return (
    <div className="mz-recolhivel">
      <T className="mz-recolhivel-titulo">
        <button type="button" className="mz-recolhivel-botao" aria-expanded={aberta} aria-controls={id} onClick={aoAlternar}>
          <span className="mz-recolhivel-chevron">
            <Icone nome={aberta ? "chevron-down" : "chevron-right"} tamanho={16} />
          </span>
          <span className="mz-recolhivel-rotulo">{titulo}</span>
          {contagem ? <span className="mz-recolhivel-contagem">{contagem}</span> : null}
        </button>
      </T>
      <div id={id} hidden={!aberta}>
        {children}
      </div>
    </div>
  );
}

export interface LinhaListaProps {
  titulo: ReactNode;
  meta?: ReactNode;
  meta2?: ReactNode;
  href?: string;
  aoClicar?: () => void;
  scroll?: boolean;
  icone?: NomeIcone;
  tom?: Tom;
  marcador?: CorDs | null;
  codigo?: ReactNode;
  selo?: Status;
  formaSelo?: "linha" | "preenchido";
  selos?: ReactNode;
  inativa?: boolean;
  perigo?: boolean;
  valor?: ReactNode;
  acao?: ReactNode;
  menu?: ReactNode;
  chevron?: boolean;
  atual?: boolean;
  children?: ReactNode;
}

function abrirComAcao(e: MouseEvent<HTMLAnchorElement>, acao: () => void) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  acao();
}

export function LinhaLista({
  titulo,
  meta,
  meta2,
  href,
  aoClicar,
  scroll,
  icone,
  tom,
  marcador,
  codigo,
  selo,
  formaSelo = "linha",
  selos,
  inativa,
  perigo,
  valor,
  acao,
  menu,
  chevron,
  atual,
  children,
}: LinhaListaProps) {
  const corpo = (
    <>
      <span className="mz-linha-titulo">
        {marcador || inativa ? <Marcador cor={marcador} inativa={inativa} /> : null}
        {codigo ? <span className="mz-codigo">{codigo}</span> : null}
        <span className="mz-linha-titulo-texto">{titulo}</span>
      </span>
      {meta ? <span className="mz-linha-meta">{meta}</span> : null}
      {meta2 ? <span className="mz-linha-meta">{meta2}</span> : null}
      {children}
    </>
  );
  return (
    <div className={cx("mz-linha", inativa && "mz-linha--inativa", perigo && "mz-linha--perigo", atual && "mz-linha--atual")}>
      {icone ? (
        <span className={cx("mz-linha-icone", tom && `mz-tom-${tom}`)}>
          <Icone nome={icone} tamanho={20} />
        </span>
      ) : null}
      {href ? (
        <Link
          href={href}
          scroll={scroll}
          className="mz-linha-principal"
          aria-current={atual ? "true" : undefined}
          onClick={aoClicar ? (e) => abrirComAcao(e, aoClicar) : undefined}
        >
          {corpo}
        </Link>
      ) : aoClicar ? (
        <button type="button" className="mz-linha-principal" onClick={aoClicar} aria-current={atual ? "true" : undefined}>
          {corpo}
        </button>
      ) : (
        <div className="mz-linha-principal">{corpo}</div>
      )}
      {valor ? <span className="mz-linha-valor">{valor}</span> : null}
      {selo ? <Selo status={selo} forma={formaSelo} /> : null}
      {selos}
      {inativa && selo !== "inativa" && selo !== "inativo" ? <Selo status="inativa" /> : null}
      {acao}
      {menu}
      {chevron ? (
        <span className="mz-linha-chevron" aria-hidden="true">
          <Icone nome="chevron-right" tamanho={20} />
        </span>
      ) : null}
    </div>
  );
}

export function Chip({
  rotulo,
  contagem,
  selecionado,
  icone,
  href,
  aoClicar,
  removivel,
}: {
  rotulo: ReactNode;
  contagem?: ReactNode;
  selecionado?: boolean;
  icone?: NomeIcone;
  href?: string;
  aoClicar?: () => void;
  removivel?: boolean;
}) {
  const conteudo = (
    <>
      {selecionado ? <Icone nome="check" tamanho={16} /> : icone ? <Icone nome={icone} tamanho={16} /> : null}
      <span>{rotulo}</span>
      {contagem !== undefined && contagem !== null && contagem !== "" ? <span className="mz-chip-contagem">{contagem}</span> : null}
      {removivel ? <Icone nome="xmark" tamanho={16} rotulo="Remover filtro" /> : null}
    </>
  );
  const classe = cx("mz-chip", selecionado && "mz-chip--sel");
  if (href) {
    return (
      <Link href={href} scroll={false} className={classe} aria-current={selecionado ? "true" : undefined}>
        {conteudo}
      </Link>
    );
  }
  return (
    <button type="button" className={classe} aria-pressed={removivel ? undefined : Boolean(selecionado)} onClick={aoClicar}>
      {conteudo}
    </button>
  );
}

export function LinhaChips({
  children,
  rolagem,
  rotulo = "Filtros",
  chaveAtivo,
}: {
  children: ReactNode;
  rolagem?: boolean;
  rotulo?: string;
  chaveAtivo?: string;
}) {
  return (
    <div className={cx("mz-linha-chips", rolagem && "mz-linha-chips--rolagem")} role="group" aria-label={rotulo}>
      {children}
      {rolagem ? <RolarAtivoAVista chave={chaveAtivo} /> : null}
    </div>
  );
}

export function BotaoFiltros({ contagem = 0, aoClicar }: { contagem?: number; aoClicar?: () => void }) {
  return (
    <button type="button" className={cx("mz-chip", "mz-chip--filtros", contagem > 0 && "mz-chip--ativo")} aria-haspopup="dialog" onClick={aoClicar}>
      <Icone nome="sliders" tamanho={16} />
      <span>{contagem > 0 ? `Filtros (${contagem})` : "Filtros"}</span>
    </button>
  );
}

export interface ColunaTabela {
  rotulo: ReactNode;
  oculto?: boolean;
  largura?: number | string;
  alinhar?: "left" | "right" | "center";
  ordem?: "asc" | "desc";
  visivelDesde?: 1280 | 1440;
}

const classeColuna = (c: ColunaTabela | undefined) => (c?.visivelDesde ? `mz-col-${c.visivelDesde}` : undefined);

export interface LinhaTabela {
  chave: string;
  celulas: ReactNode[];
  inativa?: boolean;
  selecionada?: boolean;
  nota?: ReactNode;
}

export interface GrupoTabela {
  chave: string;
  titulo: ReactNode;
  totais?: ReactNode;
  celulas?: ReactNode[];
  linhas: LinhaTabela[];
}

export function Tabela({
  colunas,
  linhas,
  grupos,
  densa,
  rotulo,
}: {
  colunas: ColunaTabela[];
  linhas?: LinhaTabela[];
  grupos?: GrupoTabela[];
  densa?: boolean;
  rotulo: string;
}) {
  const linha = (l: LinhaTabela) => (
    <Fragment key={l.chave}>
      <tr className={cx(l.selecionada && "mz-tabela-linha--sel", l.inativa && "mz-tabela-linha--inativa", l.nota ? "mz-tabela-linha--com-nota" : null)}>
        {l.celulas.map((c, j) => (
          <td key={j} className={classeColuna(colunas[j])} style={{ textAlign: colunas[j]?.alinhar ?? "left" }}>
            {c}
          </td>
        ))}
      </tr>
      {l.nota ? (
        <tr className={cx("mz-tabela-nota", l.selecionada && "mz-tabela-linha--sel")}>
          <td colSpan={colunas.length}>{l.nota}</td>
        </tr>
      ) : null}
    </Fragment>
  );
  return (
    <div className="mz-tabela-caixa">
      <table className={cx("mz-tabela", densa && "mz-tabela--densa")} aria-label={rotulo}>
        <thead>
          <tr>
            {colunas.map((c, i) => (
              <th
                key={i}
                scope="col"
                className={classeColuna(c)}
                style={{ width: c.largura, textAlign: c.alinhar ?? "left" }}
                aria-sort={c.ordem === "asc" ? "ascending" : c.ordem === "desc" ? "descending" : undefined}
              >
                <span className={cx("mz-th", c.oculto && "mz-vh")}>
                  {c.rotulo}
                  {c.ordem ? <Icone nome={c.ordem === "asc" ? "arrow-up" : "arrow-down"} tamanho={14} /> : null}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        {grupos ? (
          grupos.map((g) => (
            <tbody key={g.chave}>
              <tr className="mz-tabela-grupo">
                <th scope="rowgroup" colSpan={g.celulas ? 1 : colunas.length}>
                  <span className="mz-tabela-grupo-titulo">{g.titulo}</span>
                  {g.totais ? <span className="mz-tabela-grupo-totais">{g.totais}</span> : null}
                </th>
                {g.celulas?.map((c, j) => (
                  <td key={j} style={{ textAlign: colunas[j + 1]?.alinhar ?? "left" }}>
                    {c}
                  </td>
                ))}
              </tr>
              {g.linhas.map(linha)}
            </tbody>
          ))
        ) : (
          <tbody>{(linhas ?? []).map(linha)}</tbody>
        )}
      </table>
    </div>
  );
}

export function CelulaCodigo({ codigo, cor, inativa }: { codigo: ReactNode; cor?: CorDs | null; inativa?: boolean }) {
  return (
    <span className="mz-celula-codigo">
      {cor || inativa ? <Marcador cor={cor} inativa={inativa} /> : null}
      <span className="mz-codigo">{codigo}</span>
    </span>
  );
}

export function CelulaForte({ texto, sub }: { texto: ReactNode; sub?: ReactNode }) {
  return (
    <span className="mz-forte">
      {texto}
      {sub ? <span className="mz-celula-sub">{sub}</span> : null}
    </span>
  );
}

export function CelulaSelos({ children }: { children: ReactNode }) {
  return <span className="mz-celula-selos">{children}</span>;
}

export function CelulaAcoes({ children }: { children: ReactNode }) {
  return <span className="mz-celula-acoes">{children}</span>;
}

