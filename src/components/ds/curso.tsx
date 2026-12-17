import type { CSSProperties, ReactNode } from "react";

import { Icone, Marcador, Selo } from "./base";
import { CartaoLinha } from "./cartoes";
import { LinkVigiado as Link } from "./link-vigiado";
import { Chip, LinhaChips, Lista } from "./listas";
import { STATUS, cx, horas, numero, type CorDs, type Relacao, type Status } from "./util";

export interface ProgressoDoCurso {
  horasCumpridas: number;
  horasCursando: number;
  exigida: { total: number; obrigatorias: number; optativas: number | null; complementares: number | null; foraDaGrade: number };
  obrigatorias: { total: number; aprovadas: number; cursando: number; horasAprovadas: number };
  optativas: { horasAprovadas: number; horasCursando: number };
}

function textoOptativas({ exigida, optativas }: ProgressoDoCurso): string | null {
  const minimo = exigida.optativas;
  if (!minimo) return optativas.horasAprovadas ? `${numero(optativas.horasAprovadas)} h aprovadas` : null;
  const contam = Math.min(optativas.horasAprovadas, minimo);
  const alem = optativas.horasAprovadas > minimo ? ` (${numero(optativas.horasAprovadas)} h aprovadas)` : "";
  return `${numero(contam)} de ${numero(minimo)} h${alem}`;
}

export function ProgressoCurso({
  progresso,
  variante = "resumo",
  podeCursar,
  hrefPodeCursar,
}: {
  progresso: ProgressoDoCurso;
  variante?: "resumo" | "completo";
  podeCursar?: number;
  hrefPodeCursar?: string;
}) {
  const { exigida, obrigatorias } = progresso;
  const restante = Math.max(exigida.total - progresso.horasCumpridas - progresso.horasCursando, 0);
  const barra = (
    <div
      className="mz-progresso-barra"
      role="img"
      aria-label={`${numero(progresso.horasCumpridas)} de ${numero(exigida.total)} h cumpridas${progresso.horasCursando ? `, ${numero(progresso.horasCursando)} h em curso` : ""}`}
    >
      {progresso.horasCumpridas ? (
        <span className="mz-progresso-seg mz-progresso-seg--aprovadas" style={{ flexGrow: progresso.horasCumpridas }} />
      ) : null}
      {progresso.horasCursando ? (
        <span className="mz-progresso-seg mz-progresso-seg--cursando" style={{ flexGrow: progresso.horasCursando }} />
      ) : null}
      {restante ? <span className="mz-progresso-seg mz-progresso-seg--restante" style={{ flexGrow: restante }} /> : null}
    </div>
  );
  const deTotal = `${obrigatorias.aprovadas} de ${obrigatorias.total}`;
  const emCurso = obrigatorias.cursando ? `, ${obrigatorias.cursando} em curso` : "";
  const optativas = textoOptativas(progresso);

  if (variante === "completo") {
    const pode = podeCursar ? (
      <>
        <Icone nome="lock-open" tamanho={16} />
        {podeCursar === 1 ? "1 obrigatória pode ser cursada agora" : `${podeCursar} obrigatórias podem ser cursadas agora`}
      </>
    ) : null;
    return (
      <div className="mz-progresso mz-progresso--completo">
        <p className="mz-progresso-numero">
          <span className="mz-numero">{numero(progresso.horasCumpridas)}</span> de {numero(exigida.total)} h
        </p>
        {barra}
        <dl className="mz-progresso-partes">
          <div>
            <dt>Obrigatórias</dt>
            <dd>
              {`${deTotal} aprovadas${emCurso}`} ·{" "}
              <span className="mz-nowrap">{`${numero(obrigatorias.horasAprovadas)} de ${numero(exigida.obrigatorias)} h`}</span>
            </dd>
          </div>
          {optativas ? (
            <div>
              <dt>Optativas</dt>
              <dd>{optativas}</dd>
            </div>
          ) : null}
          {exigida.complementares ? (
            <div>
              <dt>Atividades complementares</dt>
              <dd>{numero(exigida.complementares)} h, que o MATRIZE não registra</dd>
            </div>
          ) : null}
          {exigida.foraDaGrade ? (
            <div>
              <dt>Fora da grade</dt>
              <dd>{numero(exigida.foraDaGrade)} h sem disciplina na matriz</dd>
            </div>
          ) : null}
        </dl>
        {pode ? (
          hrefPodeCursar ? (
            <Link href={hrefPodeCursar} className="mz-progresso-texto mz-progresso-pode mz-progresso-pode--link">
              {pode}
            </Link>
          ) : (
            <p className="mz-progresso-texto mz-progresso-pode">{pode}</p>
          )
        ) : null}
      </div>
    );
  }
  return (
    <div className="mz-progresso">
      {barra}
      <p className="mz-progresso-texto">
        <span className="mz-nowrap">{`${numero(progresso.horasCumpridas)} de ${numero(exigida.total)} h`}</span>
        {" · "}
        {`${deTotal} obrigatórias aprovadas${emCurso}`}
        {optativas ? (
          <>
            {" · "}
            <span className="mz-nowrap">Optativas: {optativas}</span>
          </>
        ) : null}
      </p>
    </div>
  );
}

