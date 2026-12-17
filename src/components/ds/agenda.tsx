import type { ReactNode } from "react";

import { Icone, Marcador, Selo } from "./base";
import { DIAS, DIAS_LONGOS, SemQuebra, cx, formatarHora, minutos, type CorDs, type Dia } from "./util";

export interface BlocoAgenda {
  chave: string;
  dia: Dia;
  inicio: string;
  fim: string;
  codigo: string;
  nome: string;
  turma?: string | null;
  sala?: string | null;
  cor?: CorDs | null;
  conflito?: string | boolean | null;
  bloqueada?: boolean;
  equivale?: string | null;
  grupo?: { rotulo: string; itens: ItemDoGrupo[] } | null;
  previa?: "entra" | "sai" | null;
  nota?: string | null;
}

export interface ItemDoGrupo {
  chave: string;
  codigo: string;
  turma?: string | null;
  previa?: boolean;
}

export function cabeNoGrupo(turmas: number, linhas: number, comNota: boolean) {
  const livres = linhas - (comNota ? 1 : 0);
  const titulo = livres >= turmas + 1;
  return { titulo, hora: livres >= turmas + 2, turmas: titulo || livres >= turmas ? turmas : Math.max(1, livres) };
}

export function linhasDoGrupo(altura: number, sobBorda = false, sobreBorda = false) {
  const respiro = 8 + (sobBorda ? 20 : 0) + (sobreBorda ? 20 : 0);
  return Math.max(1, Math.floor((altura - respiro) / 14));
}

export const MENOR_HORA = 24;
export const MAIOR_HORA = 64;

export function alturaDaHoraQueCabe(horas: number, espaco: number) {
  if (!(horas > 0)) return MAIOR_HORA;
  return Math.min(MAIOR_HORA, Math.max(MENOR_HORA, Math.floor(espaco / horas)));
}

export function rolagemParaMostrar({
  topo,
  base,
  rolagem,
  altura,
  cabecalho,
}: {
  topo: number;
  base: number;
  rolagem: number;
  altura: number;
  cabecalho: number;
}): number | null {
  const folga = 8;
  const inicio = rolagem + cabecalho;
  if (topo >= inicio && base <= rolagem + altura) return null;
  const cabe = base - topo + 2 * folga <= altura - cabecalho;
  const nova = !cabe || topo < inicio ? topo - cabecalho - folga : base - altura + folga;
  return Math.max(0, Math.round(nova));
}

export function inicioComMaisAulas(blocos: ReadonlyArray<{ topo: number; base: number }>, vista: number) {
  const aVista = (inicio: number) =>
    blocos.reduce((soma, b) => soma + Math.max(0, Math.min(b.base, inicio + vista) - Math.max(b.topo, inicio)), 0);
  const noTopo = [0, ...blocos.map((b) => b.topo)].sort((a, b) => a - b);
  const naBase = blocos.map((b) => Math.max(0, b.base - vista)).sort((a, b) => a - b);
  let melhor = 0;
  let mais = -1;
  for (const inicio of [...noTopo, ...naBase]) {
    const soma = aVista(inicio);
    if (soma > mais + 0.5) {
      mais = soma;
      melhor = inicio;
    }
  }
  return melhor;
}

