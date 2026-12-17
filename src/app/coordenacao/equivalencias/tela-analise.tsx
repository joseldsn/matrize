"use client";

import type { EscopoEquivalencia } from "@prisma/client";
import { useEffect, useState } from "react";

import { EtiquetaCodigo, Icone, Selo } from "@/components/ds/base";
import { BarraAcao, Botao } from "@/components/ds/botao";
import { CampoArea } from "@/components/ds/campos";
import { Dialogo, DialogoConsequencia, Folha, useDesktop } from "@/components/ds/camadas";
import { ComparacaoEquivalencia, type LadoEquivalencia } from "@/components/ds/equivalencia";
import { LinhaTempo } from "@/components/ds/linha-tempo";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { LinhaLista, Lista } from "@/components/ds/listas";
import { MenuAcoes } from "@/components/ds/menu";
import { CabecalhoPagina, TituloSecao } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Aviso } from "@/components/ds/retorno";
import { cx, horas } from "@/components/ds/util";
import { comPontos } from "@/lib/contagem";
import type { CodigoMensagem } from "@/lib/mensagens";
import { trocarParametros } from "@/lib/parametros-url";
import { useAcaoComToast } from "@/lib/use-acao-com-toast";
import { codigoDaExterna, codigosDoLadoExterno } from "@/modules/catalogo-externo/codigo-externa";
import type { AnaliseDaCoordenacao, LadoDaAnalise } from "@/modules/equivalencias/consultas";
import {
  avisoDeEmenta,
  coberturaDeCarga,
  codigosDoLado,
  consequenciasDaAcao,
  contextoDaAnalise,
  estadoDaDecisao,
  rotuloDaAcao,
  rotuloDaTrilha,
  rotuloDoParecer,
  rotulosDaComparacao,
  somaDaOrigem,
  tituloDaAcao,
  tituloDasObservacoes,
} from "@/modules/equivalencias/visao";

import { decidirAnaliseAction, reabrirAnaliseAction } from "./actions";
import { DialogosDaAnalise, itensDaAnalise, lerAcaoDoMenu, type AcaoDoMenu } from "./acoes-analise";
import { formaDoSelo, SELO_DA_ANALISE } from "./selo";

type Decisao = "aprovar" | "rejeitar" | "reabrir";

const AJUDA_PARECER = "Obrigatório para rejeitar.";
const ERRO_PARECER = "Obrigatório para rejeitar. Escreva o parecer.";
const ATO_FORMAL =
  "O registro aqui é o apoio técnico e o precedente da coordenação; o ato formal de aproveitamento segue no processo administrativo da universidade.";
const ID_PARECER_COLUNA = "parecer-da-coluna";
const ID_PARECER_FOLHA = "parecer-da-folha";

const MENSAGEM: Record<Decisao, Record<EscopoEquivalencia, CodigoMensagem>> = {
  aprovar: { INTERNA: "equivalencia.aprovada", EXTERNA: "externa.aprovada" },
  rejeitar: { INTERNA: "equivalencia.rejeitada", EXTERNA: "externa.rejeitada" },
  reabrir: { INTERNA: "equivalencia.reaberta", EXTERNA: "externa.reaberta" },
};

const comColuna = () => window.matchMedia("(min-width: 1024px)").matches;

const ladoComparado = (l: LadoDaAnalise): LadoEquivalencia => ({
  contexto: l.contexto,
  disciplinas: l.disciplinas.map((d) => ({
    chave: d.id,
    codigo: codigoDaExterna(d.codigo),
    nome: d.nome,
    horas: d.horas,
    cor: d.cor,
    carater: d.carater,
    periodo: d.periodo,
    inativa: d.inativa,
    ementa: d.ementa,
  })),
});

