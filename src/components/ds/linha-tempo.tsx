"use client";

import { useId, useState } from "react";

import { Icone } from "./base";
import { LinkVigiado as Link } from "./link-vigiado";

export interface MudancaTempo {
  campo: string;
  antes: string;
  depois: string;
}

export interface ItemLinhaTempo {
  id: string;
  hora: string;
  quem: string;
  frase: string;
  link?: { rotulo: string; href: string };
  mudancas: MudancaTempo[];
}

export interface GrupoLinhaTempo {
  dia: string;
  rotulo: string;
  itens: ItemLinhaTempo[];
}

export function LinhaTempo({
  grupos,
  nivel = 3,
  semAutor = false,
}: {
  grupos: GrupoLinhaTempo[];
  nivel?: 2 | 3 | 4;
  semAutor?: boolean;
}) {
  const T = nivel === 2 ? "h2" : nivel === 4 ? "h4" : "h3";
  return (
    <div className="mz-tempo">
      {grupos.map((g) => (
        <section key={g.dia} className="mz-tempo-grupo" aria-label={g.rotulo}>
          <T className="mz-tempo-dia">{g.rotulo}</T>
          <ol className="mz-tempo-lista">
            {g.itens.map((it) => (
              <Item key={it.id} item={it} semAutor={semAutor} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function Item({ item, semAutor }: { item: ItemLinhaTempo; semAutor: boolean }) {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  const temMudancas = item.mudancas.length > 0;
  return (
    <li className="mz-tempo-item">
      <span className="mz-tempo-ponto" aria-hidden="true" />
      <div className="mz-tempo-corpo">
        <p className="mz-tempo-frase">
          <span className="mz-tempo-hora mz-mono">{item.hora}</span>
          {semAutor ? (
            <span>{item.frase.charAt(0).toLocaleUpperCase("pt-BR") + item.frase.slice(1)}</span>
          ) : (
            <span>
              <strong>{item.quem}</strong> {item.frase}
            </span>
          )}
        </p>
        {item.link || temMudancas ? (
          <div className="mz-tempo-links">
            {item.link ? (
              <Link href={item.link.href} className="mz-link">
                {item.link.rotulo}
              </Link>
            ) : null}
            {temMudancas ? (
              <button
                type="button"
                className="mz-link-botao"
                aria-expanded={aberto}
                aria-controls={id}
                onClick={() => setAberto((a) => !a)}
              >
                O que mudou <Icone nome={aberto ? "chevron-up" : "chevron-down"} tamanho={16} />
              </button>
            ) : null}
          </div>
        ) : null}
        {temMudancas ? (
          <div id={id} hidden={!aberto}>
            <ul className="mz-tempo-mudancas-lista mz-so-celular">
              {item.mudancas.map((m, i) => (
                <li key={i}>
                  <span className="mz-tempo-campo">{m.campo}:</span> <span className="mz-tempo-antes">{m.antes}</span>
                  <Icone nome="arrow-right" tamanho={14} rotulo="passou a" />
                  <span>{m.depois}</span>
                </li>
              ))}
            </ul>
            <table className="mz-tempo-mudancas mz-so-desktop">
              <thead>
                <tr>
                  <th scope="col">Campo</th>
                  <th scope="col">Antes</th>
                  <th scope="col">Depois</th>
                </tr>
              </thead>
              <tbody>
                {item.mudancas.map((m, i) => (
                  <tr key={i}>
                    <td>{m.campo}</td>
                    <td className="mz-tempo-antes">{m.antes}</td>
                    <td>{m.depois}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </li>
  );
}
