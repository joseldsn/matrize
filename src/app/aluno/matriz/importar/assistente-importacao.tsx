"use client";

import { Fragment, useMemo, useState } from "react";

import { Icone } from "@/components/ds/base";
import { BarraAcao, Botao, BotaoLink } from "@/components/ds/botao";
import { CaixaMarcacao, CampoArea, Segmentado } from "@/components/ds/campos";
import { CartaoLinha } from "@/components/ds/cartoes";
import { EnvioArquivo, PassosImportacao } from "@/components/ds/importacao";
import { CelulaCodigo, Chip, LinhaChips, Lista, Tabela } from "@/components/ds/listas";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Aviso } from "@/components/ds/retorno";
import { useToast } from "@/components/ds/toast";
import { cx, type CorDs } from "@/components/ds/util";
import { plural } from "@/lib/contagem";
import { marcaDoDocumento } from "@/lib/historico-derivacao";
import {
  derivarMatrizDoAluno,
  passaramAPodeCursar,
  visivelNaMatriz,
  type DisciplinaMatriz,
  type EquivalenciasDoAluno,
  type RegistroAluno,
  type Registros,
  type RelacaoMatriz,
  type StatusRegistro,
} from "@/modules/aluno/matriz-derivacao";
import type { LinhaImportacao } from "@/modules/historico-importacao/service";

import { aplicarImportacaoAction, previaImportacaoAction } from "../actions";

const PASSOS = ["Arquivo", "Revisão", "Resultado"];
const LIMITE_PDF = 4 * 1024 * 1024;

const STATUS_REGISTRO: Array<{ valor: StatusRegistro; rotulo: string }> = [
  { valor: "APROVADA", rotulo: "Aprovada" },
  { valor: "REPROVADA", rotulo: "Reprovada" },
  { valor: "CURSANDO", rotulo: "Cursando" },
];
const ROTULO: Record<StatusRegistro, string> = {
  APROVADA: "Aprovada",
  REPROVADA: "Reprovada",
  CURSANDO: "Cursando",
};
const LIDO: Record<StatusRegistro, string> = {
  APROVADA: "Aprovado",
  REPROVADA: "Reprovado",
  CURSANDO: "Cursando",
};
const SELO = { APROVADA: "aprovada", REPROVADA: "reprovada", CURSANDO: "cursando" } as const;

interface LinhaRevisao {
  chave: string;
  codigo: string;
  nome: string;
  horas: number | null;
  cor: CorDs | null;
  disciplinaId: string | null;
  lido: {
    status: StatusRegistro | null;
    bruto: string | null;
    nota: number | null;
    frequencia: number | null;
    periodo: string | null;
  };
  hoje: StatusRegistro | null;
  passaA: StatusRegistro | "";
  incluir: boolean;
  aviso: string | null;
}

type FiltroRevisao = "todas" | "mudam" | "ignoradas";

const ehRegistro = (s: string | null): s is StatusRegistro =>
  s === "APROVADA" || s === "REPROVADA" || s === "CURSANDO";

function textoLido(l: LinhaRevisao) {
  const semAproveitamento =
    l.lido.status === "REPROVADA" && marcaDoDocumento(l.lido.bruto) === "sem-aproveitamento";
  const status = l.lido.status
    ? semAproveitamento
      ? "Sem aproveitamento"
      : LIDO[l.lido.status]
    : (l.lido.bruto ?? "status não lido");
  const nota =
    l.lido.nota !== null
      ? ` ${l.lido.nota.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}`
      : "";
  const periodo = l.lido.periodo ? ` em ${l.lido.periodo}` : "";
  return `${status}${nota}${periodo}`;
}

