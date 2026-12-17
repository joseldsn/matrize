"use client";

// O título e o formato vêm do endereço porque o loading.tsx de uma área também cobre as subrotas.
// Cada seção com subrotas tem o próprio loading.tsx. Sem ele, ir do formulário para a lista
// reaproveita uma fronteira de Suspense já visível, e o React canary pode deixar a navegação parada.
import { usePathname } from "next/navigation";
import type { CSSProperties } from "react";

import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Esqueleto } from "@/components/ds/retorno";

import { destinoDoEndereco, localizar, NAVEGACAO, perfilDoEndereco } from "./destinos";
import { formaDoEndereco, type FormaTela } from "./formas-esqueleto";

export function EsqueletoTela({ forma }: { forma?: FormaTela }) {
  const caminho = usePathname();
  const titulo = destinoDoEndereco(caminho) ?? "Carregando";
  // No celular, as telas da folha "Mais" têm a barra interna com voltar para o início do perfil.
  const papel = perfilDoEndereco(caminho);
  const voltar = papel && localizar(NAVEGACAO[papel], caminho).ativoBarra === "mais" ? NAVEGACAO[papel].inicio : undefined;
  switch (forma ?? formaDoEndereco(caminho)) {
    case "quadro":
      // A matriz do aluno é tela-raiz; a matriz aberta de uma lista volta para a lista no celular.
      return <Quadro titulo={titulo} voltar={caminho === "/aluno/matriz" ? undefined : caminho.replace(/\/[^/]+\/?$/, "")} />;
    case "tabela":
      return <Tabela titulo={titulo} voltar={voltar} />;
    case "inicio":
      return <Inicio titulo={titulo} />;
    case "formulario":
      return <Formulario titulo={titulo} />;
    case "tarefa":
      return <Tarefa titulo={titulo} />;
    case "agenda":
      return <Generico titulo={titulo} forma="agenda" />;
    default:
      return <Generico titulo={titulo} forma="lista" voltar={voltar} />;
  }
}

const repetir = (n: number) => Array.from({ length: n }, (_, i) => i);

function Carregando() {
  return (
    <p className="mz-vh" role="status">
      Carregando
    </p>
  );
}

function Texto({ largura, altura }: { largura: number | string; altura?: number }) {
  return (
    <span className="mz-esq-texto" style={altura ? { height: altura } : undefined}>
      <span className="mz-esq-barra" style={{ width: largura }} />
    </span>
  );
}

function Chips({ larguras }: { larguras: number[] }) {
  return (
    <div className="mz-linha-chips mz-linha-chips--rolagem">
      {larguras.map((l, i) => (
        <span key={i} className="mz-esq-chip" style={{ width: l }} />
      ))}
    </div>
  );
}

/** Com `curto`, a caixa para em 480 px, como a escolha de universidade. */
function Campo({ rotulo = 96, curto }: { rotulo?: number; curto?: boolean }) {
  return (
    <div className="mz-campo">
      <Texto largura={rotulo} />
      <span className={curto ? "mz-campo-caixa mz-esq-caixa-curta" : "mz-campo-caixa"} />
    </div>
  );
}

function Secao({ forma }: { forma: "lista" | "agenda" }) {
  return (
    <div className="mz-secao mz-pilha--justa">
      <span className="mz-esq-barra mz-esq-titulo-secao" />
      <Esqueleto forma={forma} linhas={3} />
    </div>
  );
}

function Generico({ titulo, forma, voltar }: { titulo: string; forma: "lista" | "agenda"; voltar?: string }) {
  return (
    <>
      {voltar ? (
        <BarraSuperior voltar={voltar} titulo={titulo} />
      ) : (
        <BarraSuperior raiz titulo={titulo}>
          <span className="mz-esq-barra mz-esq-contexto" />
        </BarraSuperior>
      )}
      <CabecalhoPagina titulo={titulo} className="mz-so-desktop" />
      <div className="mz-conteudo">
        <Carregando />
        <Esqueleto forma="cabecalho" />
        <Secao forma={forma} />
        <Secao forma="lista" />
      </div>
    </>
  );
}

