"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

import { Etiqueta, Selo } from "@/components/ds/base";
import { Botao } from "@/components/ds/botao";
import { CampoTexto, Segmentado } from "@/components/ds/campos";
import { GrafoFoco, type ItemRelacao } from "@/components/ds/curso";
import { LinhaLista, Lista } from "@/components/ds/listas";
import { TituloSecao } from "@/components/ds/navegacao";
import { IndicadorSalvamento } from "@/components/ds/retorno";
import { useToast } from "@/components/ds/toast";
import { horas, type Relacao } from "@/components/ds/util";
import { SecaoCarga } from "@/components/matriz/carga-disciplina";
import { listaPorExtenso } from "@/lib/contagem";
import type { AvisoEquivalencia, Cumprimento, Cursada } from "@/lib/equivalencia-cumprida";
import type { EquivalenciaResumo, TurmaResumo } from "@/modules/aluno/consultas";
import {
  relacoesDaDisciplina,
  type DisciplinaComProgresso,
  type RegistroAluno,
  type RelacaoMatriz,
  type StatusRegistro,
} from "@/modules/aluno/matriz-derivacao";

import { rotuloPeriodo, statusDaDisciplina } from "../status-aluno";
import { ementaAction, removerRegistroAction, salvarRegistroAction } from "./actions";

const RELACAO_DO_TIPO: Record<RelacaoMatriz["tipo"], Relacao> = {
  OBRIGATORIO: "obrigatorio",
  RECOMENDADO: "recomendado",
  CO_REQUISITO: "corequisito",
};

export interface DadosDaFolha {
  turmas: Record<string, TurmaResumo[]>;
  periodoTurmas: string | null;
  equivalencias: Record<string, EquivalenciaResumo[]>;
}

export function tituloDaDisciplina(d: DisciplinaComProgresso) {
  return {
    titulo: d.nome,
    subtitulo: [d.codigo, horas(d.cargaHoraria), rotuloPeriodo(d)].filter(Boolean).join(" · "),
  };
}

const hora = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

const comPeriodo = (c: Cursada) =>
  `${c.codigo} ${c.nome}${c.periodoCursado ? ` (${c.periodoCursado})` : ""}`;

function textoDoCumprimento(c: Cumprimento) {
  const via = listaPorExtenso(c.via.map(comPeriodo));
  return c.status === "APROVADA"
    ? `Cumprida por equivalência: ${via}.`
    : `Em curso por equivalência: ${via}.`;
}

function textoDoAviso(a: AvisoEquivalencia) {
  const cursadas = listaPorExtenso(a.cursadas.map((c) => c.codigo));
  if (a.motivo === "incompleta")
    return `Com ${cursadas}, falta ${listaPorExtenso(a.faltam.map((f) => f.codigo))} para valer por equivalência.`;
  if (a.motivo === "ja-usada")
    return `${cursadas} ${a.cursadas.length > 1 ? "já aproveitam" : "já aproveita"} ${listaPorExtenso(a.aproveita)}. Para esta disciplina, procure outra equivalência.`;
  if (a.motivo === "parcial")
    return `A equivalência com ${cursadas} é parcial: o aproveitamento depende da coordenação.`;
  return `${cursadas} é de outro curso: o aproveitamento depende da coordenação.`;
}

interface Valores {
  status: StatusRegistro | "";
  periodo: string;
  nota: string;
  frequencia: string;
}

const valoresDe = (r: RegistroAluno | null): Valores => ({
  status: r?.status ?? "",
  periodo: r?.periodoCursado ?? "",
  nota: r?.nota === null || r?.nota === undefined ? "" : String(r.nota).replace(".", ","),
  frequencia: r?.frequencia === null || r?.frequencia === undefined ? "" : String(r.frequencia),
});

const iguais = (a: Valores, b: Valores) =>
  a.status === b.status &&
  a.periodo.trim() === b.periodo.trim() &&
  a.nota.trim() === b.nota.trim() &&
  a.frequencia.trim() === b.frequencia.trim();

const comNota = (s: Valores["status"]) => s === "APROVADA" || s === "REPROVADA";

