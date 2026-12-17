"use client";

import { useEffect, useRef, useState } from "react";

import { BarraAcao, BotaoLink, Botao } from "@/components/ds/botao";
import { CaixaMarcacao } from "@/components/ds/campos";
import { CartaoLinha } from "@/components/ds/cartoes";
import { EnvioArquivo } from "@/components/ds/importacao";
import { Chip, LinhaChips, Lista } from "@/components/ds/listas";
import { TituloSecao } from "@/components/ds/navegacao";
import { Aviso } from "@/components/ds/retorno";
import { useToast } from "@/components/ds/toast";
import { listaPorExtenso, plural } from "@/lib/contagem";
import { marcaDoDocumento } from "@/lib/historico-derivacao";
import { MENSAGENS } from "@/lib/mensagens";
import { useRecarregar } from "@/lib/use-recarregar";
import type {
  CampoHistorico,
  PreviaHistoricos,
  ResultadoImportacao,
} from "@/modules/historico-importacao/historicos";
import {
  ROTULO_STATUS_HISTORICO as ROTULO_STATUS,
  textoForaDaMatriz,
  type ItemDoPlano,
  type ValoresHistorico,
} from "@/modules/historico-importacao/ufu/plano";

import { confirmarHistoricosAction, descartarPreviaAction, lerDeNovoAction, lerHistoricosAction } from "./actions";

const LIMITE = 2 * 1024 * 1024;

const CAMPOS: { campo: CampoHistorico; titulo: string; texto: string; opcional?: boolean }[] = [
  { campo: "validavel", titulo: "Histórico Validável", texto: "O que tem o código de validação no rodapé." },
  {
    campo: "visual",
    titulo: "Histórico Visual",
    texto: "O que mostra a grade do curso; serve só para conferir o Validável.",
    opcional: true,
  },
];

const SELO = { APROVADA: "aprovada", REPROVADA: "reprovada", CURSANDO: "cursando", PENDENTE: "pendente" } as const;

function seloDe(v: ValoresHistorico) {
  const marca = marcaDoDocumento(v.situacaoDocumento);
  if (v.status === "APROVADA" && marca === "equivalencia") return "por-equivalencia";
  if (v.status === "REPROVADA" && marca === "sem-aproveitamento") return "sem-aproveitamento";
  return SELO[v.status];
}

type Filtro = "mudancas" | "conflitos" | "iguais" | "fora" | "todas";

const numeroPt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

function descrever(v: ValoresHistorico): string {
  const partes = [`${ROTULO_STATUS[v.status]}${v.periodoCursado ? ` em ${v.periodoCursado}` : ""}`];
  if (v.nota !== null) partes.push(`nota ${numeroPt(v.nota)}`);
  if (v.frequencia !== null) partes.push(`frequência ${v.frequencia}%`);
  return partes.join(", ");
}

function metaDoItem(i: ItemDoPlano): string {
  const vale = i.valePara?.length ? `vale como ${listaPorExtenso(i.valePara.map((v) => `${v.codigo} ${v.nome}`))} da sua matriz` : null;
  const extra = [
    vale,
    /^equival/i.test(i.situacaoLida) ? "por equivalência" : null,
    i.reprovacoes ? `${plural(i.reprovacoes, "reprovação", "reprovações")} antes` : null,
  ].filter(Boolean);
  const sufixo = extra.length ? ` · ${extra.join(" · ")}` : "";
  if (i.acao === "nova") return `${descrever(i.novo)}${sufixo}`;
  if (i.acao === "igual") return `Igual ao que você já tem: ${descrever(i.novo)}${vale ? ` · ${vale}` : ""}`;
  const mudanca = `Hoje: ${descrever(i.atual!)}. Passa a: ${descrever(i.novo)}${vale ? ` · ${vale}` : ""}`;
  return i.acao === "conflito" ? `${mudanca} · você alterou depois da emissão do histórico` : mudanca;
}

function marcadasDe(previa: PreviaHistoricos): Set<string> {
  return new Set(previa.plano.itens.filter((i) => i.marcado).map((i) => i.disciplinaId));
}

const filtroInicial = (previa: PreviaHistoricos | null): Filtro =>
  previa && previa.plano.itens.some((i) => i.acao !== "igual") ? "mudancas" : "todas";