export function CartaoBloco({
  codigo,
  nome,
  sala,
  inicio,
  fim,
  cor,
  conflito,
  compacto,
  estreito,
  turma,
  bloqueada,
  equivale,
  grupo,
  previa,
  nota,
  linhas,
}: Omit<BlocoAgenda, "chave" | "dia"> & {
  compacto?: boolean;
  estreito?: boolean;
  linhas?: number;
}) {
  const comConflito = Boolean(conflito);
  const classeCor = `mz-bloco-${cor ?? "slate"}`;
  const classePrevia = previa === "entra" ? "mz-bloco--previa" : previa === "sai" ? "mz-bloco--sai" : null;
  if (grupo && !compacto) {
    const n = grupo.itens.length;
    const { titulo: comTitulo, hora: comHora, turmas: mostradas } = cabeNoGrupo(n, linhas ?? Number.POSITIVE_INFINITY, Boolean(nota));
    const resto = n - mostradas;
    return (
      <div className="mz-bloco mz-bloco--grupo">
        {comTitulo ? (
          <span className="mz-bloco-topo">
            <span className="mz-bloco-grupo-titulo">Conflito</span>
            <Icone nome="triangle-exclamation" tamanho={14} />
          </span>
        ) : null}
        {grupo.itens.slice(0, mostradas).map((i, k) => (
          <span key={i.chave} className="mz-bloco-grupo-item">
            {!comTitulo && k === 0 ? (
              <span className="mz-bloco-grupo-alerta">
                <Icone nome="triangle-exclamation" tamanho={12} />
              </span>
            ) : null}
            <span className="mz-codigo">
              {i.codigo}
              {i.turma ? ` ${i.turma}` : ""}
            </span>
            {i.previa ? <Icone nome="eye" tamanho={12} /> : null}
            {resto && k === mostradas - 1 ? <span className="mz-bloco-grupo-mais">+{resto}</span> : null}
          </span>
        ))}
        {comHora ? (
          <span className="mz-bloco-dado mz-mono">
            <SemQuebra>{`${inicio}–${fim}`}</SemQuebra>
          </span>
        ) : null}
        {nota ? <span className="mz-bloco-nota">{nota}</span> : null}
      </div>
    );
  }
  if (estreito && !compacto) {
    return (
      <div className={cx("mz-bloco", "mz-bloco--estreito", classeCor, comConflito && "mz-bloco--conflito", classePrevia)}>
        {comConflito ? <Icone nome="triangle-exclamation" tamanho={14} rotulo="Conflito" /> : null}
        <span className="mz-codigo">{codigo}</span>
      </div>
    );
  }
  if (compacto) {
    return (
      <div className={cx("mz-bloco", "mz-bloco--compacto", classeCor, comConflito && "mz-bloco--conflito", classePrevia)}>
        {comConflito ? <Icone nome="triangle-exclamation" tamanho={12} rotulo="Conflito" /> : null}
      </div>
    );
  }
  return (
    <div className={cx("mz-bloco", classeCor, comConflito && "mz-bloco--conflito", classePrevia)}>
      {previa ? (
        <span className="mz-bloco-previa">
          {previa === "entra" ? <Icone nome="eye" tamanho={12} /> : null}
          {previa === "entra" ? "Prévia" : "Sai da semana"}
        </span>
      ) : null}
      <span className="mz-bloco-topo">
        <span className="mz-codigo">
          {codigo}
          {turma ? ` · ${turma}` : ""}
        </span>
        {comConflito ? <Icone nome="triangle-exclamation" tamanho={14} rotulo="Conflito" /> : null}
        {!comConflito && bloqueada ? <Icone nome="lock" tamanho={14} rotulo="Bloqueada" /> : null}
      </span>
      <span className="mz-bloco-nome">{nome}</span>
      <span className="mz-bloco-dado mz-mono">
        <SemQuebra>{`${inicio}–${fim}`}</SemQuebra>
      </span>
      {sala ? <span className="mz-bloco-dado">{sala}</span> : null}
      {equivale ? <span className="mz-bloco-dado">Equivale a {equivale}</span> : null}
      {bloqueada ? <span className="mz-bloco-dado mz-bloco-bloqueada">Bloqueada</span> : null}
      {typeof conflito === "string" ? (
        <span className="mz-bloco-conflito">
          <SemQuebra>{conflito}</SemQuebra>
        </span>
      ) : null}
      {nota ? <span className="mz-bloco-nota">{nota}</span> : null}
    </div>
  );
}

function nomeDoBloco(b: BlocoAgenda) {
  if (b.grupo) return [b.grupo.rotulo, b.nota].filter(Boolean).join(". ");
  const partes = [`${b.codigo} ${b.nome}`, `${DIAS_LONGOS[b.dia]} ${b.inicio} a ${b.fim}`];
  if (b.previa) partes.unshift(b.previa === "entra" ? "Prévia" : "Sai da semana");
  if (b.sala) partes.push(b.sala);
  if (b.equivale) partes.push(`equivale a ${b.equivale}`);
  if (b.bloqueada) partes.push("bloqueada");
  if (typeof b.conflito === "string") partes.push(b.conflito.replaceAll("–", " a "));
  else if (b.conflito) partes.push("em conflito");
  if (b.nota) partes.push(b.nota);
  return partes.join(", ");
}