function validar(v: Valores): Partial<Record<"periodo" | "nota" | "frequencia", string>> {
  const erros: Partial<Record<"periodo" | "nota" | "frequencia", string>> = {};
  if (v.periodo.trim().length > 20) erros.periodo = "Use o formato 2024/1.";
  if (comNota(v.status)) {
    const nota = v.nota.trim().replace(",", ".");
    if (nota && (!/^\d+(\.\d+)?$/.test(nota) || Number(nota) > 100))
      erros.nota = "Use um número de 0 a 100.";
    const freq = v.frequencia.trim();
    if (freq && (!/^\d+$/.test(freq) || Number(freq) > 100))
      erros.frequencia = "Use um número inteiro de 0 a 100.";
  }
  return erros;
}

function MeuHistorico({
  d,
  aoRegistrar,
}: {
  d: DisciplinaComProgresso;
  aoRegistrar: (disciplinaId: string, registro: RegistroAluno | null, anunciar?: boolean) => void;
}) {
  const toast = useToast();
  const idTitulo = useId();
  const [v, setV] = useState<Valores>(() => valoresDe(d.registro));
  const [estado, setEstado] = useState<{
    tipo: "salvando" | "salvo" | "nao-salvo";
    hora?: string;
  } | null>(null);
  const [removendo, setRemovendo] = useState(false);
  const salvo = useRef<Valores>(valoresDe(d.registro));
  const atual = useRef(v);
  atual.current = v;
  const erros = validar(v);

  useEffect(() => {
    const novo = valoresDe(d.registro);
    if (iguais(atual.current, salvo.current)) setV(novo);
    salvo.current = novo;
  }, [d.registro]);

  const enviar = useCallback(
    async (valores: Valores, silencioso = false) => {
      if (!valores.status) return;
      if (Object.keys(validar(valores)).length) return;
      if (!silencioso) setEstado({ tipo: "salvando" });
      const anterior = d.registro?.status;
      const r = await salvarRegistroAction({
        disciplinaId: d.id,
        status: valores.status,
        periodoCursado: valores.periodo,
        nota: comNota(valores.status) ? valores.nota.trim().replace(",", ".") : "",
        frequencia: comNota(valores.status) ? valores.frequencia.trim() : "",
      });
      if (r.ok) {
        salvo.current = valores;
        aoRegistrar(d.id, r.registro, valores.status === "APROVADA" && anterior !== "APROVADA");
        if (!silencioso) setEstado({ tipo: "salvo", hora: hora() });
      } else if (!silencioso) {
        setEstado({ tipo: "nao-salvo" });
        toast.mostrar({ texto: r.erro, erro: true });
      }
    },
    [d.id, d.registro?.status, aoRegistrar, toast],
  );

  const enviarRef = useRef(enviar);
  enviarRef.current = enviar;
  useEffect(
    () => () => {
      if (!iguais(atual.current, salvo.current)) void enviarRef.current(atual.current, true);
    },
    [],
  );

  const aoSairDoCampo = () => {
    if (!iguais(v, salvo.current)) void enviar(v);
  };

  const remover = async () => {
    setRemovendo(true);
    const r = await removerRegistroAction(d.id);
    setRemovendo(false);
    if (!r.ok) {
      toast.mostrar({ texto: r.erro, erro: true });
      return;
    }
    const vazio = valoresDe(null);
    salvo.current = vazio;
    setV(vazio);
    setEstado(null);
    aoRegistrar(d.id, null);
    const anterior = r.anterior;
    toast.mostrar({
      texto: "Registro removido.",
      acao: anterior
        ? {
            rotulo: "Desfazer",
            aoClicar: () => {
              void salvarRegistroAction({
                disciplinaId: d.id,
                status: anterior.status as StatusRegistro,
                periodoCursado: anterior.periodoCursado ?? "",
                nota: anterior.nota === null ? "" : String(anterior.nota),
                frequencia: anterior.frequencia === null ? "" : String(anterior.frequencia),
              }).then((x) => {
                if (x.ok) aoRegistrar(d.id, x.registro);
                else toast.mostrar({ texto: x.erro, erro: true });
              });
            },
          }
        : undefined,
    });
  };

  const indicador = estado ? (
    <IndicadorSalvamento
      estado={estado.tipo}
      hora={estado.hora}
      aoTentarDeNovo={estado.tipo === "nao-salvo" ? () => void enviar(v) : undefined}
      aoDescartar={
        estado.tipo === "nao-salvo"
          ? () => {
              setV(salvo.current);
              setEstado(null);
            }
          : undefined
      }
    />
  ) : null;

  return (
    <section className="mz-secao" aria-labelledby={idTitulo}>
      <div className="mz-historico-cabecalho">
        <h3 id={idTitulo}>Meu histórico</h3>
        {indicador}
      </div>
      <Segmentado
        rotulo="Meu status"
        name={`status-${d.id}`}
        larguraTotal
        valor={v.status}
        aoMudar={(s) => {
          const novo = { ...v, status: s as StatusRegistro };
          setV(novo);
          void enviar(novo);
        }}
        opcoes={[
          { valor: "CURSANDO", rotulo: "Cursando" },
          { valor: "APROVADA", rotulo: "Aprovada" },
          { valor: "REPROVADA", rotulo: "Reprovada" },
        ]}
      />
      {v.status ? (
        <>
          <CampoTexto
            rotulo="Período cursado"
            ajuda="No formato 2024/1."
            valor={v.periodo}
            aoMudar={(x) => setV({ ...v, periodo: x })}
            onBlur={aoSairDoCampo}
            erro={erros.periodo}
            maxLength={20}
            autoComplete="off"
          />
          {comNota(v.status) ? (
            <div className="mz-campos-par">
              <CampoTexto
                rotulo="Nota (0 a 100)"
                tipo="numero"
                inputMode="decimal"
                valor={v.nota}
                aoMudar={(x) => setV({ ...v, nota: x })}
                onBlur={aoSairDoCampo}
                erro={erros.nota}
                opcional
              />
              <CampoTexto
                rotulo="Frequência (%)"
                tipo="numero"
                valor={v.frequencia}
                aoMudar={(x) => setV({ ...v, frequencia: x })}
                onBlur={aoSairDoCampo}
                erro={erros.frequencia}
                opcional
              />
            </div>
          ) : (
            <p className="mz-legenda">
              Nota e frequência aparecem quando o status é Aprovada ou Reprovada.
            </p>
          )}
        </>
      ) : (
        <p className="mz-legenda">
          Escolha o status para registrar esta disciplina no seu histórico.
        </p>
      )}
      {d.registro ? (
        <Botao
          variante="perigo-secundario"
          icone="trash-can"
          tamanho="compacto"
          onClick={remover}
          carregando={removendo}
        >
          Remover registro
        </Botao>
      ) : null}
    </section>
  );
}