export function TelaAnalise({ analise }: { analise: AnaliseDaCoordenacao }) {
  const externa = analise.escopo === "EXTERNA";
  const lista = externa ? "/coordenacao/equivalencias/externas" : "/coordenacao/equivalencias";
  const precisa = analise.precisa.disciplinas;
  const aproveitado = analise.aproveitado.disciplinas;
  const desktop = useDesktop();
  const comToast = useAcaoComToast();

  const [acaoMenu, setAcaoMenu] = useState<AcaoDoMenu | null>(null);
  const [decisao, setDecisao] = useState<Decisao | null>(null);
  const [parecer, setParecer] = useState(analise.parecer ?? "");
  const [erroParecer, setErroParecer] = useState<string | null>(null);
  const [historicoAberto, setHistoricoAberto] = useState(false);

  const mudarParecer = (v: string) => {
    setParecer(v);
    if (erroParecer && v.trim()) setErroParecer(null);
  };

  const pedir = (intencao: "aprovar" | "rejeitar") => {
    if (intencao === "rejeitar" && comColuna() && !parecer.trim()) {
      setErroParecer(ERRO_PARECER);
      document.getElementById(ID_PARECER_COLUNA)?.focus();
      return;
    }
    setErroParecer(null);
    setDecisao(intencao);
  };

  const validarParecer = () => {
    if (parecer.trim()) return true;
    setErroParecer(ERRO_PARECER);
    document.getElementById(comColuna() ? ID_PARECER_COLUNA : ID_PARECER_FOLHA)?.focus();
    return false;
  };

  useEffect(() => {
    const busca = new URLSearchParams(window.location.search);
    if (!busca.has("acao")) return;
    const pedida = busca.get("acao");
    trocarParametros({ acao: null });
    const doMenu = lerAcaoDoMenu(pedida);
    if (doMenu) {
      const pode = doMenu === "excluir" ? !analise.importada : doMenu === "inativar" ? analise.ativa : !analise.ativa;
      if (pode) setAcaoMenu(doMenu);
      return;
    }
    if (!analise.ativa) return;
    if ((pedida === "aprovar" || pedida === "rejeitar") && analise.status === "EM_ANALISE") pedir(pedida);
    else if (pedida === "reabrir" && analise.status !== "EM_ANALISE") setDecisao("reabrir");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const menuDados = {
    id: analise.id,
    escopo: analise.escopo,
    status: analise.status,
    ativa: analise.ativa,
    importada: analise.importada,
    precisa,
    aproveitado,
  };
  const menu = (
    <MenuAcoes
      titulo={rotuloDaTrilha(analise.escopo, precisa, aproveitado)}
      rotulo="Mais ações"
      itens={itensDaAnalise(menuDados, setAcaoMenu)}
    />
  );

  const estado = estadoDaDecisao(analise, analise.decididaPor);
  const emAnalise = estado.tipo === "em-analise";
  const selo = SELO_DA_ANALISE[analise.status];
  const carga = horas(analise.cargaHoraria ?? somaDaOrigem(precisa));
  const contexto = contextoDaAnalise(analise, analise.curso);
  const rotulos = rotulosDaComparacao(analise.escopo);
  const [primeiro, segundo] = externa ? [analise.aproveitado, analise.precisa] : [analise.precisa, analise.aproveitado];
  const ementa = externa ? avisoDeEmenta(aproveitado) : null;
  const previa = analise.historico[0] ? [{ ...analise.historico[0], itens: analise.historico[0].itens.slice(0, 3) }] : [];

  const campoParecer = (id: string, rejeitar: boolean) => (
    <CampoArea
      id={id}
      rotulo="Parecer"
      opcional={!rejeitar}
      valor={parecer}
      aoMudar={mudarParecer}
      ajuda={rejeitar && !erroParecer ? AJUDA_PARECER : undefined}
      erro={rejeitar ? erroParecer ?? undefined : undefined}
      linhas={4}
      maxLength={4000}
    />
  );

  const dialogoDecisao = (intencao: "aprovar" | "rejeitar") => (
    <DialogoConsequencia
      aberta={decisao === intencao}
      aoFechar={() => setDecisao(null)}
      titulo={tituloDaAcao(intencao, analise.escopo, precisa, aproveitado)}
      consequencias={consequenciasDaAcao(intencao, analise)}
      confirmar={rotuloDaAcao(intencao, analise.escopo)}
      tom={intencao === "rejeitar" ? "perigo" : "primario"}
      validar={intencao === "rejeitar" ? validarParecer : undefined}
      aoConfirmar={() => comToast(() => decidirAnaliseAction(analise.id, intencao, parecer), MENSAGEM[intencao][analise.escopo])}
    >
      {desktop ? null : campoParecer(ID_PARECER_FOLHA, intencao === "rejeitar")}
      {externa ? <p className="mz-texto-secundario">{ATO_FORMAL}</p> : null}
    </DialogoConsequencia>
  );

  const historicoCompleto = <LinhaTempo grupos={analise.historico} nivel={3} semAutor />;

  return (
    <>
      <BarraSuperior voltar={lista} titulo={externa ? "Análise externa" : "Equivalência"} acoes={menu}>
        <div className="mz-fila">
          <Selo status={selo} forma={formaDoSelo(analise.status)} />
          {analise.ativa ? null : <Selo status="inativa" />}
          <span className="mz-texto-secundario">{carga}</span>
        </div>
        {externa ? (
          <p className="mz-equiv-codigos">
            <EtiquetaCodigo>{codigosDoLadoExterno(aproveitado)}</EtiquetaCodigo>
            <Icone nome="arrow-right-arrow-left" tamanho={16} rotulo={rotulos.seta} />
            <EtiquetaCodigo>{codigosDoLado(precisa)}</EtiquetaCodigo>
          </p>
        ) : null}
        <p className="mz-texto-secundario">{contexto}</p>
      </BarraSuperior>
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[
          { rotulo: "Equivalências", href: "/coordenacao/equivalencias" },
          { rotulo: externa ? "Externas" : "Internas", href: lista },
          { rotulo: rotuloDaTrilha(analise.escopo, precisa, aproveitado) },
        ]}
        titulo={externa ? "Análise externa" : "Equivalência interna"}
        selo={selo}
        formaSelo={formaDoSelo(analise.status)}
        contexto={comPontos([carga, contexto, analise.ativa ? null : "inativa"])}
        acoes={menu}
      />
      <div className="mz-conteudo">
        <div className="mz-analise-grade">
          <div className="mz-analise-principal">
            <ComparacaoEquivalencia
              origem={ladoComparado(primeiro)}
              equivalente={ladoComparado(segundo)}
              rotuloOrigem={rotulos.primeiro}
              rotuloEquivalente={rotulos.segundo}
              rotuloSeta={rotulos.seta}
              orientacao="adaptavel"
              cobertura={coberturaDeCarga(precisa, aproveitado)}
            />
            {ementa ? (
              <Aviso
                tom="atencao"
                texto={ementa}
                acao={
                  analise.semEmenta ? (
                    <Link
                      className="mz-link"
                      href={`/coordenacao/equivalencias/instituicoes/${analise.semEmenta.instituicaoId}/disciplinas/${analise.semEmenta.disciplinaId}/editar`}
                    >
                      Cadastrar na instituição
                    </Link>
                  ) : undefined
                }
              />
            ) : null}
            {externa ? <p className="mz-texto-secundario mz-so-celular">A decisão é da coordenação.</p> : null}
            <section className="mz-analise-secao" aria-labelledby="observacoes">
              <TituloSecao id="observacoes" titulo={tituloDasObservacoes(analise.escopo)} />
              <p className={cx("mz-analise-texto", !analise.observacoes && "mz-analise-texto--vazio")}>
                {analise.observacoes ?? "Sem observações."}
              </p>
            </section>
            {analise.parecer || analise.status !== "EM_ANALISE" ? (
              <section className="mz-analise-secao" aria-labelledby="parecer-guardado">
                <TituloSecao id="parecer-guardado" titulo={rotuloDoParecer(analise.status)} />
                <p className={cx("mz-analise-texto", !analise.parecer && "mz-analise-texto--vazio")}>{analise.parecer ?? "Sem parecer."}</p>
              </section>
            ) : null}
            {analise.historico.length ? (
              <div className="mz-so-celular">
                <Lista rotulo="Histórico">
                  <LinhaLista titulo="Histórico de alterações" aoClicar={() => setHistoricoAberto(true)} chevron />
                </Lista>
              </div>
            ) : null}
          </div>
          <aside className="mz-decisao mz-so-desktop" aria-labelledby="decisao">
            <div className="mz-decisao-cabeca">
              <h2 className="mz-decisao-titulo" id="decisao">
                Decisão
              </h2>
              {externa && estado.tipo === "em-analise" ? <p className="mz-texto-secundario">A decisão é da coordenação.</p> : null}
            </div>
            {estado.tipo === "em-analise" ? (
              <>
                {campoParecer(ID_PARECER_COLUNA, true)}
                <div className="mz-decisao-botoes">
                  <Botao variante="secundario" larguraTotal onClick={() => pedir("rejeitar")}>
                    {rotuloDaAcao("rejeitar", analise.escopo)}
                  </Botao>
                  <Botao larguraTotal onClick={() => pedir("aprovar")}>
                    {rotuloDaAcao("aprovar", analise.escopo)}
                  </Botao>
                </div>
              </>
            ) : (
              <>
                <p className="mz-decisao-estado">{estado.texto}</p>
                {estado.tipo === "decidida" ? (
                  <Botao variante="secundario" larguraTotal onClick={() => setDecisao("reabrir")}>
                    {rotuloDaAcao("reabrir", analise.escopo)}
                  </Botao>
                ) : null}
              </>
            )}
            <div className="mz-decisao-historico">
              <h3 className="mz-decisao-subtitulo">Histórico</h3>
              {previa.length ? (
                <>
                  <LinhaTempo grupos={previa} nivel={4} semAutor />
                  <button type="button" className="mz-link-botao" onClick={() => setHistoricoAberto(true)}>
                    Histórico de alterações
                  </button>
                </>
              ) : (
                <p className="mz-texto-secundario">Sem registros.</p>
              )}
            </div>
          </aside>
        </div>
      </div>
      <BarraAcao fixa empilhada={emAnalise} resumo={estado.tipo === "em-analise" ? undefined : estado.texto} className="mz-so-celular">
        {estado.tipo === "em-analise" ? (
          <>
            <Botao onClick={() => pedir("aprovar")}>{rotuloDaAcao("aprovar", analise.escopo)}</Botao>
            <Botao variante="secundario" onClick={() => pedir("rejeitar")}>
              {rotuloDaAcao("rejeitar", analise.escopo)}
            </Botao>
          </>
        ) : estado.tipo === "decidida" ? (
          <Botao variante="secundario" onClick={() => setDecisao("reabrir")}>
            {rotuloDaAcao("reabrir", analise.escopo)}
          </Botao>
        ) : null}
      </BarraAcao>

      {dialogoDecisao("aprovar")}
      {dialogoDecisao("rejeitar")}
      <DialogoConsequencia
        aberta={decisao === "reabrir"}
        aoFechar={() => setDecisao(null)}
        titulo={tituloDaAcao("reabrir", analise.escopo, precisa, aproveitado)}
        consequencias={consequenciasDaAcao("reabrir", analise)}
        confirmar={rotuloDaAcao("reabrir", analise.escopo)}
        aoConfirmar={() => comToast(() => reabrirAnaliseAction(analise.id), MENSAGEM.reabrir[analise.escopo])}
      />
      <DialogosDaAnalise analise={menuDados} acao={acaoMenu} aoMudar={setAcaoMenu} naAnalise />
      {desktop ? (
        <Dialogo
          aberta={historicoAberto}
          aoFechar={() => setHistoricoAberto(false)}
          titulo="Histórico de alterações"
          largura="detalhe"
        >
          {historicoCompleto}
        </Dialogo>
      ) : (
        <Folha aberta={historicoAberto} aoFechar={() => setHistoricoAberto(false)} titulo="Histórico de alterações" altura="cheia">
          {historicoCompleto}
        </Folha>
      )}
    </>
  );
}