function Quadro({ titulo, voltar }: { titulo: string; voltar?: string }) {
  return (
    <>
      {voltar ? (
        <BarraSuperior voltar={voltar} titulo={titulo}>
          <span className="mz-esq-barra mz-esq-contexto" />
          <span className="mz-esq-barra mz-esq-contexto mz-esq-contexto--curto" />
        </BarraSuperior>
      ) : (
        <BarraSuperior raiz titulo={titulo}>
          <span className="mz-esq-barra mz-esq-contexto" />
        </BarraSuperior>
      )}
      <div className="mz-com-painel">
        <div className="mz-com-painel-principal">
          <CabecalhoPagina
            className="mz-so-desktop"
            trilha={[{ rotulo: titulo }]}
            titulo={titulo}
            contexto={<span className="mz-esq-barra mz-esq-contexto-desktop" />}
            acoes={<span className="mz-esq-botao" style={{ width: 184 }} />}
          />
          <div className="mz-conteudo mz-matriz-topo">
            <Carregando />
            <div className="mz-progresso">
              <span className="mz-esq-barra" style={{ height: 12 }} />
              <Texto largura="42%" />
            </div>
            <div className="mz-matriz-controles">
              <span className="mz-esq-caixa mz-esq-seg" />
              <Chips larguras={[92, 116, 96, 112, 120]} />
              <Texto largura={150} altura={24} />
            </div>
            <div className="mz-so-desktop mz-esq-recorte">
              <div className="mz-quadro-colunas">
                {repetir(6).map((c) => (
                  <div key={c} className="mz-quadro-coluna">
                    <Texto largura="62%" altura={45} />
                    {repetir(4).map((i) => (
                      <span key={i} className="mz-esq-cartao mz-esq-cartao--quadro" />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="mz-so-celular">
            <div className="mz-nav-periodos">
              {repetir(8).map((i) => (
                <span key={i} className="mz-esq-chip" style={{ width: 40 }} />
              ))}
            </div>
            <div className="mz-conteudo">
              <Secao forma="lista" />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function Tabela({ titulo, voltar }: { titulo: string; voltar?: string }) {
  return (
    <>
      {voltar ? <BarraSuperior voltar={voltar} titulo={titulo} /> : <BarraSuperior raiz titulo={titulo} />}
      <CabecalhoPagina className="mz-so-desktop" titulo={titulo} acoes={<span className="mz-esq-botao" style={{ width: 152 }} />} />
      <div className="mz-conteudo mz-conteudo--filtros">
        <div className="mz-filtros">
          <span className={voltar ? "mz-esq-caixa mz-esq-busca" : "mz-esq-caixa mz-esq-busca mz-so-desktop"} />
          <Chips larguras={[96, 104, 104, 108]} />
          <span className="mz-esq-chip mz-so-celular" style={{ width: 88 }} />
          <div className="mz-filtros-campo mz-so-desktop">
            <Campo rotulo={44} />
          </div>
        </div>
      </div>
      <div className="mz-conteudo">
        <Carregando />
        <div className="mz-so-desktop">
          <div className="mz-tabela-caixa">
            <div className="mz-esq-tabela-cab">
              {["40%", "55%", "35%", "45%", "50%"].map((l, i) => (
                <Texto key={i} largura={l} />
              ))}
            </div>
            {repetir(4).map((i) => (
              <div key={i} className="mz-esq-tabela-linha">
                {[i % 2 ? "45%" : "35%", "70%", "25%", "40%", "55%"].map((l, j) => (
                  <Texto key={j} largura={l} />
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="mz-so-celular">
          <Esqueleto forma="lista" linhas={4} />
        </div>
      </div>
    </>
  );
}

function Inicio({ titulo }: { titulo: string }) {
  return (
    <>
      <BarraSuperior raiz marca titulo={titulo}>
        <span className="mz-esq-barra mz-esq-contexto" />
        <span className="mz-esq-barra mz-esq-contexto mz-esq-contexto--curto" />
      </BarraSuperior>
      <CabecalhoPagina className="mz-so-desktop" titulo={titulo} contexto={<span className="mz-esq-barra mz-esq-contexto-desktop" />} />
      <div className="mz-conteudo">
        <Carregando />
        <div className="mz-al1">
          <div className="mz-al1-esquerda">
            <div className="mz-al1-acesso">
              <div className="mz-acesso" style={{ "--mz-acesso-colunas": "4" } as CSSProperties}>
                {repetir(4).map((i) => (
                  <span key={i} className="mz-esq-acesso" />
                ))}
              </div>
            </div>
            <div className="mz-secao mz-al1-progresso">
              <Texto largura={140} altura={28} />
              <Texto largura={130} altura={32} />
              <span className="mz-esq-barra" style={{ height: 12 }} />
              <Texto largura="70%" />
              <Texto largura="50%" />
            </div>
          </div>
          <div className="mz-al1-direita">
            <div className="mz-secao mz-al1-passos">
              <Texto largura={150} altura={28} />
              <div className="mz-esq-paragrafo">
                <Texto largura="92%" />
                <Texto largura="60%" />
              </div>
              <Esqueleto forma="lista" linhas={3} />
            </div>
            <div className="mz-secao mz-al1-hoje">
              <Texto largura={120} altura={28} />
              <Esqueleto forma="lista" linhas={2} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function Formulario({ titulo }: { titulo: string }) {
  return (
    <>
      <BarraSuperior titulo={titulo} />
      <CabecalhoPagina className="mz-so-desktop" trilha={[{ rotulo: titulo }]} titulo={titulo} />
      <div className="mz-pagina-formulario">
        <div className="mz-conteudo">
          <Carregando />
          <div className="mz-formulario">
            <Campo />
            <Campo rotulo={64} />
            <div className="mz-campos-par">
              <Campo rotulo={104} />
              <Campo rotulo={88} />
            </div>
            <div className="mz-campos-par">
              <Campo rotulo={96} />
              <Campo rotulo={112} />
            </div>
          </div>
        </div>
        <div className="mz-barra-acao mz-barra-acao--fixa">
          <div className="mz-barra-acao-botoes">
            <span className="mz-esq-botao" style={{ width: 104 }} />
            <span className="mz-esq-botao" style={{ width: 86 }} />
          </div>
        </div>
      </div>
    </>
  );
}

function Tarefa({ titulo }: { titulo: string }) {
  const passos = (
    <div className="mz-passos">
      <Texto largura={150} />
      <div className="mz-passos-lista">
        {repetir(3).map((i) => (
          <span key={i} className="mz-esq-passo" />
        ))}
      </div>
    </div>
  );
  return (
    <>
      <BarraSuperior titulo={titulo}>{passos}</BarraSuperior>
      <div className="mz-tarefa">
        <header className="mz-tarefa-cabecalho mz-so-desktop">
          <h1 className="mz-titulo-pagina">{titulo}</h1>
          <div className="mz-tarefa-passos">{passos}</div>
          <div className="mz-tarefa-acoes">
            <span className="mz-esq-botao" style={{ width: 104 }} />
          </div>
        </header>
        <div className="mz-conteudo">
          <Carregando />
          <div className="mz-esq-paragrafo">
            <Texto largura="96%" altura={22} />
            <Texto largura="90%" altura={22} />
            <Texto largura="60%" altura={22} />
          </div>
          <Campo rotulo={80} curto />
          <span className="mz-esq-area" />
        </div>
        <div className="mz-barra-acao mz-barra-acao--fixa">
          <span className="mz-barra-acao-resumo">
            <Texto largura="40%" />
          </span>
          <div className="mz-barra-acao-botoes">
            <span className="mz-esq-botao" style={{ width: 114 }} />
          </div>
        </div>
      </div>
    </>
  );
}
