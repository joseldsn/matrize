"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";

import { ALTURA_NO, LARGURA_NO, caminhoArredondado, tracarArestas } from "@/lib/grafo-rotas";

import { BotaoIcone } from "./botao";
import { AmostraAresta } from "./cartoes";
import { CartaoNo, classeRealce, type RealceGrafo } from "./curso";
import { cx, type CorDs, type Relacao, type Status } from "./util";

const ESCALA_MIN = 0.4;
const ESCALA_MAX = 1.6;
const PASSO = 0.2;
const PONTAS = [
  ...["obrigatorio", "recomendado", "corequisito"].map((nome) => ({ nome, tamanho: 12 })),
  ...["cadeia", "caminho-1", "caminho-2", "caminho-3"].map((nome) => ({ nome, tamanho: 14 })),
];

export interface NoGrafo {
  id: string;
  codigo: string;
  nome: string;
  cor?: CorDs | null;
  status?: Status;
  x: number;
  y: number;
  foco?: boolean;
  realce?: RealceGrafo;
  fora?: boolean;
}

export interface ArestaGrafo {
  chave: string;
  de: string;
  para: string;
  tipo: Relacao;
  realce?: RealceGrafo;
  fora?: boolean;
}

const limitar = (v: number) => Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, Math.round(v * 100) / 100));

