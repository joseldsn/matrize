"use client";

// A faixa rola com a página. Enquanto ela aparece, a barra lateral e a gaveta, que são fixas e têm a
// altura da tela, descontam a parte visível (--faixa-visivel) para não passar do pé da tela.
import Image from "next/image";
import { useEffect, useRef } from "react";

import { Icone } from "@/components/ds/base";

const UFU = "https://ufu.br";
const FACOM = "https://facom.ufu.br";
const GITHUB = "https://github.com/joseldsn";

export function FaixaInstitucional() {
  const faixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = faixa.current;
    if (!el) return;
    const raiz = document.documentElement;
    let pedido = 0;
    const medir = () => {
      pedido = 0;
      const visivel = Math.max(0, Math.round(el.getBoundingClientRect().bottom));
      raiz.style.setProperty("--faixa-visivel", `${visivel}px`);
    };
    const agendar = () => {
      if (!pedido) pedido = requestAnimationFrame(medir);
    };
    medir();
    window.addEventListener("scroll", agendar, { passive: true });
    window.addEventListener("resize", agendar);
    return () => {
      cancelAnimationFrame(pedido);
      window.removeEventListener("scroll", agendar);
      window.removeEventListener("resize", agendar);
      raiz.style.removeProperty("--faixa-visivel");
    };
  }, []);

  return (
    <div ref={faixa} className="mz-faixa-inst">
      <a
        href={UFU}
        target="_blank"
        rel="noopener noreferrer"
        className="mz-faixa-inst-item"
        aria-label="Universidade Federal de Uberlândia (abre em nova aba)"
      >
        <Image
          src="/logos/ufu-symbol.png"
          alt=""
          width={18}
          height={18}
          className="mz-faixa-inst-ufu"
          // O otimizador de imagens fica desligado porque o sharp não carrega na CPU do servidor de produção.
          unoptimized
        />
        <span className="mz-so-desktop">Universidade Federal de Uberlândia</span>
        <span className="mz-so-celular">UFU</span>
      </a>
      <span className="mz-faixa-inst-fio" aria-hidden="true" />
      <a
        href={FACOM}
        target="_blank"
        rel="noopener noreferrer"
        className="mz-faixa-inst-item"
        aria-label="Faculdade de Computação, FACOM (abre em nova aba)"
      >
        <span className="mz-so-desktop">Faculdade de Computação (FACOM)</span>
        <span className="mz-so-celular">FACOM</span>
      </a>
      <span className="mz-faixa-inst-fio" aria-hidden="true" />
      <span className="mz-faixa-inst-item">
        <span className="mz-so-desktop">Projeto de TCC de joseldsn ·</span>
        <span className="mz-so-celular">TCC de</span>
        <a
          href={GITHUB}
          target="_blank"
          rel="noopener noreferrer"
          className="mz-faixa-inst-github"
          aria-label="joseldsn no GitHub (abre em nova aba)"
        >
          <span className="mz-so-desktop">github.com/joseldsn</span>
          <span className="mz-so-celular">joseldsn</span>
          <Icone nome="arrow-up-right-from-square" tamanho={11} />
        </a>
      </span>
    </div>
  );
}
