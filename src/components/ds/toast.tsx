"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Icone } from "./base";
import { aoAbrirCamada } from "./camadas-gerenciador";

export interface NovoToast {
  texto: ReactNode;
  /** Mostra o erro numa região assertive, com ícone. Um erro nunca deve aparecer só no toast. */
  erro?: boolean;
  acao?: { rotulo: string; aoClicar: () => void };
}

interface ItemToast extends NovoToast {
  id: number;
}

interface ApiToast {
  mostrar: (t: NovoToast) => void;
}

const ContextoToast = createContext<ApiToast | null>(null);

const MAXIMO = 3;
const DURACAO = 4000;
const DURACAO_COM_ACAO = 5000;

export function useToast(): ApiToast {
  const api = useContext(ContextoToast);
  if (!api) throw new Error("useToast fora do ProvedorToast");
  return api;
}

let sequencia = 0;

export function ProvedorToast({ children }: { children: ReactNode }) {
  const [itens, setItens] = useState<ItemToast[]>([]);

  const fechar = useCallback((id: number) => setItens((lista) => lista.filter((t) => t.id !== id)), []);
  const mostrar = useCallback((t: NovoToast) => {
    sequencia += 1;
    const novo = { ...t, id: sequencia };
    setItens((lista) => [...lista, novo].slice(-MAXIMO));
  }, []);
  const api = useMemo(() => ({ mostrar }), [mostrar]);

  useEffect(() => aoAbrirCamada(() => setItens((lista) => (lista.some((t) => !t.acao) ? lista.filter((t) => t.acao) : lista))), []);

  const educados = itens.filter((t) => !t.erro);
  const urgentes = itens.filter((t) => t.erro);

  return (
    <ContextoToast.Provider value={api}>
      {children}
      <div className="mz-toasts">
        <div className="mz-toasts-regiao" role="status" aria-live="polite" aria-atomic="false">
          {educados.map((t) => (
            <ToastItem key={t.id} item={t} aoFechar={fechar} />
          ))}
        </div>
        <div className="mz-toasts-regiao" role="alert" aria-live="assertive" aria-atomic="false">
          {urgentes.map((t) => (
            <ToastItem key={t.id} item={t} aoFechar={fechar} />
          ))}
        </div>
      </div>
    </ContextoToast.Provider>
  );
}

function ToastItem({ item, aoFechar }: { item: ItemToast; aoFechar: (id: number) => void }) {
  const [pausado, setPausado] = useState(false);
  const restante = useRef(item.acao ? DURACAO_COM_ACAO : DURACAO);

  useEffect(() => {
    if (pausado) return;
    const inicio = Date.now();
    const timer = window.setTimeout(() => aoFechar(item.id), restante.current);
    return () => {
      window.clearTimeout(timer);
      restante.current = Math.max(restante.current - (Date.now() - inicio), 1000);
    };
  }, [pausado, aoFechar, item.id]);

  return (
    <div
      className={item.erro ? "mz-toast mz-toast--erro" : "mz-toast"}
      onMouseMove={(e) => {
        if (e.movementX || e.movementY) setPausado(true);
      }}
      onMouseLeave={() => setPausado(false)}
      onFocus={() => setPausado(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPausado(false);
      }}
      onPointerDown={() => setPausado(true)}
    >
      {item.erro ? (
        <span className="mz-tom-perigo mz-toast-icone">
          <Icone nome="circle-exclamation" tamanho={20} />
        </span>
      ) : null}
      <p className="mz-toast-texto">{item.texto}</p>
      {item.acao ? (
        <button
          type="button"
          className="mz-toast-acao"
          onClick={() => {
            item.acao?.aoClicar();
            aoFechar(item.id);
          }}
        >
          {item.acao.rotulo}
        </button>
      ) : null}
      <button type="button" className="mz-btn-icone mz-btn-icone--pequeno" aria-label="Fechar aviso" title="Fechar aviso" onClick={() => aoFechar(item.id)}>
        <Icone nome="xmark" tamanho={18} />
      </button>
    </div>
  );
}