export function GrafoCanvas({
  nos,
  arestas,
  largura,
  altura,
  colunas = [],
  alturaVisivel = 560,
  legenda = true,
  cadeias = 0,
  aoAbrirNo,
  aoAtalho,
  aoLimparFoco,
  rotulo = "Grafo de pré-requisitos",
}: {
  nos: NoGrafo[];
  arestas: ArestaGrafo[];
  largura: number;
  altura: number;
  colunas?: Array<{ rotulo: string; x: number }>;
  alturaVisivel?: number | string;
  legenda?: boolean;
  cadeias?: number;
  aoAbrirNo?: (id: string) => void;
  aoAtalho?: (tecla: "c" | "o") => void;
  aoLimparFoco?: () => void;
  rotulo?: string;
}) {
  const prefixo = useId().replace(/[^a-zA-Z0-9]/g, "");
  const rolagem = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(1);
  const toques = useRef(new Map<number, { x: number; y: number }>());
  const pinca = useRef<{ distancia: number; escala: number } | null>(null);

  const ajustar = useCallback(() => {
    const el = rolagem.current;
    if (!el || !largura || !altura) return;
    setEscala(limitar(Math.min(el.clientWidth / largura, el.clientHeight / altura, 1)));
  }, [largura, altura]);

  useLayoutEffect(() => {
    ajustar();
  }, [ajustar]);

  // Ctrl com a roda do mouse dá zoom, e o ouvinte precisa ser não passivo para impedir a rolagem da página.
  useEffect(() => {
    const el = rolagem.current;
    if (!el) return;
    const aoRodar = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setEscala((s) => limitar(s * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
    };
    el.addEventListener("wheel", aoRodar, { passive: false });
    return () => el.removeEventListener("wheel", aoRodar);
  }, []);

  const distancia = () => {
    const [a, b] = [...toques.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const aoApertar = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "touch") return;
    toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (toques.current.size === 2) pinca.current = { distancia: distancia(), escala };
  };
  const aoMover = (e: PointerEvent<HTMLDivElement>) => {
    if (!toques.current.has(e.pointerId)) return;
    toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = pinca.current;
    if (p && toques.current.size === 2 && p.distancia > 0) setEscala(limitar((p.escala * distancia()) / p.distancia));
  };
  const aoSoltar = (e: PointerEvent<HTMLDivElement>) => {
    toques.current.delete(e.pointerId);
    if (toques.current.size < 2) pinca.current = null;
  };

  const aoTeclar = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "escape" && aoLimparFoco) {
      e.preventDefault();
      aoLimparFoco();
    } else if ((k === "c" || k === "o") && aoAtalho) {
      e.preventDefault();
      aoAtalho(k);
    } else if (k === "+" || k === "=") {
      e.preventDefault();
      setEscala((s) => limitar(s + PASSO));
    } else if (k === "-") {
      e.preventDefault();
      setEscala((s) => limitar(s - PASSO));
    } else if (k === "0") {
      e.preventDefault();
      ajustar();
    }
  };
  const aoClicarFundo = (e: MouseEvent<HTMLDivElement>) => {
    if (aoLimparFoco && !(e.target as HTMLElement).closest(".mz-no")) aoLimparFoco();
  };

  const rotas = tracarArestas(nos, arestas);
  const ordenadas = [...arestas].sort((a, b) => Number(Boolean(a.realce)) - Number(Boolean(b.realce)));

  const estiloJanela: CSSProperties = { height: alturaVisivel };
  return (
    <div className="mz-grafo-moldura">
      <div className="mz-grafo" style={estiloJanela} role="group" aria-label={rotulo} onKeyDown={aoTeclar}>
        <div
          className="mz-grafo-rolagem"
          ref={rolagem}
          tabIndex={0}
          aria-label={`${rotulo}: role para ver o resto do desenho`}
          onPointerDown={aoApertar}
          onPointerMove={aoMover}
          onPointerUp={aoSoltar}
          onPointerCancel={aoSoltar}
          onClick={aoLimparFoco ? aoClicarFundo : undefined}
        >
          <div style={{ width: largura * escala, height: altura * escala }}>
            <div className="mz-grafo-area" style={{ width: largura, height: altura, transform: `scale(${escala})`, transformOrigin: "0 0" }}>
              {colunas.map((c) => (
                <span key={c.rotulo} className="mz-grafo-coluna" style={{ left: c.x, width: LARGURA_NO }}>
                  {c.rotulo}
                </span>
              ))}
              <svg className="mz-grafo-arestas" width={largura} height={altura} viewBox={`0 0 ${largura} ${altura}`} aria-hidden="true">
                <defs>
                  {PONTAS.map((p) => (
                    <marker
                      key={p.nome}
                      id={`${prefixo}-seta-${p.nome}`}
                      viewBox="0 0 10 10"
                      refX="9"
                      refY="5"
                      markerWidth={p.tamanho}
                      markerHeight={p.tamanho}
                      markerUnits="userSpaceOnUse"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 9 5 L 0 9 z" className={`mz-seta-${p.nome}`} />
                    </marker>
                  ))}
                </defs>
                {ordenadas.map((e) => {
                  const pontos = rotas.get(e.chave);
                  if (!pontos) return null;
                  const ponta = e.realce ? classeRealce(e.realce) : e.tipo;
                  return (
                    <path
                      key={e.chave}
                      d={caminhoArredondado(pontos)}
                      fill="none"
                      className={cx(
                        "mz-aresta",
                        `mz-aresta-${e.tipo}`,
                        e.realce && `mz-aresta--${classeRealce(e.realce)}`,
                        e.fora && "mz-aresta--fora",
                      )}
                      strokeDasharray={e.tipo === "recomendado" ? "6 4" : e.tipo === "corequisito" ? "2 4" : undefined}
                      markerEnd={`url(#${prefixo}-seta-${ponta})`}
                    />
                  );
                })}
              </svg>
              {nos.map((n) => (
                <CartaoNo
                  key={n.id}
                  codigo={n.codigo}
                  nome={n.nome}
                  cor={n.cor}
                  status={n.status}
                  foco={n.foco}
                  realce={n.realce}
                  fora={n.fora}
                  x={n.x}
                  y={n.y}
                  largura={LARGURA_NO}
                  altura={ALTURA_NO}
                  aoClicar={aoAbrirNo ? () => aoAbrirNo(n.id) : undefined}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="mz-grafo-zoom" role="group" aria-label="Zoom">
          <BotaoIcone icone="plus" rotulo="Aproximar" onClick={() => setEscala((s) => limitar(s + PASSO))} disabled={escala >= ESCALA_MAX} />
          <BotaoIcone icone="minus" rotulo="Afastar" onClick={() => setEscala((s) => limitar(s - PASSO))} disabled={escala <= ESCALA_MIN} />
          <button type="button" className="mz-grafo-ajustar" onClick={ajustar}>
            Ajustar
          </button>
        </div>
      </div>
      {legenda ? (
        <div className="mz-grafo-legenda mz-grafo-legenda--fora">
          <span className="mz-grafo-legenda-linha" aria-label="Tipos de relação">
            <span>
              <AmostraAresta tipo="obrigatorio" />
              Obrigatório
            </span>
            <span>
              <AmostraAresta tipo="recomendado" />
              Recomendado
            </span>
            <span>
              <AmostraAresta tipo="corequisito" />
              Co-requisito
            </span>
          </span>
          {cadeias > 0 ? (
            <span className="mz-grafo-legenda-linha" aria-label="Cores do caminho crítico">
              Caminho crítico:
              {([1, 2, 3] as const).slice(0, cadeias).map((c) => (
                <span key={c}>
                  <span className={cx("mz-caminho-ponto", `mz-caminho-ponto-${c}`)} aria-hidden="true" />
                  {c}ª cadeia
                </span>
              ))}
            </span>
          ) : null}
          {aoAtalho ? (
            <span className="mz-grafo-legenda-linha mz-grafo-atalhos-texto">
              Com o grafo em foco: <span className="mz-tecla">C</span> caminho crítico <span className="mz-tecla">O</span> só obrigatórias
              {aoLimparFoco ? (
                <>
                  {" "}
                  <span className="mz-tecla">Esc</span> limpa o foco
                </>
              ) : null}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