const RESERVA_DA_BORDA = 24;

function BordaForaDaVista({ lado, blocos }: { lado: "acima" | "abaixo"; blocos: readonly BlocoAgenda[] }) {
  return (
    <span className={cx("mz-agenda-borda", `mz-agenda-borda--${lado}`)}>
      <Icone
        nome={lado === "acima" ? "arrow-up" : "arrow-down"}
        tamanho={12}
        rotulo={lado === "acima" ? "Antes das horas à vista" : "Depois das horas à vista"}
      />
      <span className="mz-agenda-borda-horas mz-mono">{blocos.map((b) => `${b.inicio}–${b.fim}`).join(", ")}</span>
    </span>
  );
}

type Posicionado = BlocoAgenda & { _a: number; _b: number; _col: number; _n: number };

function posicionar(lista: readonly BlocoAgenda[]): Posicionado[] {
  const ordem = lista
    .map((b) => ({ ...b, _a: minutos(b.inicio), _b: minutos(b.fim), _col: 0, _n: 1 }))
    .sort((x, y) => x._a - y._a || x._b - y._b);
  const grupos: Posicionado[][] = [];
  for (const b of ordem) {
    const g = grupos.find((gr) => gr.some((o) => o._a < b._b && b._a < o._b));
    if (g) g.push(b);
    else grupos.push([b]);
  }
  return grupos.flatMap((g) => g.map((b, k) => ({ ...b, _col: k, _n: g.length })));
}

