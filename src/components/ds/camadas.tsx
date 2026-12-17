"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
  type PointerEvent as EventoPonteiro,
} from "react";
import { createPortal } from "react-dom";
import { unstable_rethrow } from "next/navigation";

import { Icone } from "./base";
import { Botao, BotaoIcone, BotaoLink } from "./botao";
import {
  abrirCamada,
  depoisDoHistorico,
  fecharCamada,
  liberarHistorico,
  novoIdCamada,
  reporHistorico,
  type MotivoFechar,
} from "./camadas-gerenciador";
import { CampoTexto } from "./campos";
import { Aviso } from "./retorno";
import { cx } from "./util";

export type { MotivoFechar };
export { depoisDoHistorico } from "./camadas-gerenciador";

export function useDepoisDeFechar(aberta: boolean) {
  const pendente = useRef<(() => void) | null>(null);
  useEffect(() => {
    const acao = pendente.current;
    if (aberta || !acao) return;
    pendente.current = null;
    depoisDoHistorico(acao);
  }, [aberta]);
  return useCallback((acao: () => void) => {
    pendente.current = acao;
  }, []);
}

export type Faixa = "celular" | "tablet" | "desktop" | "largo";

export function useFaixa(): Faixa | null {
  const [faixa, setFaixa] = useState<Faixa | null>(null);
  useEffect(() => {
    const consultas = [
      ["largo", window.matchMedia("(min-width: 1280px)")],
      ["desktop", window.matchMedia("(min-width: 1024px)")],
      ["tablet", window.matchMedia("(min-width: 600px)")],
    ] as const;
    const atualizar = () => setFaixa(consultas.find(([, mq]) => mq.matches)?.[0] ?? "celular");
    atualizar();
    consultas.forEach(([, mq]) => mq.addEventListener("change", atualizar));
    return () => consultas.forEach(([, mq]) => mq.removeEventListener("change", atualizar));
  }, []);
  return faixa;
}

export function useDesktop(): boolean | null {
  const faixa = useFaixa();
  return faixa === null ? null : faixa === "desktop" || faixa === "largo";
}

function useMontado() {
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  return montado;
}

interface CamadaAtual {
  id: string;
  liberarHistorico: () => Promise<void>;
  reporHistorico: () => void;
}

const ContextoCamada = createContext<CamadaAtual | null>(null);

export function useCamadaAtual() {
  return useContext(ContextoCamada);
}

interface OpcoesCamada {
  aberta: boolean;
  aoFechar: (motivo: MotivoFechar) => void;
  sujo?: boolean;
  historico: boolean;
}

function useCamada({ aberta, aoFechar, sujo, historico }: OpcoesCamada) {
  const ref = useRef<HTMLDivElement>(null);
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const [id] = useState(novoIdCamada);
  const [descarte, setDescarte] = useState<MotivoFechar | null>(null);
  const atual = useRef({ aoFechar, sujo });
  atual.current = { aoFechar, sujo };

  const pedirFechar = useCallback((motivo: MotivoFechar) => {
    if (atual.current.sujo) {
      setDescarte(motivo);
      return;
    }
    atual.current.aoFechar(motivo);
  }, []);

  useEffect(() => {
    if (!aberta) return;
    abrirCamada({ id, elemento: () => ref.current, comHistorico: historico, pedirFechar });
    const quadro = requestAnimationFrame(() => tituloRef.current?.focus({ preventScroll: true }));
    return () => {
      cancelAnimationFrame(quadro);
      setDescarte(null);
      fecharCamada(id, true);
    };
  }, [aberta, id, historico, pedirFechar]);

  const contexto: CamadaAtual = {
    id,
    liberarHistorico: () => liberarHistorico(id),
    reporHistorico: () => reporHistorico(id),
  };

  const confirmacaoDescarte = (
    <DialogoDescartar
      aberta={descarte !== null}
      aoContinuar={() => {
        if (descarte === "historico") reporHistorico(id);
        setDescarte(null);
      }}
      aoDescartar={() => {
        const motivo = descarte ?? "botao";
        setDescarte(null);
        atual.current.aoFechar(motivo);
      }}
    />
  );

  return { ref, tituloRef, pedirFechar, contexto, confirmacaoDescarte };
}

export function DialogoDescartar({
  aberta,
  aoContinuar,
  aoDescartar,
}: {
  aberta: boolean;
  aoContinuar: () => void;
  aoDescartar: () => void;
}) {
  return (
    <Dialogo
      aberta={aberta}
      aoFechar={aoContinuar}
      titulo="Descartar alterações?"
      papel="alertdialog"
      acoes={
        <>
          <Botao variante="secundario" onClick={aoContinuar}>
            Continuar editando
          </Botao>
          <Botao variante="perigo" onClick={aoDescartar}>
            Descartar
          </Botao>
        </>
      }
    >
      <p className="mz-paragrafo">O que você mudou ainda não foi salvo.</p>
    </Dialogo>
  );
}