function fraseDoResumo({ plano, resumo, matriz }: PreviaHistoricos): string {
  if (!matriz) return "Nenhuma disciplina entra no histórico agora.";
  if (!plano.itens.length) return `Nenhuma disciplina dos históricos está na matriz ${matriz.nome}.`;
  const partes = [
    resumo.novas ? plural(resumo.novas, "nova", "novas") : "",
    resumo.atualiza ? plural(resumo.atualiza, "atualizada", "atualizadas") : "",
    resumo.conflitos ? plural(resumo.conflitos, "com conflito", "com conflito") : "",
    resumo.iguais ? `${plural(resumo.iguais, "igual", "iguais")} ao que você já tem` : "",
  ].filter(Boolean);
  return `${plural(plano.itens.length, "disciplina", "disciplinas")} da matriz ${matriz.nome} nos históricos: ${listaPorExtenso(partes)}.`;
}

function Mudanca({ antes, depois, vazio }: { antes: string | null; depois: string | null; vazio: string }) {
  if (antes === depois) return <>{depois ?? vazio}</>;
  return (
    <>
      {depois ?? vazio} <span className="mz-texto-secundario">(hoje: {antes ?? vazio})</span>
    </>
  );
}

export function ImportarHistoricos({
  previaInicial,
  guardados = false,
  depois,
}: {
  previaInicial: PreviaHistoricos | null;
  guardados?: boolean;
  depois: "passo" | "perfil";
}) {
  const { mostrar } = useToast();
  const recarregar = useRecarregar();
  const [arquivos, setArquivos] = useState<Record<CampoHistorico, File | null>>({ validavel: null, visual: null });
  const [erros, setErros] = useState<Partial<Record<CampoHistorico, string>>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [lendo, setLendo] = useState<"enviados" | "guardados" | null>(null);
  const [previa, setPrevia] = useState<PreviaHistoricos | null>(previaInicial);
  const [marcadas, setMarcadas] = useState<Set<string>>(() => (previaInicial ? marcadasDe(previaInicial) : new Set()));
  const [filtro, setFiltro] = useState<Filtro>(() => filtroInicial(previaInicial));
  const [confirmando, setConfirmando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportacao | null>(null);
  const abertura = useRef<HTMLParagraphElement>(null);
  const mostrouPrevia = useRef(false);
  const nivel = depois === "passo" ? 3 : 2;

  useEffect(() => {
    if (previa && mostrouPrevia.current) abertura.current?.focus();
  }, [previa]);

  const abrirPrevia = (p: PreviaHistoricos) => {
    mostrouPrevia.current = true;
    setPrevia(p);
    setMarcadas(marcadasDe(p));
    setFiltro(filtroInicial(p));
  };

  const escolher = (campo: CampoHistorico, f: File | null) => {
    setErroGeral(null);
    setErros((e) => ({ ...e, [campo]: f && f.size > LIMITE ? "O arquivo passa de 2 MB." : undefined }));
    setArquivos((a) => ({ ...a, [campo]: f }));
  };

  const ler = async (guardadosDeNovo: boolean) => {
    setErroGeral(null);
    setErros({});
    setLendo(guardadosDeNovo ? "guardados" : "enviados");
    try {
      let r;
      if (guardadosDeNovo) r = await lerDeNovoAction();
      else {
        const dados = new FormData();
        dados.set("validavel", arquivos.validavel!);
        if (arquivos.visual) dados.set("visual", arquivos.visual);
        r = await lerHistoricosAction(dados);
      }
      if (!r.ok) {
        if (r.campos) setErros(r.campos);
        else setErroGeral(r.erro);
        return;
      }
      setAviso(null);
      abrirPrevia(r.previa);
    } catch {
      setErroGeral("Não deu para enviar os arquivos. Confira a conexão e tente de novo.");
    } finally {
      setLendo(null);
    }
  };

  const outrosArquivos = async () => {
    setPrevia(null);
    setAviso(null);
    setArquivos({ validavel: null, visual: null });
    try {
      await descartarPreviaAction();
    } catch {
    }
  };

  const confirmar = async () => {
    if (!previa) return;
    setConfirmando(true);
    setAviso(null);
    try {
      const r = await confirmarHistoricosAction({
        importacaoId: previa.importacaoId,
        impressao: previa.impressao,
        aplicar: [...marcadas],
      });
      if (!r.ok) {
        if (r.previa) abrirPrevia(r.previa);
        setAviso(r.erro);
        return;
      }
      if (depois === "passo") {
        mostrar({ texto: MENSAGENS["historicos.importados"] });
        recarregar();
      } else {
        setResultado(r.resultado);
        setPrevia(null);
        recarregar();
      }
    } catch {
      mostrar({ texto: "Não deu para confirmar. Confira a conexão e tente de novo.", erro: true });
    } finally {
      setConfirmando(false);
    }
  };

  if (resultado) {
    return (
      <div className="mz-pilha">
        <Aviso
          tom="sucesso"
          titulo={
            resultado.gravadas
              ? `Históricos importados: ${plural(resultado.gravadas, "disciplina gravada", "disciplinas gravadas")}.`
              : "Históricos importados. Nenhuma disciplina foi gravada."
          }
          texto={
            resultado.deixadas
              ? `${plural(resultado.deixadas, "alteração ficou", "alterações ficaram")} de fora, como você marcou.`
              : "Nada que você já tinha foi apagado."
          }
        />
        <div className="mz-fila">
          <BotaoLink variante="primario" href="/aluno/matriz">
            Ver matriz
          </BotaoLink>
          <BotaoLink variante="secundario" href="/aluno/perfil">
            Voltar ao perfil
          </BotaoLink>
        </div>
      </div>
    );
  }

  if (!previa) {
    const trocados = Boolean(erros.validavel?.includes("outro campo") && erros.visual?.includes("outro campo"));
    const botoesLer = (
      <>
        <Botao
          variante="primario"
          onClick={() => ler(false)}
          carregando={lendo === "enviados"}
          desabilitado={!arquivos.validavel || Boolean(erros.validavel || erros.visual) || lendo !== null}
        >
          Ler os históricos
        </Botao>
        {guardados ? (
          <Botao variante="secundario" onClick={() => ler(true)} carregando={lendo === "guardados"} desabilitado={lendo !== null}>
            Ler de novo os arquivos guardados
          </Botao>
        ) : null}
      </>
    );
    return (
      <div className="mz-pilha">
        {CAMPOS.map(({ campo, titulo: t, texto, opcional }) => (
          <section key={campo} className="mz-pilha mz-pilha--justa" aria-labelledby={`historico-${campo}`}>
            <TituloSecao titulo={opcional ? `${t} (opcional)` : t} nivel={nivel} id={`historico-${campo}`} />
            <p className="mz-texto-secundario">{texto}</p>
            <EnvioArquivo
              arquivo={arquivos[campo]}
              lendo={lendo === "enviados"}
              ajuda="PDF de até 2 MB."
              rotulo={`Escolher o ${t}`}
              aoEscolher={(f) => escolher(campo, f)}
            />
            {erros[campo] ? (
              <p className="mz-campo-erro" role="alert">
                {erros[campo]}
              </p>
            ) : null}
          </section>
        ))}
        {trocados ? (
          <Aviso
            tom="atencao"
            titulo="Os arquivos estão trocados de campo."
            acao={
              <Botao
                variante="secundario"
                tamanho="compacto"
                icone="arrows-rotate"
                onClick={() => {
                  setArquivos((a) => ({ validavel: a.visual, visual: a.validavel }));
                  setErros({});
                }}
              >
                Trocar de campo
              </Botao>
            }
          />
        ) : null}
        {erroGeral ? <Aviso tom="perigo" titulo={erroGeral} /> : null}
        <p className="mz-texto-secundario">Os arquivos ficam guardados na sua conta. Nada entra no seu histórico antes de você conferir.</p>
        {depois === "passo" ? (
          <BarraAcao fixa empilhada={guardados}>
            {botoesLer}
          </BarraAcao>
        ) : (
          <div className="mz-fila">{botoesLer}</div>
        )}
      </div>
    );
  }

  const { plano, resumo, perfil, conferencia, academico } = previa;
  const alteraveis = plano.itens.filter((i) => i.acao !== "igual");
  const aGravar = alteraveis.filter((i) => marcadas.has(i.disciplinaId)).length;
  const contagem: Record<Filtro, number> = {
    mudancas: alteraveis.length,
    conflitos: resumo.conflitos,
    iguais: resumo.iguais,
    fora: resumo.fora,
    todas: plano.itens.length + resumo.fora,
  };
  const itens = plano.itens.filter((i) =>
    filtro === "todas"
      ? true
      : filtro === "mudancas"
        ? i.acao !== "igual"
        : filtro === "conflitos"
          ? i.acao === "conflito"
          : filtro === "iguais" && i.acao === "igual",
  );
  const fora = filtro === "fora" || filtro === "todas" ? plano.foraDaMatriz : [];
  const avisos = [...conferencia.avisos, ...perfil.avisos];
  const bloqueada = conferencia.bloqueios.length > 0;
  const marcar = (id: string, sim: boolean) =>
    setMarcadas((m) => {
      const n = new Set(m);
      if (sim) n.add(id);
      else n.delete(id);
      return n;
    });
  const dataDe = (tipo: "VALIDAVEL" | "VISUAL") => {
    const d = previa.documentos.find((x) => x.tipo === tipo);
    return d ? `${d.nomeArquivo}${d.emitidoEm ? `, emitido em ${d.emitidoEm}` : ""}` : "Não enviado";
  };

  return (
    <div className="mz-pilha">
      <p className="mz-texto mz-previa-abertura" ref={abertura} tabIndex={-1}>
        {previa.documentos.length > 1
          ? "Confira o que foi lido nos dois históricos antes de gravar."
          : "Confira o que foi lido no Histórico Validável antes de gravar."}
      </p>
      {aviso ? <Aviso tom="atencao" titulo={aviso} /> : null}
      {bloqueada ? (
        <Aviso tom="perigo" titulo="Não dá para importar estes arquivos." texto={conferencia.bloqueios.join(" ")} />
      ) : null}
      {avisos.length ? (
        <Aviso tom="atencao" titulo={avisos.length === 1 ? "Um ponto para conferir" : "Pontos para conferir"}>
          <ul className="mz-aviso-lista">
            {avisos.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </Aviso>
      ) : null}

      <section className="mz-pilha mz-pilha--justa" aria-labelledby="previa-documentos">
        <TituloSecao titulo="Documentos" nivel={nivel} id="previa-documentos" />
        <dl className="mz-turma-folha-dados">
          <div>
            <dt>Aluno</dt>
            <dd>
              {[previa.aluno.nome, previa.aluno.matricula ? `matrícula ${previa.aluno.matricula}` : null].filter(Boolean).join(", ") ||
                "Não lido"}
            </dd>
          </div>
          <div>
            <dt>Validável</dt>
            <dd>{dataDe("VALIDAVEL")}</dd>
          </div>
          <div>
            <dt>Visual</dt>
            <dd>{dataDe("VISUAL")}</dd>
          </div>
        </dl>
      </section>

      <section className="mz-pilha mz-pilha--justa" aria-labelledby="previa-perfil">
        <TituloSecao titulo="Seu perfil acadêmico" nivel={nivel} id="previa-perfil" />
        <dl className="mz-turma-folha-dados">
          <div>
            <dt>Curso</dt>
            <dd>
              <Mudanca antes={perfil.antes.curso?.nome ?? null} depois={perfil.depois.curso?.nome ?? null} vazio="Nenhum" />
            </dd>
          </div>
          <div>
            <dt>Matriz</dt>
            <dd>
              <Mudanca antes={perfil.antes.matriz?.nome ?? null} depois={perfil.depois.matriz?.nome ?? null} vazio="Nenhuma" />
            </dd>
          </div>
          <div>
            <dt>Ano de ingresso</dt>
            <dd>
              <Mudanca
                antes={perfil.antes.anoIngresso?.toString() ?? null}
                depois={perfil.depois.anoIngresso?.toString() ?? null}
                vazio="Sem ano"
              />
            </dd>
          </div>
          <div>
            <dt>Semestre de ingresso</dt>
            <dd>
              <Mudanca
                antes={perfil.antes.semestreIngresso ? `${perfil.antes.semestreIngresso}º` : null}
                depois={perfil.depois.semestreIngresso ? `${perfil.depois.semestreIngresso}º` : null}
                vazio="Sem semestre"
              />
            </dd>
          </div>
          {academico.cra !== null ? (
            <div>
              <dt>CRA</dt>
              <dd>{numeroPt(academico.cra)}</dd>
            </div>
          ) : null}
          {academico.cargaHoraria?.exigida ? (
            <div>
              <dt>Carga horária</dt>
              <dd>
                {numeroPt(academico.cargaHoraria.integralizada ?? 0)} h de {numeroPt(academico.cargaHoraria.exigida)} h
              </dd>
            </div>
          ) : null}
          {academico.situacao ? (
            <div>
              <dt>Situação</dt>
              <dd>{academico.situacao}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <section className="mz-pilha mz-pilha--justa" aria-labelledby="previa-disciplinas">
        <TituloSecao titulo="Disciplinas" nivel={nivel} id="previa-disciplinas" />
        <p className="mz-texto">{fraseDoResumo(previa)}</p>
        {resumo.conflitos ? (
          <Aviso
            tom="atencao"
            titulo={`${plural(resumo.conflitos, "registro mudou", "registros mudaram")} depois da emissão do histórico.`}
            texto="Fica como está, a não ser que você marque."
            acao={
              filtro !== "conflitos" ? (
                <Botao variante="secundario" tamanho="compacto" onClick={() => setFiltro("conflitos")}>
                  Ver conflitos
                </Botao>
              ) : undefined
            }
          />
        ) : null}
        <LinhaChips rotulo="Filtrar disciplinas" rolagem chaveAtivo={filtro}>
          {contagem.mudancas ? (
            <Chip rotulo="Mudanças" contagem={contagem.mudancas} selecionado={filtro === "mudancas"} aoClicar={() => setFiltro("mudancas")} />
          ) : null}
          {contagem.conflitos ? (
            <Chip rotulo="Conflitos" contagem={contagem.conflitos} selecionado={filtro === "conflitos"} aoClicar={() => setFiltro("conflitos")} />
          ) : null}
          {contagem.iguais ? (
            <Chip rotulo="Iguais" contagem={contagem.iguais} selecionado={filtro === "iguais"} aoClicar={() => setFiltro("iguais")} />
          ) : null}
          {contagem.fora ? (
            <Chip rotulo="Fora da matriz" contagem={contagem.fora} selecionado={filtro === "fora"} aoClicar={() => setFiltro("fora")} />
          ) : null}
          <Chip rotulo="Todas" contagem={contagem.todas} selecionado={filtro === "todas"} aoClicar={() => setFiltro("todas")} />
        </LinhaChips>
        {itens.length || fora.length ? (
          <Lista rotulo="Disciplinas lidas dos históricos">
            {itens.map((i) => (
              <CartaoLinha
                key={i.disciplinaId}
                marcacao={
                  i.acao !== "igual" ? (
                    <CaixaMarcacao
                      rotulo={`Gravar ${i.codigo}`}
                      visivel={false}
                      marcada={marcadas.has(i.disciplinaId)}
                      desabilitada={bloqueada}
                      aoMudar={(x) => marcar(i.disciplinaId, x)}
                    />
                  ) : undefined
                }
                codigo={i.codigo}
                nome={i.nome}
                status={seloDe(i.novo)}
                meta={metaDoItem(i)}
              />
            ))}
            {fora.map((f) => (
              <CartaoLinha
                key={`fora-${f.codigo}`}
                codigo={f.codigo}
                nome={f.nome}
                meta={`${ROTULO_STATUS[f.status]} em ${f.periodo} · ${textoForaDaMatriz(f)}`}
              />
            ))}
          </Lista>
        ) : (
          <p className="mz-texto-secundario">Nenhuma disciplina neste filtro.</p>
        )}
        {resumo.mantidos ? (
          <p className="mz-legenda">
            {`${plural(resumo.mantidos, "registro seu", "registros seus")} que os históricos não citam ${resumo.mantidos === 1 ? "fica como está" : "ficam como estão"}.`}
          </p>
        ) : null}
      </section>

      <div className="mz-fila">
        <Botao variante="primario" onClick={confirmar} carregando={confirmando} desabilitado={bloqueada}>
          {aGravar ? `Confirmar e gravar ${plural(aGravar, "disciplina", "disciplinas")}` : "Confirmar importação"}
        </Botao>
        <Botao variante="terciario" onClick={outrosArquivos} desabilitado={confirmando}>
          Escolher outros arquivos
        </Botao>
      </div>
    </div>
  );
}
