"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { Botao } from "@/components/ds/botao";
import { DialogoConsequencia } from "@/components/ds/camadas";
import { useToast } from "@/components/ds/toast";
import { MENSAGENS } from "@/lib/mensagens";
import { useRecarregar } from "@/lib/use-recarregar";
import type { FilaNaTurma } from "@/modules/fila-espera/tela";
import { CONSEQUENCIA_SAIR, posicaoParaOAluno } from "@/modules/fila-espera/visao";

import { entrarNaFilaAction, sairDaFilaAction } from "./actions";

type Filas = Readonly<Record<string, FilaNaTurma>>;

type TurmaDoControle = { ofertaId: string; codigo: string; turma: string };

const ContextoFilas = createContext<Filas>({});

export function FilasProvider({ filas, children }: { filas: Filas; children: ReactNode }) {
  return <ContextoFilas.Provider value={filas}>{children}</ContextoFilas.Provider>;
}

export function useFilaDaTurma(ofertaId: string): FilaNaTurma | undefined {
  return useContext(ContextoFilas)[ofertaId];
}

export function focarDepoisDaCamada(alvo: HTMLElement | null | undefined) {
  if (!alvo) return;
  requestAnimationFrame(() => {
    if (!alvo.isConnected) return;
    if (!alvo.matches("a[href], button, input, select, textarea, [tabindex]")) alvo.tabIndex = -1;
    alvo.focus({ preventScroll: true });
  });
}

/**
 * Quando a ação falha, o motivo fica no diálogo e a tela só recarrega depois que ele fecha. Se
 * recarregasse na hora, a linha sumiria junto com o diálogo antes de o aluno ler o motivo.
 */
function BotaoDaFila({
  rotulo,
  rotuloAcessivel,
  titulo,
  consequencia,
  tom,
  acao,
  aviso,
  aoConcluir,
}: {
  rotulo: string;
  rotuloAcessivel: string;
  titulo: string;
  consequencia: string;
  tom?: "perigo";
  acao: () => Promise<{ ok: true } | { ok: false; erro: string }>;
  aviso: string;
  aoConcluir?: () => void;
}) {
  const toast = useToast();
  const recarregar = useRecarregar();
  const [aberta, setAberta] = useState(false);
  const recarregarAoFechar = useRef(false);
  return (
    <>
      <Botao variante="secundario" tamanho="compacto" aria-label={rotuloAcessivel} onClick={() => setAberta(true)}>
        {rotulo}
      </Botao>
      <DialogoConsequencia
        aberta={aberta}
        aoFechar={() => {
          setAberta(false);
          if (!recarregarAoFechar.current) return;
          recarregarAoFechar.current = false;
          recarregar();
        }}
        titulo={titulo}
        consequencias={[consequencia]}
        confirmar={rotulo}
        tom={tom}
        aoConfirmar={async () => {
          recarregarAoFechar.current = true;
          const r = await acao();
          if (!r.ok) return { ok: false, erro: r.erro };
          recarregarAoFechar.current = false;
          toast.mostrar({ texto: aviso });
          recarregar();
          aoConcluir?.();
          return { ok: true };
        }}
      />
    </>
  );
}

export function BotaoSairDaFila({ ofertaId, codigo, turma, aoSair }: TurmaDoControle & { aoSair?: () => void }) {
  return (
    <BotaoDaFila
      rotulo="Sair da fila"
      rotuloAcessivel={`Sair da fila da ${codigo}, turma ${turma}`}
      titulo={`Sair da fila da ${codigo}, turma ${turma}?`}
      consequencia={CONSEQUENCIA_SAIR}
      tom="perigo"
      acao={() => sairDaFilaAction(ofertaId)}
      aviso={MENSAGENS["fila.saiu"]}
      aoConcluir={aoSair}
    />
  );
}

function tituloDaCamada(el: Element): HTMLElement | null {
  const id = el.closest('[role="dialog"]')?.getAttribute("aria-labelledby");
  return id ? document.getElementById(id) : null;
}

export function ControleFila({ ofertaId, codigo, turma }: TurmaDoControle) {
  const fila = useFilaDaTurma(ofertaId);
  const raiz = useRef<HTMLSpanElement | null>(null);
  const lugar = useRef<HTMLElement | null>(null);
  const guardar = useCallback((el: HTMLSpanElement | null) => {
    raiz.current = el;
    if (el) lugar.current = el.closest("li") ?? tituloDaCamada(el);
  }, []);
  const [esperado, setEsperado] = useState<"na-fila" | "fora" | null>(null);

  useEffect(() => {
    if (!esperado || (fila?.estado === "na-fila") !== (esperado === "na-fila")) return;
    setEsperado(null);
    focarDepoisDaCamada(raiz.current?.querySelector("button") ?? raiz.current ?? lugar.current);
  }, [esperado, fila]);

  if (!fila) return null;
  return (
    <span className="mz-fila-turma" ref={guardar}>
      {fila.estado === "na-fila" ? (
        <>
          <span>{posicaoParaOAluno({ posicao: fila.posicao, total: fila.total })}</span>
          <BotaoSairDaFila ofertaId={ofertaId} codigo={codigo} turma={turma} aoSair={() => setEsperado("fora")} />
        </>
      ) : fila.estado === "pode-entrar" ? (
        <BotaoDaFila
          rotulo="Entrar na fila"
          rotuloAcessivel={`Entrar na fila da ${codigo}, turma ${turma}`}
          titulo={`Entrar na fila da ${codigo}, turma ${turma}?`}
          consequencia={fila.aviso}
          acao={() => entrarNaFilaAction(ofertaId)}
          aviso={MENSAGENS["fila.entrou"]}
          aoConcluir={() => setEsperado("na-fila")}
        />
      ) : (
        <span className="mz-texto-secundario">{fila.motivo}</span>
      )}
    </span>
  );
}