function SelecaoStatus({
  l,
  rotuloVisivel,
  aoMudar,
}: {
  l: LinhaRevisao;
  rotuloVisivel?: boolean;
  aoMudar: (s: StatusRegistro) => void;
}) {
  const id = `passa-${l.chave}`;
  return (
    <span className="mz-revisao-status">
      <label htmlFor={id} className={rotuloVisivel ? "mz-campo-rotulo" : "mz-vh"}>
        {rotuloVisivel ? "Passa a" : `Passa a, ${l.codigo}`}
      </label>
      <span className="mz-campo-caixa mz-campo-caixa--compacta">
        <select
          id={id}
          className="mz-campo-controle mz-campo-select"
          value={l.passaA}
          onChange={(e) => aoMudar(e.target.value as StatusRegistro)}
        >
          {l.passaA === "" ? (
            <option value="" disabled>
              Escolha
            </option>
          ) : null}
          {STATUS_REGISTRO.map((s) => (
            <option key={s.valor} value={s.valor}>
              {s.rotulo}
            </option>
          ))}
        </select>
        <span className="mz-campo-chevron">
          <Icone nome="chevron-down" tamanho={18} />
        </span>
      </span>
    </span>
  );
}

export function AssistenteImportacao({
  matriz,
  voltar,
  disciplinas,
  relacoes,
  registros,
  equivalencias,
}: {
  matriz: { id: string; nome: string };
  voltar: string;
  disciplinas: DisciplinaMatriz[];
  relacoes: RelacaoMatriz[];
  registros: Registros;
  equivalencias: EquivalenciasDoAluno;
}) {
  const toast = useToast();
  const [passo, setPasso] = useState(1);
  const [forma, setForma] = useState<"pdf" | "texto">("pdf");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [texto, setTexto] = useState("");
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState<{ erro: string; oQueFazer?: string } | null>(null);
  const [linhas, setLinhas] = useState<LinhaRevisao[]>([]);
  const [filtro, setFiltro] = useState<FiltroRevisao>("todas");
  const [aplicando, setAplicando] = useState(false);
  const [resultado, setResultado] = useState<{
    registradas: number;
    ignoradas: number;
    liberadas: number;
  } | null>(null);

  const porId = useMemo(() => new Map(disciplinas.map((d) => [d.id, d])), [disciplinas]);

  const montarLinhas = (lidas: LinhaImportacao[]): LinhaRevisao[] =>
    lidas.map((l, i) => {
      const d = l.disciplinaId ? porId.get(l.disciplinaId) : undefined;
      const status = ehRegistro(l.status) ? l.status : null;
      return {
        chave: `${i}-${l.codigo}`,
        codigo: l.codigo,
        nome: d?.nome ?? l.nome ?? l.codigo,
        horas: d?.cargaHoraria ?? l.cargaHoraria,
        cor: d?.cor ?? null,
        disciplinaId: d ? d.id : null,
        lido: {
          status,
          bruto: l.statusBruto,
          nota: l.nota,
          frequencia: l.frequencia,
          periodo: l.periodoCursado,
        },
        hoje: d ? (registros[d.id]?.status ?? null) : null,
        passaA: status ?? "",
        incluir: Boolean(d && status),
        aviso: d
          ? status
            ? null
            : "Status não reconhecido. Escolha antes de incluir."
          : "Não está na sua matriz",
      };
    });

  const continuar = async () => {
    setErro(null);
    const dados = new FormData();
    if (forma === "pdf") {
      if (!arquivo) return;
      if (arquivo.size > LIMITE_PDF) {
        setErro({
          erro: "O arquivo tem mais de 4 MB.",
          oQueFazer: "Envie um PDF menor ou cole o texto do histórico.",
        });
        return;
      }
      dados.set("arquivo", arquivo);
    } else {
      if (!texto.trim()) return;
      dados.set("texto", texto);
    }
    setLendo(true);
    try {
      const r = await previaImportacaoAction(matriz.id, dados);
      if (!r.ok) {
        setErro({ erro: r.erro, oQueFazer: r.oQueFazer });
        return;
      }
      if (r.previa.linhas.length === 0) {
        setErro({
          erro: "Nenhuma disciplina reconhecida.",
          oQueFazer: "Confira se é o histórico emitido pelo portal do estudante, ou cole o texto.",
        });
        return;
      }
      setLinhas(montarLinhas(r.previa.linhas));
      setFiltro("todas");
      setPasso(2);
    } catch {
      setErro({
        erro: "Não deu para enviar o arquivo.",
        oQueFazer: "Confira a conexão e tente de novo.",
      });
    } finally {
      setLendo(false);
    }
  };

  const mudar = (chave: string, m: Partial<LinhaRevisao>) =>
    setLinhas((ls) =>
      ls.map((l) =>
        l.chave === chave ? { ...l, ...m, aviso: l.disciplinaId ? null : l.aviso } : l,
      ),
    );

  const incluidas = linhas.filter((l) => l.incluir && l.disciplinaId && l.passaA);
  const contagem: Record<FiltroRevisao, number> = {
    todas: linhas.length,
    mudam: incluidas.length,
    ignoradas: linhas.length - incluidas.length,
  };
  const visiveis = linhas.filter((l) => {
    const inclui = l.incluir && l.disciplinaId && l.passaA;
    return filtro === "todas" || (filtro === "mudam" ? inclui : !inclui);
  });

  const aplicar = async () => {
    if (!incluidas.length) return;
    setAplicando(true);
    const itens = incluidas.map((l) => ({
      disciplinaId: l.disciplinaId!,
      status: l.passaA as StatusRegistro,
      nota: l.lido.nota,
      frequencia: l.lido.frequencia,
      periodoCursado: l.lido.periodo,
    }));
    try {
      const r = await aplicarImportacaoAction(matriz.id, itens);
      if (!r.ok) {
        toast.mostrar({ texto: r.erro, erro: true });
        return;
      }
      const depois: Record<string, RegistroAluno> = { ...registros };
      for (const i of itens)
        depois[i.disciplinaId] = {
          status: i.status,
          nota: i.nota,
          frequencia: i.frequencia,
          periodoCursado: i.periodoCursado,
        };
      const liberadas = passaramAPodeCursar(
        derivarMatrizDoAluno(disciplinas, relacoes, registros, undefined, equivalencias)
          .disciplinas,
        derivarMatrizDoAluno(
          disciplinas,
          relacoes,
          depois,
          undefined,
          equivalencias,
        ).disciplinas.filter((d) => visivelNaMatriz(d, false)),
      ).length;
      setResultado({
        registradas: r.aplicadas,
        ignoradas: linhas.length - incluidas.length,
        liberadas,
      });
      setPasso(3);
    } catch {
      toast.mostrar({
        texto: "Não deu para aplicar. Confira a conexão e tente de novo.",
        erro: true,
      });
    } finally {
      setAplicando(false);
    }
  };

  const metaLinha = (l: LinhaRevisao) => {
    if (!l.disciplinaId) return l.aviso;
    const hoje = l.hoje ? ROTULO[l.hoje] : "sem registro";
    const passa = l.passaA ? ROTULO[l.passaA] : "escolha o status";
    return `Lido: ${textoLido(l)} · Hoje: ${hoje} → ${passa}`;
  };

  const passos = <PassosImportacao atual={passo} passos={PASSOS} />;
  const chips = (
    <LinhaChips rotulo="Filtrar linhas lidas" rolagem chaveAtivo={filtro}>
      <Chip
        rotulo="Todas"
        contagem={contagem.todas}
        selecionado={filtro === "todas"}
        aoClicar={() => setFiltro("todas")}
      />
      <Chip
        rotulo="Vão mudar"
        contagem={contagem.mudam}
        selecionado={filtro === "mudam"}
        aoClicar={() => setFiltro("mudam")}
      />
      <Chip
        rotulo="Ignoradas"
        contagem={contagem.ignoradas}
        selecionado={filtro === "ignoradas"}
        aoClicar={() => setFiltro("ignoradas")}
      />
    </LinhaChips>
  );
  const resumoSelecao = plural(incluidas.length, "selecionada", "selecionadas");
  const botaoAplicar = (
    <Botao
      variante="primario"
      onClick={aplicar}
      carregando={aplicando}
      desabilitado={!incluidas.length}
    >
      {incluidas.length ? `Aplicar ${incluidas.length}` : "Aplicar"}
    </Botao>
  );

  return (
    <>
      <BarraSuperior
        titulo="Importar histórico"
        fechar={passo === 2 ? undefined : voltar}
        aoVoltar={passo === 2 ? () => setPasso(1) : undefined}
      >
        {passos}
      </BarraSuperior>
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[{ rotulo: "Matriz", href: voltar }, { rotulo: "Importar histórico" }]}
        titulo="Importar histórico"
        contexto={`Matriz ${matriz.nome}`}
      />
      <div className="mz-importar-pagina">
        {passo === 1 ? (
          <>
            <div className="mz-conteudo" style={{ gap: 20 }}>
              <div className="mz-so-desktop">{passos}</div>
              <Segmentado
                rotulo="Forma de envio"
                rotuloOculto
                name="forma-envio"
                valor={forma}
                aoMudar={(f) => {
                  setForma(f as "pdf" | "texto");
                  setErro(null);
                }}
                opcoes={[
                  { valor: "pdf", rotulo: "PDF" },
                  { valor: "texto", rotulo: "Colar texto" },
                ]}
              />
              {forma === "pdf" ? (
                <>
                  <p className="mz-texto">
                    Envie o histórico em PDF emitido pelo portal do estudante.
                  </p>
                  <EnvioArquivo
                    arquivo={arquivo}
                    lendo={lendo}
                    area
                    aoEscolher={(f) => {
                      setArquivo(f);
                      setErro(null);
                    }}
                  />
                </>
              ) : (
                <CampoArea
                  rotulo="Texto do histórico"
                  ajuda="Abra o PDF, selecione tudo, copie e cole aqui."
                  valor={texto}
                  aoMudar={setTexto}
                  linhas={10}
                />
              )}
              {erro ? (
                <Aviso
                  tom={erro.erro.startsWith("Nenhuma") ? "atencao" : "perigo"}
                  titulo={erro.erro}
                  texto={erro.oQueFazer}
                />
              ) : null}
              <p className="mz-texto-secundario">
                O arquivo é lido no servidor, e nada é gravado antes de Aplicar.
              </p>
            </div>
            <BarraAcao fixa>
              <Botao
                variante="primario"
                larguraTotal
                onClick={continuar}
                carregando={lendo}
                desabilitado={forma === "pdf" ? !arquivo : !texto.trim()}
              >
                Continuar
              </Botao>
            </BarraAcao>
          </>
        ) : null}

        {passo === 2 ? (
          <>
            <div className="mz-conteudo" style={{ gap: 12 }}>
              <div className="mz-so-desktop">{passos}</div>
              <p className="mz-texto" aria-live="polite">
                {plural(linhas.length, "linha lida", "linhas lidas")}
              </p>
              <div className="mz-importar-revisao">
                <div className="mz-pilha" style={{ gap: 12 }}>
                  <div className="mz-so-celular">{chips}</div>
                  <div className="mz-so-celular">
                    <Lista rotulo="Linhas lidas do histórico">
                      {visiveis.map((l) => (
                        <Fragment key={l.chave}>
                          <CartaoLinha
                            marcacao={
                              <CaixaMarcacao
                                rotulo={`Incluir ${l.codigo}`}
                                visivel={false}
                                marcada={l.incluir}
                                desabilitada={!l.disciplinaId || !l.passaA}
                                aoMudar={(x) => mudar(l.chave, { incluir: x })}
                              />
                            }
                            codigo={l.codigo}
                            nome={l.nome}
                            horas={l.horas}
                            cor={l.cor}
                            status={l.incluir && l.passaA ? SELO[l.passaA] : undefined}
                            inativa={!l.disciplinaId}
                            meta={metaLinha(l)}
                          />
                          {l.disciplinaId ? (
                            <SelecaoStatus
                              l={l}
                              rotuloVisivel
                              aoMudar={(s) => mudar(l.chave, { passaA: s, incluir: true })}
                            />
                          ) : null}
                        </Fragment>
                      ))}
                    </Lista>
                  </div>
                  <div className="mz-so-desktop">
                    <Tabela
                      rotulo="Linhas lidas do histórico"
                      colunas={[
                        { rotulo: "Incluir", oculto: true, largura: 56 },
                        { rotulo: "Código", largura: 140 },
                        { rotulo: "Disciplina" },
                        { rotulo: "Lido no arquivo" },
                        { rotulo: "Hoje", largura: 120 },
                        { rotulo: "Passa a", largura: 170 },
                        { rotulo: "Aviso" },
                      ]}
                      linhas={visiveis.map((l) => ({
                        chave: l.chave,
                        inativa: !l.disciplinaId,
                        celulas: [
                          <CaixaMarcacao
                            key="i"
                            rotulo={`Incluir ${l.codigo}`}
                            visivel={false}
                            marcada={l.incluir}
                            desabilitada={!l.disciplinaId || !l.passaA}
                            aoMudar={(x) => mudar(l.chave, { incluir: x })}
                          />,
                          <CelulaCodigo
                            key="c"
                            codigo={l.codigo}
                            cor={l.cor}
                            inativa={!l.disciplinaId}
                          />,
                          l.nome,
                          textoLido(l),
                          l.disciplinaId ? (l.hoje ? ROTULO[l.hoje] : "Sem registro") : "",
                          l.disciplinaId ? (
                            <SelecaoStatus
                              key="p"
                              l={l}
                              aoMudar={(s) => mudar(l.chave, { passaA: s, incluir: true })}
                            />
                          ) : (
                            ""
                          ),
                          <span key="a" className={cx(l.aviso && "mz-texto-secundario")}>
                            {l.aviso}
                          </span>,
                        ],
                      }))}
                    />
                  </div>
                </div>
                <aside
                  className="mz-importar-resumo mz-so-desktop"
                  aria-label="Resumo da importação"
                >
                  <LinhaChips rotulo="Filtrar linhas lidas" chaveAtivo={filtro}>
                    <Chip
                      rotulo="Todas"
                      contagem={contagem.todas}
                      selecionado={filtro === "todas"}
                      aoClicar={() => setFiltro("todas")}
                    />
                    <Chip
                      rotulo="Vão mudar"
                      contagem={contagem.mudam}
                      selecionado={filtro === "mudam"}
                      aoClicar={() => setFiltro("mudam")}
                    />
                    <Chip
                      rotulo="Ignoradas"
                      contagem={contagem.ignoradas}
                      selecionado={filtro === "ignoradas"}
                      aoClicar={() => setFiltro("ignoradas")}
                    />
                  </LinhaChips>
                  <p className="mz-texto">{resumoSelecao}</p>
                  {botaoAplicar}
                </aside>
              </div>
            </div>
            <BarraAcao fixa resumo={resumoSelecao} className="mz-so-celular">
              {botaoAplicar}
            </BarraAcao>
          </>
        ) : null}

        {passo === 3 && resultado ? (
          <>
            <div className="mz-conteudo" style={{ gap: 20 }}>
              <div className="mz-so-desktop">{passos}</div>
              <Aviso
                tom="sucesso"
                titulo={`${plural(resultado.registradas, "disciplina registrada", "disciplinas registradas")}, ${plural(resultado.ignoradas, "ignorada", "ignoradas")}.`}
                texto={
                  resultado.liberadas
                    ? `${resultado.liberadas === 1 ? "1 obrigatória passou" : `${resultado.liberadas} obrigatórias passaram`} a Pode cursar.`
                    : "Nenhuma obrigatória nova passou a Pode cursar."
                }
              />
            </div>
            <BarraAcao fixa>
              <BotaoLink variante="primario" larguraTotal href={voltar}>
                Ver matriz
              </BotaoLink>
            </BarraAcao>
          </>
        ) : null}
      </div>
    </>
  );
}
