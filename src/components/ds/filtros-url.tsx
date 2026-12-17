"use client";

import { useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { useEnderecoDosFiltros, useFiltroUrl, type FiltrosUrl } from "@/lib/use-filtro-url";
import { useNavegar } from "@/lib/use-transicao-vigiada";

import { BarraAcao, Botao, BotaoIcone } from "./botao";
import { depoisDoHistorico, Folha } from "./camadas";
import { Busca, CampoSelecao, CampoTexto, type OpcaoSelecao } from "./campos";
import { BotaoFiltros } from "./listas";

export function BuscaUrl({ rotulo, placeholder, parametro = "q" }: { rotulo: string; placeholder: string; parametro?: string }) {
  const [filtros, setFiltros] = useFiltroUrl<FiltrosUrl>({ [parametro]: "" });
  const naUrl = filtros[parametro] ?? "";
  const [texto, setTexto] = useState(naUrl);
  const enviado = useRef(naUrl);
  const espera = useRef<number | undefined>(undefined);

  // Quando o endereço muda por fora (voltar, "Limpar busca"), o campo acompanha. O que a própria busca
  // enviou não volta para o campo, para não engolir o espaço que a pessoa acabou de digitar.
  useEffect(() => {
    if (naUrl === enviado.current) return;
    enviado.current = naUrl;
    setTexto(naUrl);
  }, [naUrl]);

  useEffect(() => () => window.clearTimeout(espera.current), []);

  return (
    <Busca
      rotulo={rotulo}
      placeholder={placeholder}
      valor={texto}
      aoMudar={(v) => {
        setTexto(v);
        window.clearTimeout(espera.current);
        espera.current = window.setTimeout(() => {
          enviado.current = v.trim();
          setFiltros({ [parametro]: v.trim() || null });
        }, 300);
      }}
    />
  );
}

const ContextoLupa = createContext<{ aberta: boolean; alternar: () => void; pedirFoco: number } | null>(null);

export function ComLupa({ parametro = "q", children }: { parametro?: string; children: ReactNode }) {
  const ativa = Boolean(useSearchParams().get(parametro));
  const [aberta, setAberta] = useState(ativa);
  const [pedirFoco, setPedirFoco] = useState(0);
  const valor = useMemo(
    () => ({
      aberta: aberta || ativa,
      pedirFoco,
      alternar: () => {
        if (aberta && !ativa) {
          setAberta(false);
          return;
        }
        setAberta(true);
        setPedirFoco((n) => n + 1);
      },
    }),
    [aberta, ativa, pedirFoco],
  );
  return <ContextoLupa.Provider value={valor}>{children}</ContextoLupa.Provider>;
}

export function BotaoLupa({ rotulo }: { rotulo: string }) {
  const lupa = useContext(ContextoLupa);
  return <BotaoIcone icone="magnifying-glass" rotulo={rotulo} aria-expanded={lupa?.aberta ?? false} onClick={lupa?.alternar} />;
}

export function CampoLupa({ rotulo, placeholder, parametro = "q" }: { rotulo: string; placeholder: string; parametro?: string }) {
  const lupa = useContext(ContextoLupa);
  const caixa = useRef<HTMLDivElement>(null);
  const pedido = lupa?.pedirFoco ?? 0;
  useEffect(() => {
    if (pedido > 0) caixa.current?.querySelector("input")?.focus();
  }, [pedido]);
  return (
    <div ref={caixa} className={lupa?.aberta ? "mz-lupa-campo" : "mz-lupa-campo mz-lupa-campo--fechada"}>
      <BuscaUrl rotulo={rotulo} placeholder={placeholder} parametro={parametro} />
    </div>
  );
}

export function SelecaoUrl({
  rotulo,
  parametro,
  opcoes,
  grupos,
  placeholder = "Todos",
}: {
  rotulo: string;
  parametro: string;
  opcoes?: OpcaoSelecao[];
  grupos?: Array<{ rotulo: string; opcoes: OpcaoSelecao[] }>;
  placeholder?: string;
}) {
  const [filtros, setFiltros] = useFiltroUrl<FiltrosUrl>({ [parametro]: "" });
  return (
    <CampoSelecao
      rotulo={rotulo}
      opcoes={opcoes}
      grupos={grupos}
      placeholder={placeholder}
      valor={filtros[parametro] ?? ""}
      aoMudar={(v) => setFiltros({ [parametro]: v || null })}
    />
  );
}

export function DataUrl({ rotulo, parametro }: { rotulo: string; parametro: string }) {
  const [filtros, setFiltros] = useFiltroUrl<FiltrosUrl>({ [parametro]: "" });
  return <CampoTexto tipo="data" rotulo={rotulo} valor={filtros[parametro] ?? ""} aoMudar={(v) => setFiltros({ [parametro]: v || null })} />;
}

export function FiltrosEmFolha({
  parametros,
  contagem,
  children,
}: {
  parametros: string[];
  contagem?: number;
  children: ReactNode;
}) {
  const { replace, pendente } = useNavegar();
  const enderecoCom = useEnderecoDosFiltros(pendente);
  const busca = useSearchParams();
  const [aberta, setAberta] = useState(false);
  const destino = useRef<string | null>(null);
  const ativos = contagem ?? parametros.filter((p) => busca.get(p)).length;

  useEffect(() => {
    const url = destino.current;
    if (aberta || !url) return;
    destino.current = null;
    depoisDoHistorico(() => replace(url, { scroll: false }));
  }, [aberta, replace]);

  const aplicar = (valores: Record<string, string | null>) => {
    destino.current = enderecoCom(Object.fromEntries(parametros.map((p) => [p, valores[p] || null])));
    setAberta(false);
  };

  return (
    <>
      <BotaoFiltros contagem={ativos} aoClicar={() => setAberta(true)} />
      <Folha
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        titulo="Filtros"
        altura="auto"
        rodape={
          <BarraAcao>
            <Botao variante="secundario" onClick={() => aplicar({})}>
              Limpar
            </Botao>
            <Botao tipo="submit" form="mz-filtros-folha">
              Aplicar
            </Botao>
          </BarraAcao>
        }
      >
        <form
          id="mz-filtros-folha"
          className="mz-formulario"
          onSubmit={(e) => {
            e.preventDefault();
            const dados = new FormData(e.currentTarget);
            aplicar(Object.fromEntries(parametros.map((p) => [p, String(dados.get(p) ?? "").trim() || null])));
          }}
        >
          {children}
        </form>
      </Folha>
    </>
  );
}
