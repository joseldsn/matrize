"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { Icone } from "@/components/ds/base";
import { Botao, BotaoLink } from "@/components/ds/botao";
import { IndicadorPassos } from "@/components/ds/passos";
import type { CodigoMensagem } from "@/lib/mensagens";
import { navegacaoDoPasso, passoInicial, type Passo } from "@/modules/primeiros-passos/caminho";

import { EncerrarCaminho } from "./encerrar-caminho";

export function CaminhoEmPassos({
  passos,
  formularios,
  aberto,
  encerrar,
  inicio,
  voltar,
}: {
  passos: Passo[];
  formularios: Partial<Record<string, ReactNode>>;
  aberto: boolean;
  encerrar: () => Promise<CodigoMensagem>;
  inicio: string;
  voltar: boolean;
}) {
  const [indice, setIndice] = useState(() => passoInicial(passos));
  const titulo = useRef<HTMLHeadingElement>(null);
  const trocou = useRef(false);
  useEffect(() => {
    if (trocou.current) titulo.current?.focus();
  }, [indice]);
  const ir = (i: number) => {
    trocou.current = true;
    setIndice(i);
  };

  const p = passos[indice]!;
  const livre = p.estado === "atual" || p.estado === "disponivel";
  const formulario = livre ? formularios[p.chave] : undefined;
  const nav = navegacaoDoPasso(passos, indice, { aberto, comFormulario: Boolean(formulario) });
  const idTitulo = `passo-${p.chave}`;

  return (
    <section className="mz-caminho" aria-labelledby={idTitulo}>
      <IndicadorPassos
        rotulo="Primeiros passos"
        ativo={p.numero}
        passos={passos.map((x) => ({ numero: x.numero, rotulo: x.curto ?? x.titulo, estado: x.estado }))}
      />
      <div className="mz-caminho-painel">
        <div className="mz-caminho-cabeca">
          <h2 className="mz-caminho-titulo" id={idTitulo} ref={titulo} tabIndex={-1}>
            <span className="mz-vh">
              Passo {p.numero} de {passos.length}:{" "}
            </span>
            {p.titulo}
          </h2>
          <p className="mz-texto-secundario">{p.texto}</p>
          {p.estado === "feito" ? (
            <p className="mz-caminho-situacao mz-caminho-situacao--feito">
              <Icone nome="circle-check" tamanho={16} />
              {p.detalhe ?? "Feito."}
            </p>
          ) : null}
          {livre && p.detalhe ? <p className="mz-legenda">{p.detalhe}</p> : null}
          {livre && p.consequencia ? <p className="mz-legenda">{p.consequencia}</p> : null}
          {p.estado === "bloqueado" && p.motivo ? (
            <p className="mz-legenda mz-caminho-situacao">
              <Icone nome="lock" tamanho={14} />
              {p.motivo}
            </p>
          ) : null}
        </div>
        {formulario}
        {livre && p.acoes.length ? (
          <div className="mz-fila mz-fila--folgada">
            {p.acoes.map((a, i) => (
              <BotaoLink key={a.href} href={a.href} tamanho="compacto" variante={i === 0 ? "primario" : "secundario"}>
                {a.rotulo}
              </BotaoLink>
            ))}
          </div>
        ) : null}
        {nav.voltar || nav.seguir ? (
          <div className="mz-caminho-navegacao">
            {nav.voltar ? (
              <Botao variante="terciario" icone="arrow-left" onClick={() => ir(indice - 1)}>
                Voltar
              </Botao>
            ) : null}
            {nav.seguir === "continuar" ? (
              <Botao variante={nav.principal ? "primario" : "secundario"} iconeDireita="arrow-right" onClick={() => ir(indice + 1)}>
                Continuar
              </Botao>
            ) : null}
            {nav.seguir === "concluir" ? (
              <EncerrarCaminho
                fecho="concluir"
                variante={nav.principal ? "primario" : "secundario"}
                encerrar={encerrar}
                inicio={inicio}
                voltar={voltar}
              />
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
