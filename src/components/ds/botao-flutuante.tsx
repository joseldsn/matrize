"use client";

import { useEffect, useState } from "react";

import { Icone } from "./base";
import type { NomeIcone } from "./icones";
import { LinkVigiado as Link } from "./link-vigiado";
import { cx } from "./util";

export function BotaoFlutuante({
  rotulo,
  icone = "plus",
  href,
  onClick,
  interna,
}: {
  rotulo: string;
  icone?: NomeIcone;
  href?: string;
  onClick?: () => void;
  interna?: boolean;
}) {
  const [recolhido, setRecolhido] = useState(false);

  useEffect(() => {
    let ultimo = window.scrollY;
    const aoRolar = () => {
      const y = window.scrollY;
      if (Math.abs(y - ultimo) < 8) return;
      setRecolhido(y > ultimo && y > 48);
      ultimo = y;
    };
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => window.removeEventListener("scroll", aoRolar);
  }, []);

  const classe = cx("mz-fab", recolhido && "mz-fab--recolhido", interna && "mz-fab--interna");
  const conteudo = (
    <>
      <Icone nome={icone} tamanho={24} />
      <span className={recolhido ? "mz-vh" : undefined}>{rotulo}</span>
    </>
  );
  if (href) {
    return (
      <Link href={href} className={classe}>
        {conteudo}
      </Link>
    );
  }
  return (
    <button type="button" className={classe} onClick={onClick}>
      {conteudo}
    </button>
  );
}