export type DestaqueQuadro = "selecionada" | "antes" | "depois" | "fora";

export function CartaoQuadro({
  codigo,
  nome,
  horas: carga,
  cor,
  status,
  meta,
  inativa,
  destaque,
  href,
  aoClicar,
}: {
  codigo: string;
  nome: ReactNode;
  horas?: number | null;
  cor?: CorDs | null;
  status?: Status;
  meta?: ReactNode;
  inativa?: boolean;
  destaque?: DestaqueQuadro;
  href?: string;
  aoClicar?: () => void;
}) {
  const classe = cx(
    "mz-cartao-quadro",
    inativa && "mz-inativa",
    destaque && `mz-cartao-quadro--${destaque}`,
  );
  const corpo = (
    <>
      {destaque === "antes" ? (
        <span className="mz-cartao-quadro-tag">
          <Icone nome="arrow-up" tamanho={14} />
          Precisa antes
        </span>
      ) : null}
      {destaque === "depois" ? (
        <span className="mz-cartao-quadro-tag">
          <Icone nome="arrow-down" tamanho={14} />
          Libera depois
        </span>
      ) : null}
      <span className="mz-cartao-linha-topo">
        <Marcador cor={cor} inativa={inativa} />
        <span className="mz-codigo">{codigo}</span>
        {carga ? <span className="mz-cartao-horas">{horas(carga)}</span> : null}
      </span>
      <span className="mz-cartao-quadro-nome">{nome}</span>
      {meta ? <span className="mz-cartao-meta">{meta}</span> : null}
      <span className="mz-cartao-quadro-rodape">
        {status ? <Selo status={status} /> : null}
        {inativa && status !== "inativa" ? <Selo status="inativa" /> : null}
      </span>
    </>
  );
  const atual = destaque === "selecionada" ? "true" : undefined;
  if (href) {
    return (
      <Link
        href={href}
        scroll={false}
        className={classe}
        aria-current={atual}
        onClick={
          aoClicar
            ? (e) => {
                if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                aoClicar();
              }
            : undefined
        }
      >
        {corpo}
      </Link>
    );
  }
  return (
    <button type="button" className={cx(classe, "mz-cartao-quadro--botao")} aria-current={atual} onClick={aoClicar}>
      {corpo}
    </button>
  );
}

export type RealceGrafo = "cadeia" | 1 | 2 | 3;

export const classeRealce = (r: RealceGrafo) => (r === "cadeia" ? "cadeia" : `caminho-${r}`);

export function CartaoNo({
  codigo,
  nome,
  cor,
  status,
  foco,
  realce,
  fora,
  x,
  y,
  largura,
  altura,
  aoClicar,
}: {
  codigo: string;
  nome: string;
  cor?: CorDs | null;
  status?: Status;
  foco?: boolean;
  realce?: RealceGrafo;
  fora?: boolean;
  x?: number;
  y?: number;
  largura?: number;
  altura?: number;
  aoClicar?: () => void;
}) {
  const st = status ? STATUS[status] : undefined;
  const estilo: CSSProperties | undefined =
    x !== undefined ? { position: "absolute", left: x, top: y ?? 0, width: largura, height: altura } : undefined;
  return (
    <button
      type="button"
      className={cx("mz-no", foco && "mz-no--foco", realce && `mz-no--${classeRealce(realce)}`, fora && "mz-no--fora")}
      style={estilo}
      onClick={aoClicar}
      aria-current={foco ? "true" : undefined}
      title={`${codigo} ${nome}`}
    >
      <span className={cx("mz-no-faixa", `mz-disc-${cor ?? "slate"}`)} aria-hidden="true" />
      <span className="mz-no-corpo">
        <span className="mz-no-topo">
          <span className="mz-codigo">{codigo}</span>
          {st ? (
            <span className={cx("mz-no-status", `mz-tom-${st.tom}`)}>
              <Icone nome={st.icone} tamanho={14} rotulo={`Status: ${st.rotulo}`} />
            </span>
          ) : null}
        </span>
        <span className="mz-no-nome">{nome}</span>
      </span>
    </button>
  );
}

