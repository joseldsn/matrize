import type { ReactNode } from "react";

import { Icone } from "./base";
import type { NomeIcone } from "./icones";
import { LinkVigiado as Link } from "./link-vigiado";
import { cx, type Tom } from "./util";

const ICONE_AVISO: Record<Tom, NomeIcone> = {
  info: "circle-info",
  sucesso: "circle-check",
  atencao: "triangle-exclamation",
  perigo: "circle-exclamation",
  neutro: "circle-info",
  acento: "circle-info",
};

export function Aviso({
  tom = "info",
  titulo,
  texto,
  acao,
  icone,
  anunciar = true,
  children,
}: {
  tom?: Tom;
  titulo?: ReactNode;
  texto?: ReactNode;
  acao?: ReactNode;
  icone?: NomeIcone;
  anunciar?: boolean;
  children?: ReactNode;
}) {
  const corpo = texto ?? children;
  return (
    <div className={cx("mz-aviso", `mz-fundo-${tom}`)} role={!anunciar ? undefined : tom === "perigo" ? "alert" : "status"}>
      <span className={cx("mz-aviso-icone", `mz-tom-${tom}`)}>
        <Icone nome={icone ?? ICONE_AVISO[tom]} tamanho={20} />
      </span>
      <div className="mz-aviso-textos">
        {titulo ? <p className="mz-aviso-titulo">{titulo}</p> : null}
        {corpo ? <div className="mz-aviso-texto">{corpo}</div> : null}
        {acao ? <div className="mz-aviso-acao">{acao}</div> : null}
      </div>
    </div>
  );
}

export function FaixaEstado({
  tom = "atencao",
  icone,
  acao,
  children,
}: {
  tom?: Tom;
  icone?: NomeIcone;
  acao?: ReactNode;
  children: ReactNode;
}) {
  const ic =
    icone ??
    ({ atencao: "pencil", sucesso: "circle-check", perigo: "circle-exclamation", info: "circle-info", neutro: "box-archive", acento: "circle-info" } as const)[tom];
  return (
    <div className={cx("mz-faixa", `mz-fundo-${tom}`)}>
      <span className={cx("mz-faixa-icone", `mz-tom-${tom}`)}>
        <Icone nome={ic} tamanho={20} />
      </span>
      <p className="mz-faixa-texto">{children}</p>
      {acao}
    </div>
  );
}

export function Vazio({ texto, detalhe, acoes }: { texto: ReactNode; detalhe?: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="mz-vazio">
      <p className="mz-vazio-texto">{texto}</p>
      {detalhe ? <p className="mz-vazio-detalhe">{detalhe}</p> : null}
      {acoes ? <div className="mz-vazio-acoes">{acoes}</div> : null}
    </div>
  );
}

export function ErroCarregamento({
  titulo = "Não foi possível carregar.",
  texto,
  tentarDeNovo,
  voltar = { rotulo: "Voltar ao início", href: "/" },
}: {
  titulo?: ReactNode;
  texto?: ReactNode;
  tentarDeNovo?: ReactNode;
  voltar?: { rotulo: string; href: string } | null;
}) {
  return (
    <div className="mz-erro" role="alert">
      <span className="mz-tom-perigo">
        <Icone nome="circle-exclamation" tamanho={24} />
      </span>
      <p className="mz-erro-titulo">{titulo}</p>
      {texto ? <p className="mz-erro-texto">{texto}</p> : null}
      <div className="mz-vazio-acoes">
        {tentarDeNovo}
        {voltar ? (
          <Link href={voltar.href} className="mz-btn mz-btn--terciario mz-btn--compacto">
            <span>{voltar.rotulo}</span>
          </Link>
        ) : null}
      </div>
    </div>
  );
}

const barra = (largura: number | string, altura: number, chave: string | number) => (
  <span key={chave} className="mz-esq-barra" style={{ width: largura, height: altura }} />
);

export function Esqueleto({ forma = "lista", linhas = 4 }: { forma?: "lista" | "cabecalho" | "quadro" | "agenda"; linhas?: number }) {
  let conteudo: ReactNode;
  if (forma === "cabecalho") {
    conteudo = (
      <div className="mz-esq-cabecalho">
        {barra("55%", 24, 1)}
        {barra("80%", 12, 2)}
        {barra("100%", 12, 3)}
      </div>
    );
  } else if (forma === "quadro") {
    conteudo = (
      <div className="mz-esq-quadro">
        {[0, 1, 2].map((c) => (
          <div key={c} className="mz-esq-coluna">
            {barra("60%", 14, "t")}
            {Array.from({ length: linhas }).map((_, i) => (
              <span key={i} className="mz-esq-cartao" />
            ))}
          </div>
        ))}
      </div>
    );
  } else if (forma === "agenda") {
    conteudo = (
      <div className="mz-esq-agenda">
        {Array.from({ length: linhas }).map((_, i) => (
          <div key={i} className="mz-esq-agenda-linha">
            {barra(40, 12, "h")}
            <span className="mz-esq-bloco" style={{ height: i % 2 ? 44 : 88 }} />
          </div>
        ))}
      </div>
    );
  } else {
    conteudo = (
      <div className="mz-esq-lista">
        {Array.from({ length: linhas }).map((_, i) => (
          <div key={i} className="mz-esq-linha">
            {barra("35%", 12, "a")}
            {barra(i % 2 ? "70%" : "85%", 16, "b")}
          </div>
        ))}
      </div>
    );
  }
  return (
    // Sem o role, o aria-label fica proibido num elemento genérico e o leitor de tela pode ignorá-lo.
    <div className="mz-esqueleto" role="status" aria-busy="true" aria-label="Carregando">
      {conteudo}
    </div>
  );
}

export function FaixaConexao({ texto = "Sem conexão. O que você digitou continua aqui." }: { texto?: string }) {
  return (
    <div className="mz-faixa mz-faixa--conexao" role="status">
      <span className="mz-faixa-icone">
        <Icone nome="plug-circle-xmark" tamanho={20} />
      </span>
      <p className="mz-faixa-texto">{texto}</p>
    </div>
  );
}

export function IndicadorSalvamento({
  estado,
  hora,
  aoTentarDeNovo,
  aoDescartar,
}: {
  estado: "salvando" | "salvo" | "nao-salvo";
  hora?: string;
  aoTentarDeNovo?: () => void;
  aoDescartar?: () => void;
}) {
  if (estado === "nao-salvo") {
    return (
      <span className="mz-salvamento mz-salvamento--erro" role="alert">
        <Icone nome="circle-exclamation" tamanho={16} />
        <span>Não salvo</span>
        {aoTentarDeNovo ? (
          <button type="button" className="mz-link-botao" onClick={aoTentarDeNovo}>
            Tentar de novo
          </button>
        ) : null}
        {aoDescartar ? (
          <button type="button" className="mz-link-botao mz-link-botao--neutro" onClick={aoDescartar}>
            Descartar
          </button>
        ) : null}
      </span>
    );
  }
  return (
    <span className="mz-salvamento" aria-live="polite">
      {estado === "salvando" ? (
        <Icone nome="circle-notch" tamanho={16} className="mz-girando" />
      ) : (
        <Icone nome="check" tamanho={16} />
      )}
      <span>{estado === "salvando" ? "Salvando" : hora ? `Salvo às ${hora}` : "Salvo"}</span>
    </span>
  );
}
