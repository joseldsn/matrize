import type { ReactNode } from "react";

import { logoutAction } from "@/app/logout/actions";
import { Botao } from "@/components/ds/botao";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { ListaPassos, Passo } from "@/components/ds/passos";
import type { CodigoMensagem } from "@/lib/mensagens";
import { fechoDoCaminho, textoProgresso, type Passo as DadosPasso } from "@/modules/primeiros-passos/caminho";

import { CaminhoEmPassos } from "./caminho-em-passos";
import { EncerrarCaminho } from "./encerrar-caminho";

export function TelaPrimeirosPassos({
  modo,
  titulo,
  subtitulo,
  apresentacao,
  inicio,
  passos,
  aberto,
  encerrar,
  formularios = {},
  depois,
  emPassos,
  comSair,
}: {
  modo: "inicio" | "rever";
  titulo: string;
  subtitulo: string;
  apresentacao?: string;
  inicio: string;
  passos: DadosPasso[];
  aberto: boolean;
  encerrar: () => Promise<CodigoMensagem>;
  formularios?: Partial<Record<string, ReactNode>>;
  depois?: ReactNode;
  emPassos?: boolean;
  comSair?: boolean;
}) {
  const fecho = fechoDoCaminho(passos);
  const tituloTela = modo === "inicio" ? titulo : "Primeiros passos";
  const sair = comSair ? (
    <form action={logoutAction}>
      <Botao tipo="submit" variante="terciario" tamanho="compacto" icone="arrow-right-from-bracket">
        Sair
      </Botao>
    </form>
  ) : undefined;
  return (
    <>
      {modo === "inicio" ? (
        <BarraSuperior raiz marca titulo={titulo} subtitulo={subtitulo} acoes={sair} />
      ) : (
        <BarraSuperior voltar={inicio} titulo={tituloTela} subtitulo={subtitulo} />
      )}
      <CabecalhoPagina className="mz-so-desktop" titulo={tituloTela} contexto={subtitulo} />
      <div className="mz-conteudo mz-conteudo--estreito">
        {apresentacao ? <p className="mz-texto">{apresentacao}</p> : null}
        {emPassos ? (
          <CaminhoEmPassos
            key={passos.map((p) => p.estado).join()}
            passos={passos}
            formularios={formularios}
            aberto={aberto}
            encerrar={encerrar}
            inicio={inicio}
            voltar={modo === "rever"}
          />
        ) : (
          <>
            <ListaPassos rotulo="Primeiros passos">
              {passos.map((p) => (
                <Passo
                  key={p.chave}
                  numero={p.numero}
                  titulo={p.titulo}
                  texto={p.texto}
                  estado={p.estado}
                  motivo={p.motivo}
                  detalhe={p.detalhe}
                  consequencia={p.consequencia}
                  acoes={p.acoes}
                >
                  {p.estado === "atual" || p.estado === "disponivel" ? formularios[p.chave] : null}
                </Passo>
              ))}
            </ListaPassos>
            <div className="mz-passos-fecho">
              <p className="mz-texto-secundario">{textoProgresso(passos)}</p>
              {depois && fecho === "concluir" ? <div className="mz-pilha mz-pilha--justa">{depois}</div> : null}
              {aberto && fecho !== "obrigatorio" ? (
                <EncerrarCaminho fecho={fecho} encerrar={encerrar} inicio={inicio} voltar={modo === "rever"} />
              ) : null}
              {aberto && fecho === "pular" ? (
                <p className="mz-legenda">Depois, você pode rever estes passos no menu da conta.</p>
              ) : null}
            </div>
          </>
        )}
      </div>
    </>
  );
}