export type AlturaFolha = "meia" | "cheia" | "auto";

export interface FolhaProps {
  aberta: boolean;
  aoFechar: (motivo: MotivoFechar) => void;
  titulo: ReactNode;
  subtitulo?: ReactNode;
  altura?: AlturaFolha;
  aoVoltar?: () => void;
  fechar?: boolean;
  acoes?: ReactNode;
  alca?: boolean;
  rodape?: ReactNode;
  sujo?: boolean;
  historico?: boolean;
  semPreenchimento?: boolean;
  children: ReactNode;
}

export function Folha({
  aberta,
  aoFechar,
  titulo,
  subtitulo,
  altura = "meia",
  aoVoltar,
  fechar = true,
  acoes,
  alca,
  rodape,
  sujo,
  historico = true,
  semPreenchimento,
  children,
}: FolhaProps) {
  const montado = useMontado();
  const tituloId = useId();
  const [alturaAtual, setAlturaAtual] = useState<AlturaFolha>(altura);
  const { ref, tituloRef, pedirFechar, contexto, confirmacaoDescarte } = useCamada({ aberta, aoFechar, sujo, historico });
  const arrasto = useRef<number | null>(null);
  const ignorarClique = useRef(false);

  useEffect(() => {
    if (aberta) setAlturaAtual(altura);
  }, [aberta, altura]);

  if (!montado || !aberta) return null;
  const comAlca = alca ?? altura !== "auto";
  const reduzida: AlturaFolha = altura === "cheia" ? "meia" : altura;
  const alternar = () => setAlturaAtual((a) => (a === "cheia" ? reduzida : "cheia"));

  const aoApertar = (e: EventoPonteiro<HTMLButtonElement>) => {
    arrasto.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const aoSoltar = (e: EventoPonteiro<HTMLButtonElement>) => {
    const inicio = arrasto.current;
    arrasto.current = null;
    if (inicio === null) return;
    const dy = e.clientY - inicio;
    if (Math.abs(dy) < 24) return;
    ignorarClique.current = true;
    if (dy < 0) setAlturaAtual("cheia");
    else if (alturaAtual === "cheia") setAlturaAtual(reduzida);
    else pedirFechar("botao");
  };

  return createPortal(
    <ContextoCamada.Provider value={contexto}>
      <div className="mz-sobreposicao mz-sobreposicao--folha" ref={ref}>
        <div className="mz-veu" aria-hidden="true" onClick={() => pedirFechar("veu")} />
        <section
          className={cx("mz-folha", alturaAtual === "meia" && "mz-folha--meia", alturaAtual === "cheia" && "mz-folha--cheia")}
          role="dialog"
          aria-modal="true"
          aria-labelledby={tituloId}
        >
          {comAlca ? (
            <button
              type="button"
              className="mz-folha-alca"
              aria-label={alturaAtual === "cheia" ? "Reduzir a folha" : "Abrir a folha em tela cheia"}
              onPointerDown={aoApertar}
              onPointerUp={aoSoltar}
              onClick={() => {
                if (ignorarClique.current) {
                  ignorarClique.current = false;
                  return;
                }
                alternar();
              }}
            >
              <span />
            </button>
          ) : null}
          <div className="mz-folha-cabecalho">
            {aoVoltar ? <BotaoIcone icone="arrow-left" rotulo="Voltar" onClick={aoVoltar} /> : null}
            <div className="mz-folha-titulos">
              <h2 className="mz-folha-titulo" id={tituloId} tabIndex={-1} ref={tituloRef}>
                {titulo}
              </h2>
              {subtitulo ? <p className="mz-folha-sub">{subtitulo}</p> : null}
            </div>
            {acoes ? <div className="mz-folha-acoes">{acoes}</div> : null}
            {fechar ? <BotaoIcone icone="xmark" rotulo="Fechar" onClick={() => pedirFechar("botao")} /> : null}
          </div>
          <div className={cx("mz-folha-conteudo", semPreenchimento && "mz-folha-conteudo--plena")}>{children}</div>
          {rodape ? <div className="mz-folha-rodape mz-folha-rodape--barra">{rodape}</div> : null}
        </section>
      </div>
      {confirmacaoDescarte}
    </ContextoCamada.Provider>,
    document.body,
  );
}

export type LarguraDialogo = "confirmacao" | "detalhe" | "formulario";
const LARGURAS: Record<LarguraDialogo, number> = { confirmacao: 480, detalhe: 560, formulario: 720 };

export interface DialogoProps {
  aberta: boolean;
  aoFechar: (motivo: MotivoFechar) => void;
  titulo: ReactNode;
  descricao?: ReactNode;
  largura?: LarguraDialogo;
  acoes?: ReactNode;
  fechar?: boolean;
  sujo?: boolean;
  historico?: boolean;
  papel?: "dialog" | "alertdialog";
  children?: ReactNode;
}

export function Dialogo({
  aberta,
  aoFechar,
  titulo,
  descricao,
  largura = "confirmacao",
  acoes,
  fechar = true,
  sujo,
  historico = false,
  papel = "dialog",
  children,
}: DialogoProps) {
  const montado = useMontado();
  const tituloId = useId();
  const descricaoId = useId();
  const { ref, tituloRef, pedirFechar, contexto, confirmacaoDescarte } = useCamada({ aberta, aoFechar, sujo, historico });
  if (!montado || !aberta) return null;
  return createPortal(
    <ContextoCamada.Provider value={contexto}>
      <div className="mz-sobreposicao mz-sobreposicao--dialogo" ref={ref}>
        <div className="mz-veu" aria-hidden="true" onClick={() => pedirFechar("veu")} />
        <section
          className="mz-dialogo"
          style={{ width: LARGURAS[largura] }}
          role={papel}
          aria-modal="true"
          aria-labelledby={tituloId}
          aria-describedby={descricao ? descricaoId : undefined}
        >
          <div className="mz-dialogo-cabecalho">
            <h2 className="mz-dialogo-titulo" id={tituloId} tabIndex={-1} ref={tituloRef}>
              {titulo}
            </h2>
            {fechar ? <BotaoIcone icone="xmark" rotulo="Fechar" onClick={() => pedirFechar("botao")} /> : null}
          </div>
          {descricao ? (
            <p className="mz-dialogo-descricao" id={descricaoId}>
              {descricao}
            </p>
          ) : null}
          {children ? <div className="mz-dialogo-conteudo">{children}</div> : null}
          {acoes ? <div className="mz-dialogo-acoes">{acoes}</div> : null}
        </section>
      </div>
      {confirmacaoDescarte}
    </ContextoCamada.Provider>,
    document.body,
  );
}

export type ResultadoAcao = { ok?: boolean; erro?: string } | void;

export interface DialogoConsequenciaProps {
  aberta: boolean;
  aoFechar: () => void;
  titulo: string;
  consequencias?: ReactNode[];
  irreversivel?: boolean;
  confirmar: string;
  tom?: "primario" | "perigo";
  digitar?: string;
  recusa?: ReactNode;
  tituloRecusa?: string;
  saida?: { rotulo: string; href?: string; aoClicar?: () => void };
  aoConfirmar: () => Promise<ResultadoAcao> | ResultadoAcao;
  children?: ReactNode;
  confirmarDesabilitado?: boolean;
  validar?: () => boolean;
}

export function DialogoConsequencia({
  aberta,
  aoFechar,
  titulo,
  consequencias,
  irreversivel,
  confirmar,
  tom = "primario",
  digitar,
  recusa,
  tituloRecusa = "Não é possível excluir",
  saida,
  aoConfirmar,
  children,
  confirmarDesabilitado,
  validar,
}: DialogoConsequenciaProps) {
  const faixa = useFaixa();
  const [digitado, setDigitado] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const idCamada = useRef<CamadaAtual | null>(null);

  useEffect(() => {
    if (!aberta) {
      setDigitado("");
      setErro(null);
    }
  }, [aberta]);

  const conferido = !digitar || digitado.trim() === digitar;
  const folha = faixa === "celular";
  const recusada = Boolean(recusa);

  const executar = () => {
    if (validar && !validar()) return;
    iniciar(async () => {
      setErro(null);
      await idCamada.current?.liberarHistorico();
      try {
        const r = await aoConfirmar();
        if (r && r.erro) {
          setErro(r.erro);
          idCamada.current?.reporHistorico();
          return;
        }
        if (r && r.ok) aoFechar();
      } catch (e) {
        unstable_rethrow(e);
        setErro("Não foi possível concluir. Tente de novo.");
        idCamada.current?.reporHistorico();
      }
    });
  };

  const corpo = (
    <>
      <RegistrarCamada destino={idCamada} />
      {recusada ? (
        <Aviso tom="perigo" titulo={tituloRecusa}>
          {recusa}
        </Aviso>
      ) : (
        <>
          {consequencias && consequencias.length ? (
            <>
              <p className="mz-consequencia-rotulo">O que acontece:</p>
              <ul className="mz-consequencia-lista">
                {consequencias.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </>
          ) : null}
          {irreversivel ? (
            <p className="mz-consequencia-irreversivel">
              <Icone nome="triangle-exclamation" tamanho={16} />
              Não dá para desfazer.
            </p>
          ) : null}
          {children}
          {digitar ? (
            <CampoTexto
              rotulo={`Digite ${digitar} para confirmar`}
              valor={digitado}
              aoMudar={setDigitado}
              autoComplete="off"
              spellCheck={false}
            />
          ) : null}
        </>
      )}
      {erro ? <Aviso tom="perigo" titulo={erro} /> : null}
    </>
  );

  const total = folha;
  const botoes = recusada ? (
    <>
      <Botao variante="secundario" larguraTotal={total} onClick={aoFechar}>
        Cancelar
      </Botao>
      {saida ? (
        saida.href ? (
          <BotaoLink href={saida.href} larguraTotal={total}>
            {saida.rotulo}
          </BotaoLink>
        ) : (
          <Botao larguraTotal={total} onClick={saida.aoClicar}>
            {saida.rotulo}
          </Botao>
        )
      ) : null}
    </>
  ) : (
    <>
      <Botao variante="secundario" larguraTotal={total} onClick={aoFechar} desabilitado={pendente}>
        Cancelar
      </Botao>
      <Botao
        variante={tom === "perigo" ? "perigo" : "primario"}
        larguraTotal={total}
        desabilitado={!conferido || confirmarDesabilitado}
        carregando={pendente}
        onClick={executar}
      >
        {confirmar}
      </Botao>
    </>
  );

  if (folha) {
    return (
      <Folha
        aberta={aberta}
        aoFechar={() => !pendente && aoFechar()}
        titulo={titulo}
        altura="auto"
        alca={false}
        sujo={Boolean(digitar) && digitado.length > 0 && !pendente}
        rodape={<div className="mz-folha-botoes-pilha">{botoes}</div>}
      >
        {corpo}
      </Folha>
    );
  }
  return (
    <Dialogo aberta={aberta} aoFechar={() => !pendente && aoFechar()} titulo={titulo} papel="alertdialog" acoes={botoes}>
      {corpo}
    </Dialogo>
  );
}

function RegistrarCamada({ destino }: { destino: { current: CamadaAtual | null } }) {
  const camada = useCamadaAtual();
  destino.current = camada;
  return null;
}

export function CamadaFormulario({
  aberta,
  aoFechar,
  titulo,
  largura,
  sujo,
  botoes,
  children,
}: {
  aberta: boolean;
  aoFechar: () => void;
  titulo: string;
  largura: "confirmacao" | "formulario";
  sujo?: boolean;
  botoes: ReactNode;
  children: ReactNode;
}) {
  const faixa = useFaixa();
  if (faixa === "celular") {
    return (
      <Folha aberta={aberta} aoFechar={aoFechar} titulo={titulo} altura="auto" alca={false} sujo={sujo} rodape={<div className="mz-folha-botoes-pilha">{botoes}</div>}>
        {children}
      </Folha>
    );
  }
  return (
    <Dialogo aberta={aberta} aoFechar={aoFechar} titulo={titulo} largura={largura} sujo={sujo} acoes={botoes}>
      {children}
    </Dialogo>
  );
}

export function PainelLateral({
  titulo,
  sobre,
  aoFechar,
  acoes,
  rodape,
  chave,
  children,
}: {
  titulo: ReactNode;
  sobre?: ReactNode;
  aoFechar?: () => void;
  acoes?: ReactNode;
  rodape?: ReactNode;
  chave?: string;
  children: ReactNode;
}) {
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const tituloId = useId();
  useEffect(() => {
    const ativo = document.activeElement;
    if (!ativo || ativo === document.body) return;
    tituloRef.current?.focus({ preventScroll: true });
  }, [chave]);
  return (
    <aside
      className="mz-painel"
      aria-labelledby={tituloId}
      onKeyDown={(e) => {
        if (e.key === "Escape" && aoFechar && !e.defaultPrevented) {
          e.preventDefault();
          aoFechar();
        }
      }}
    >
      <div className="mz-painel-cabecalho">
        <div className="mz-folha-titulos">
          {sobre ? <p className="mz-painel-sobre">{sobre}</p> : null}
          <h2 className="mz-folha-titulo" id={tituloId} tabIndex={-1} ref={tituloRef}>
            {titulo}
          </h2>
        </div>
        {acoes ? <div className="mz-folha-acoes">{acoes}</div> : null}
        {aoFechar ? <BotaoIcone icone="xmark" rotulo="Fechar painel" onClick={aoFechar} /> : null}
      </div>
      <div className="mz-painel-conteudo">{children}</div>
      {rodape}
    </aside>
  );
}