function Ementa({ disciplinaId }: { disciplinaId: string }) {
  const [ementa, setEmenta] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    setEmenta(undefined);
    ementaAction(disciplinaId)
      .then((e) => vivo && setEmenta(e))
      .catch(() => vivo && setEmenta(null));
    return () => {
      vivo = false;
    };
  }, [disciplinaId]);
  return (
    <section className="mz-secao">
      <TituloSecao titulo="Ementa" nivel={3} />
      {ementa === undefined ? (
        <p className="mz-texto-secundario">Carregando a ementa.</p>
      ) : ementa ? (
        <p className="mz-texto-ementa">{ementa}</p>
      ) : (
        <p className="mz-texto-secundario">Não cadastrada pela coordenação.</p>
      )}
    </section>
  );
}

export function DetalheDisciplina({
  d,
  todas,
  relacoes,
  dados,
  painel,
  hrefDe,
  aoAbrir,
  aoRegistrar,
}: {
  d: DisciplinaComProgresso;
  todas: DisciplinaComProgresso[];
  relacoes: RelacaoMatriz[];
  dados: DadosDaFolha;
  painel?: boolean;
  hrefDe: (codigo: string) => string;
  aoAbrir: (codigo: string) => void;
  aoRegistrar: (disciplinaId: string, registro: RegistroAluno | null, anunciar?: boolean) => void;
}) {
  const vizinhos = relacoesDaDisciplina(d.id, todas, relacoes);
  const item = (x: DisciplinaComProgresso, tipo?: RelacaoMatriz["tipo"]): ItemRelacao => ({
    chave: x.id,
    codigo: x.codigo,
    nome: x.nome,
    cor: x.cor,
    status: statusDaDisciplina(x),
    relacao: tipo ? RELACAO_DO_TIPO[tipo] : undefined,
    href: hrefDe(x.codigo),
    aoClicar: () => aoAbrir(x.codigo),
  });
  const turmas = dados.turmas[d.codigo] ?? [];
  const equivalencias = dados.equivalencias[d.id] ?? [];

  return (
    <>
      <div className="mz-pilha" style={{ gap: 8 }}>
        <div className="mz-disc-etiquetas">
          <Etiqueta>{d.optativa ? "Optativa" : "Obrigatória"}</Etiqueta>
          <Selo status={statusDaDisciplina(d)} forma="preenchido" />
        </div>
        {d.porEquivalencia ? (
          <>
            <p className="mz-texto-secundario">{textoDoCumprimento(d.porEquivalencia)}</p>
            <p className="mz-legenda">
              Conta pela tabela de equivalências do curso; o histórico oficial é o da UFU.
            </p>
          </>
        ) : d.registro ? null : (
          <p className="mz-texto-secundario">
            Calculado pelos pré-requisitos{d.motivoBloqueio ? `. ${d.motivoBloqueio}.` : "."}
          </p>
        )}
        {d.requisitosPendentes.map((r) => (
          <p key={r} className="mz-texto-secundario">
            {r}
          </p>
        ))}
        {d.avisosEquivalencia.map((a) => (
          <p key={a.equivalenciaId} className="mz-legenda">
            {textoDoAviso(a)}
          </p>
        ))}
      </div>
      <MeuHistorico key={d.id} d={d} aoRegistrar={aoRegistrar} />
      <GrafoFoco
        antes={vizinhos.antes.map((x) => item(x.disciplina, x.tipo))}
        foco={{
          ...item(d),
          href: undefined,
          aoClicar: undefined,
          horas: d.cargaHoraria,
          meta: rotuloPeriodo(d),
        }}
        depois={vizinhos.depois.map((x) => item(x.disciplina, x.tipo))}
        semFoco={painel}
      />
      <section className="mz-secao">
        <TituloSecao
          titulo={dados.periodoTurmas ? `Turmas em ${dados.periodoTurmas}` : "Turmas"}
          nivel={3}
        />
        {turmas.length ? (
          <Lista rotulo="Turmas">
            {turmas.map((t) => (
              <LinhaLista
                key={t.ofertaId}
                titulo={`Turma ${t.turma}${t.como ? ` de ${t.como}` : ""} · ${t.horarios || "sem horário"}`}
                meta={
                  [t.sala, t.professor].filter(Boolean).join(" · ") ||
                  undefined
                }
                icone="calendar"
                chevron
                href={`/aluno/horarios?ver=todas&busca=${encodeURIComponent(t.como ?? d.codigo)}`}
              />
            ))}
          </Lista>
        ) : (
          <p className="mz-texto-secundario">
            {dados.periodoTurmas
              ? `Sem turma em ${dados.periodoTurmas}.`
              : "Nenhuma oferta publicada ainda."}
          </p>
        )}
      </section>
      {equivalencias.length ? (
        <section className="mz-secao">
          <TituloSecao titulo="Equivalências aprovadas" contagem={equivalencias.length} nivel={3} />
          <Lista rotulo="Equivalências aprovadas">
            {equivalencias.map((e) => (
              <LinhaLista
                key={e.id}
                titulo={`Aproveita cursando ${e.texto}`}
                icone="arrow-right-arrow-left"
                chevron
                href={`/aluno/equivalencias?equivalencia=${e.id}`}
              />
            ))}
          </Lista>
        </section>
      ) : null}
      <SecaoCarga d={d} />
      <Ementa disciplinaId={d.id} />
    </>
  );
}