export function Agenda({
  modo = "dia",
  dia = "Seg",
  blocos,
  horaInicio = "07:00",
  horaFim = "23:00",
  alturaHora,
  conflitosLargos,
  aoAbrirBloco,
  rotulo,
  dias = DIAS,
}: {
  modo?: "dia" | "semana" | "semana-compacta" | "lista";
  dia?: Dia;
  blocos: BlocoAgenda[];
  horaInicio?: string;
  horaFim?: string;
  alturaHora?: number;
  conflitosLargos?: boolean;
  aoAbrirBloco?: (b: BlocoAgenda) => void;
  rotulo?: string;
  dias?: readonly Dia[];
}) {
  if (modo === "lista") {
    return (
      <ul className="mz-agenda-lista" aria-label={rotulo}>
        {blocos.map((b) => (
          <li key={b.chave} className="mz-agenda-lista-item">
            <span className="mz-agenda-lista-hora mz-mono">
              <SemQuebra>{`${b.inicio}–${b.fim}`}</SemQuebra>
            </span>
            <span className="mz-agenda-lista-textos">
              <span className="mz-cartao-linha-topo">
                <Marcador cor={b.cor} />
                <span className="mz-codigo">{b.codigo}</span>
              </span>
              <span className="mz-cartao-nome">{b.nome}</span>
              {b.sala ? <span className="mz-linha-meta">{b.sala}</span> : null}
              {b.conflito ? (
                <span className="mz-oferta-conflito">
                  <Icone nome="triangle-exclamation" tamanho={16} />
                  <span>{typeof b.conflito === "string" ? <SemQuebra>{b.conflito}</SemQuebra> : "Conflito"}</span>
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    );
  }

  const ini = minutos(horaInicio);
  const fim = minutos(horaFim);
  const marcas: number[] = [];
  for (let m = ini; m < fim; m += 60) marcas.push(m);
  const compacta = modo === "semana-compacta";
  const ah = alturaHora ?? (compacta ? 18 : modo === "semana" ? 48 : 64);
  const altura = ((fim - ini) / 60) * ah;

  const coluna = (lista: readonly BlocoAgenda[], chave: string) => {
    const acima = lista.filter((b) => minutos(b.fim) <= ini);
    const abaixo = lista.filter((b) => minutos(b.inicio) >= fim);
    const dentro = lista.filter((b) => minutos(b.fim) > ini && minutos(b.inicio) < fim);
    return (
      <div key={chave} className="mz-agenda-coluna" style={{ height: altura }}>
        {marcas.map((m) => (
          <span key={m} className="mz-agenda-guia" style={{ top: ((m - ini) / 60) * ah }} />
        ))}
        {acima.length ? <BordaForaDaVista lado="acima" blocos={acima} /> : null}
        {abaixo.length ? <BordaForaDaVista lado="abaixo" blocos={abaixo} /> : null}
        {posicionar(dentro).map((b) => {
          const a = Math.max(b._a, ini);
          const z = Math.min(b._b, fim);
          const estilo = {
            top: ((a - ini) / 60) * ah + 1,
            height: Math.max(((z - a) / 60) * ah - 3, compacta ? 6 : 20),
            left: `calc(${(100 / b._n) * b._col}% + ${b._col ? 2 : 0}px)`,
            width: `calc(${100 / b._n}% - ${b._n > 1 ? 2 : 0}px)`,
          };
          const sob = acima.length > 0 && estilo.top < RESERVA_DA_BORDA;
          const sobre = abaixo.length > 0 && estilo.top + estilo.height > altura - RESERVA_DA_BORDA;
          const sobBorda = cx(sob && "mz-agenda-pos--sob-borda", sobre && "mz-agenda-pos--sobre-borda");
          const previaDoBloco = b.previa ?? (b.grupo?.itens.some((i) => i.previa) ? "entra" : undefined);
          const cartao = (
            <CartaoBloco
              codigo={b.codigo}
              nome={b.nome}
              sala={b.sala}
              inicio={b.inicio}
              fim={b.fim}
              cor={b.cor}
              conflito={b.conflito}
              compacto={compacta}
              estreito={modo === "semana" && b._n > 1 && !conflitosLargos}
              turma={b.turma}
              bloqueada={b.bloqueada}
              equivale={b.equivale}
              grupo={b.grupo}
              previa={b.previa}
              nota={b.nota}
              linhas={b.grupo ? linhasDoGrupo(estilo.height, sob, sobre) : undefined}
            />
          );
          return aoAbrirBloco ? (
            <button
              key={b.chave}
              type="button"
              className={cx("mz-agenda-pos", "mz-agenda-pos--botao", sobBorda)}
              style={estilo}
              data-previa={previaDoBloco}
              aria-label={nomeDoBloco(b)}
              title={compacta || b.grupo || (modo === "semana" && b._n > 1 && !conflitosLargos) ? nomeDoBloco(b) : undefined}
              onClick={() => aoAbrirBloco(b)}
            >
              {cartao}
            </button>
          ) : (
            <div
              key={b.chave}
              className={cx("mz-agenda-pos", sobBorda)}
              style={estilo}
              data-previa={previaDoBloco}
              role="img"
              aria-label={nomeDoBloco(b)}
            >
              {cartao}
            </div>
          );
        })}
      </div>
    );
  };

  const colunaHoras = (
    <div className="mz-agenda-horas" style={{ height: altura }} aria-hidden="true">
      {marcas.map((m, i) =>
        compacta && i % 2 ? null : (
          <span key={m} className="mz-agenda-hora mz-mono" style={{ top: ((m - ini) / 60) * ah }}>
            {compacta ? `${Math.floor(m / 60)}h` : formatarHora(m)}
          </span>
        ),
      )}
    </div>
  );

  if (modo === "dia") {
    return (
      <div className="mz-agenda mz-agenda--dia" role="region" aria-label={rotulo ?? `Aulas de ${DIAS_LONGOS[dia]}`}>
        {colunaHoras}
        {coluna(
          blocos.filter((b) => b.dia === dia),
          dia,
        )}
      </div>
    );
  }

  const conflitoNoDia = (d: Dia) => blocos.some((b) => b.dia === d && b.conflito);
  return (
    <div className={cx("mz-agenda", "mz-agenda--semana", compacta && "mz-agenda--compacta")} role="region" aria-label={rotulo ?? "Semana"}>
      <div className="mz-agenda-cabecalho">
        <span className="mz-agenda-canto" />
        {dias.map((d) => (
          <span key={d} className="mz-agenda-dia">
            {compacta ? d : DIAS_LONGOS[d]}
            {conflitoNoDia(d) ? <Icone nome="triangle-exclamation" tamanho={14} rotulo="conflito" /> : null}
          </span>
        ))}
      </div>
      <div className="mz-agenda-corpo">
        {colunaHoras}
        {dias.map((d) =>
          coluna(
            blocos.filter((b) => b.dia === d),
            d,
          ),
        )}
      </div>
    </div>
  );
}

export interface FaixaAgenda {
  inicio: string;
  fim: string;
  blocos: BlocoAgenda[];
  conflito: boolean;
}

export function SemanaEmLista({
  dias,
  hoje,
  aoAbrirBloco,
  idBase = "semana",
  nivel = 2,
}: {
  dias: ReadonlyArray<{ dia: Dia; faixas: readonly FaixaAgenda[] }>;
  hoje?: Dia | null;
  aoAbrirBloco?: (b: BlocoAgenda) => void;
  idBase?: string;
  nivel?: 2 | 3;
}) {
  const T = nivel === 3 ? "h3" : "h2";
  return (
    <div className="mz-semana-lista">
      {dias.map(({ dia, faixas }) => {
        const idDia = `${idBase}-${DIAS.indexOf(dia)}`;
        const conflitos = faixas.filter((f) => f.conflito).length;
        return (
          <div key={dia} className="mz-semana-lista-dia">
            <div className="mz-semana-lista-cabeca">
              <T className="mz-semana-lista-titulo" id={idDia}>
                {DIAS_LONGOS[dia]}
                {dia === hoje ? <span className="mz-semana-lista-hoje"> (hoje)</span> : null}
              </T>
              {conflitos ? (
                <span className="mz-semana-lista-conflitos">
                  <Icone nome="triangle-exclamation" tamanho={14} />
                  {conflitos === 1 ? "1 conflito" : `${conflitos} conflitos`}
                </span>
              ) : null}
            </div>
            <ul className="mz-agenda-lista mz-agenda-lista--semana" aria-labelledby={idDia}>
              {faixas.map((f) => {
                const id = `${idDia}-${f.inicio.replace(":", "")}`;
                return (
                  <li key={id} className={cx("mz-agenda-lista-item", f.conflito && "mz-agenda-lista-item--conflito")}>
                    <span className="mz-agenda-lista-hora mz-mono" id={`${id}-hora`}>
                      <span>{f.inicio}</span>
                      <span className="mz-vh"> a </span>
                      <span className="mz-agenda-lista-hora-fim">{f.fim}</span>
                    </span>
                    <div className="mz-agenda-lista-textos">
                      {f.conflito ? (
                        <span className="mz-agenda-lista-conflito" id={`${id}-conflito`}>
                          <Icone nome="triangle-exclamation" tamanho={16} />
                          Conflito de horário
                        </span>
                      ) : null}
                      {f.blocos.map((b) => (
                        <AulaNaLista
                          key={b.chave}
                          bloco={b}
                          faixa={f}
                          descricao={f.conflito ? `${id}-hora ${id}-conflito` : `${id}-hora`}
                          aoAbrir={aoAbrirBloco}
                        />
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function AulaNaLista({
  bloco: b,
  faixa,
  descricao,
  aoAbrir,
}: {
  bloco: BlocoAgenda;
  faixa: FaixaAgenda;
  descricao: string;
  aoAbrir?: (b: BlocoAgenda) => void;
}) {
  const proprio = b.inicio !== faixa.inicio || b.fim !== faixa.fim ? `${b.inicio}–${b.fim}` : null;
  const meta = [proprio, b.sala, b.equivale ? `Equivale a ${b.equivale}` : null].filter(Boolean).join(" · ");
  const textos = (
    <>
      <span className="mz-cartao-linha-topo">
        <Marcador cor={b.cor} />
        <span className="mz-codigo">
          {b.codigo}
          {b.turma ? ` · Turma ${b.turma}` : ""}
        </span>
        {b.bloqueada ? <Selo status="bloqueada" /> : null}
      </span>
      <span className="mz-cartao-nome">{b.nome}</span>
      {meta ? (
        <span className="mz-linha-meta">
          <SemQuebra>{meta}</SemQuebra>
        </span>
      ) : null}
    </>
  );
  return aoAbrir ? (
    <button type="button" className="mz-agenda-lista-aula" aria-describedby={descricao} onClick={() => aoAbrir(b)}>
      {textos}
    </button>
  ) : (
    <span className="mz-agenda-lista-aula">{textos}</span>
  );
}

export type DiaOuSemana = Dia | "Semana";

export function SeletorDias({
  ativo,
  aulas,
  conflitos,
  aoEscolher,
  className,
}: {
  ativo: DiaOuSemana;
  aulas: readonly Dia[];
  conflitos: readonly Dia[];
  aoEscolher: (d: DiaOuSemana) => void;
  className?: string;
}) {
  const itens: DiaOuSemana[] = ["Semana", ...DIAS];
  return (
    <div className={cx("mz-dias", className)} role="group" aria-label="Dias">
      {itens.map((d) => {
        const atual = d === ativo;
        const nome = d === "Semana" ? "Semana inteira" : DIAS_LONGOS[d];
        const temConflito = d !== "Semana" && conflitos.includes(d);
        const temAula = d !== "Semana" && aulas.includes(d);
        const rotulo = temConflito ? `${nome}, com conflito` : temAula ? nome : d === "Semana" ? nome : `${nome}, sem aula`;
        return (
          <button
            key={d}
            type="button"
            aria-pressed={atual}
            aria-label={rotulo}
            className={cx("mz-dia", atual && "mz-dia--ativo", d === "Semana" && "mz-dia--semana")}
            onClick={() => aoEscolher(d)}
          >
            <span className="mz-dia-rotulo">{d}</span>
            <span className="mz-dia-marcas" aria-hidden="true">
              {temConflito ? <Icone nome="triangle-exclamation" tamanho={12} /> : temAula ? <span className="mz-dia-ponto" /> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

const NOMES_CONFLITO = { horario: "Conflito de horário", sala: "Conflito de sala", professor: "Conflito de professor" } as const;
const ICONES_CONFLITO = { horario: "clock", sala: "door-open", professor: "circle-user" } as const;

export function ItemConflito({
  tipo = "horario",
  recurso,
  quando,
  ofertas,
  acoes,
  nivel = 3,
}: {
  tipo?: "horario" | "sala" | "professor";
  recurso?: string | null;
  quando: string;
  ofertas: Array<{
    chave: string;
    codigo: string;
    turma?: string | null;
    nome: string;
    detalhe?: ReactNode;
    cor?: CorDs | null;
    acao?: ReactNode;
  }>;
  acoes?: ReactNode;
  nivel?: 2 | 3;
}) {
  const T = nivel === 2 ? "h2" : "h3";
  return (
    <article className="mz-conflito">
      <header className="mz-conflito-cabecalho">
        <span className="mz-tom-perigo">
          <Icone nome="triangle-exclamation" tamanho={20} />
        </span>
        <span className="mz-conflito-titulos">
          <T className="mz-conflito-titulo">{NOMES_CONFLITO[tipo]}</T>
          <span className="mz-conflito-quando">
            {recurso ? (
              <>
                <Icone nome={ICONES_CONFLITO[tipo]} tamanho={14} />
                {recurso}
                {" · "}
              </>
            ) : null}
            <span className="mz-mono">
              <SemQuebra>{quando}</SemQuebra>
            </span>
          </span>
        </span>
      </header>
      <ul className="mz-conflito-ofertas">
        {ofertas.map((o) => {
          const textos = (
            <>
              <span className="mz-cartao-linha-topo">
                <Marcador cor={o.cor} />
                <span className="mz-codigo">
                  {o.codigo}
                  {o.turma ? ` · Turma ${o.turma}` : ""}
                </span>
              </span>
              <span className="mz-cartao-nome">{o.nome}</span>
              {o.detalhe ? <span className="mz-linha-meta">{o.detalhe}</span> : null}
            </>
          );
          return o.acao ? (
            <li key={o.chave} className="mz-conflito-oferta--acao">
              <span className="mz-conflito-oferta-textos">{textos}</span>
              {o.acao}
            </li>
          ) : (
            <li key={o.chave}>{textos}</li>
          );
        })}
      </ul>
      {acoes ? <div className="mz-conflito-acoes">{acoes}</div> : null}
    </article>
  );
}