export interface ItemRelacao {
  chave: string;
  codigo: string;
  nome: string;
  cor?: CorDs | null;
  status?: Status;
  relacao?: Relacao;
  horas?: number | null;
  meta?: ReactNode;
  href?: string;
  aoClicar?: () => void;
}

export function GrafoFoco({
  antes,
  foco,
  depois,
  nivel = 3,
  semFoco,
}: {
  antes: ItemRelacao[];
  foco: ItemRelacao;
  depois: ItemRelacao[];
  nivel?: 2 | 3;
  semFoco?: boolean;
}) {
  const T = nivel === 2 ? "h2" : "h3";
  const item = (x: ItemRelacao) => (
    <CartaoLinha
      key={x.chave}
      codigo={x.codigo}
      nome={x.nome}
      cor={x.cor}
      status={x.status}
      relacao={x.relacao}
      horas={x.horas}
      meta={x.meta}
      href={x.href}
      aoClicar={x.aoClicar}
      scroll={false}
    />
  );
  return (
    <div className="mz-grafo-foco">
      <section className="mz-grafo-foco-bloco" aria-label="Precisa antes">
        <T className="mz-grafo-foco-titulo">
          <Icone nome="arrow-up" tamanho={16} />
          Precisa antes ({antes.length})
        </T>
        {antes.length ? (
          <Lista rotulo="Precisa antes">{antes.map(item)}</Lista>
        ) : (
          <p className="mz-texto-secundario mz-grafo-foco-vazio">Não precisa de nenhuma disciplina antes.</p>
        )}
      </section>
      {semFoco ? null : (
        <div className="mz-grafo-foco-centro">
          <span className="mz-grafo-foco-rotulo">Em foco</span>
          <CartaoLinha
            codigo={foco.codigo}
            nome={foco.nome}
            cor={foco.cor}
            status={foco.status}
            horas={foco.horas}
            meta={foco.meta}
            href={foco.href}
            aoClicar={foco.aoClicar}
            scroll={false}
          />
        </div>
      )}
      <section className="mz-grafo-foco-bloco" aria-label="Libera depois">
        <T className="mz-grafo-foco-titulo">
          <Icone nome="arrow-down" tamanho={16} />
          Libera depois ({depois.length})
        </T>
        {depois.length ? (
          <Lista rotulo="Libera depois">{depois.map(item)}</Lista>
        ) : (
          <p className="mz-texto-secundario mz-grafo-foco-vazio">Não libera outras disciplinas.</p>
        )}
      </section>
    </div>
  );
}

export function CaminhoCritico({
  cadeias,
  ativa,
  aoTrocar,
  itens,
  resumo,
}: {
  cadeias: Array<{ rotulo: string; total: string; cor?: 1 | 2 | 3 }>;
  ativa: number;
  aoTrocar: (indice: number) => void;
  itens: ItemRelacao[];
  resumo?: ReactNode;
}) {
  return (
    <div className="mz-caminho-critico">
      <LinhaChips rotulo="Cadeias mais longas">
        {cadeias.map((c, i) => (
          <Chip
            key={c.rotulo}
            rotulo={
              c.cor ? (
                <>
                  <span className={cx("mz-caminho-ponto", `mz-caminho-ponto-${c.cor}`)} aria-hidden="true" />
                  {c.rotulo}
                </>
              ) : (
                c.rotulo
              )
            }
            contagem={c.total}
            selecionado={i === ativa}
            aoClicar={() => aoTrocar(i)}
          />
        ))}
      </LinhaChips>
      <ol className="mz-caminho-lista">
        {itens.map((x, i) => {
          const corpo = (
            <>
              <span className="mz-caminho-num">{i + 1}</span>
              <span className="mz-caminho-textos">
                <span className="mz-cartao-linha-topo">
                  <Marcador cor={x.cor} />
                  <span className="mz-codigo">{x.codigo}</span>
                  {x.horas ? <span className="mz-cartao-horas">{horas(x.horas)}</span> : null}
                </span>
                <span className="mz-cartao-nome">{x.nome}</span>
                {x.meta ? <span className="mz-cartao-meta">{x.meta}</span> : null}
              </span>
              {x.status ? <Selo status={x.status} /> : null}
            </>
          );
          return (
            <li key={x.chave} className="mz-caminho-item">
              {x.aoClicar ? (
                <button type="button" className="mz-caminho-botao" onClick={x.aoClicar}>
                  {corpo}
                </button>
              ) : (
                corpo
              )}
            </li>
          );
        })}
      </ol>
      {resumo ? <p className="mz-texto-secundario">{resumo}</p> : null}
    </div>
  );
}
