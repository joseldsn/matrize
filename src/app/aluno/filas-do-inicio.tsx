"use client";

import { useEffect, useState } from "react";

import { focarTituloDaPagina } from "@/components/ds/camadas-gerenciador";
import { LinkVigiado } from "@/components/ds/link-vigiado";
import { Lista, LinhaLista } from "@/components/ds/listas";
import type { FilaDoInicio } from "@/modules/fila-espera/inicio";

import { BotaoSairDaFila, focarDepoisDaCamada } from "./horarios/fila-turma";

export function FilasDoInicio({
  filas,
  idTitulo,
}: {
  filas: FilaDoInicio[];
  idTitulo: string;
}) {
  const [saiu, setSaiu] = useState<string | null>(null);
  useEffect(() => {
    if (!saiu || filas.some((f) => f.ofertaId === saiu)) return;
    setSaiu(null);
    focarDepoisDaCamada(document.getElementById(idTitulo));
  }, [saiu, filas, idTitulo]);
  useEffect(() => {
    if (!saiu) return;
    return () => {
      if (!document.getElementById(idTitulo)) requestAnimationFrame(focarTituloDaPagina);
    };
  }, [saiu, idTitulo]);

  return (
    <Lista rotulo="Filas de espera">
      {filas.map((f) => (
        <LinhaLista
          key={f.ofertaId}
          codigo={f.codigo}
          titulo={f.disciplina}
          meta={`Turma ${f.turma} · ${f.oferta}`}
          meta2={f.posicao}
        >
          {f.aviso ? <span className="mz-linha-meta">{f.aviso}</span> : null}
          <span className="mz-fila-acoes">
            {f.href ? (
              <LinkVigiado href={f.href} className="mz-link">
                Ver turma
              </LinkVigiado>
            ) : null}
            <BotaoSairDaFila ofertaId={f.ofertaId} codigo={f.codigo} turma={f.turma} aoSair={() => setSaiu(f.ofertaId)} />
          </span>
        </LinhaLista>
      ))}
    </Lista>
  );
}
