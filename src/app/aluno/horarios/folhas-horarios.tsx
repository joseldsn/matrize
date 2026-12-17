"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";

import { Icone, Selo } from "@/components/ds/base";
import { BarraAcao, Botao, BotaoLink } from "@/components/ds/botao";
import { Folha } from "@/components/ds/camadas";
import { CampoSelecao } from "@/components/ds/campos";
import { CartaoOferta, ConflitoOferta } from "@/components/ds/cartoes";
import { Lista } from "@/components/ds/listas";
import { Aviso, Vazio } from "@/components/ds/retorno";
import type { CursoHorarios } from "@/modules/aluno/horarios";
import { alternativasDeTurma, noLugarDaOrigem } from "@/modules/aluno/ofertas";
import { temEquivalencia, type OndeMaisCursar } from "@/modules/aluno/onde-mais-cursar";
import { codigoCoberto, conflitoComSemana, formatarHorarios, type TurmaDaSemana } from "@/modules/aluno/semana";
import { DOCENTE_A_DEFINIR, saldoDeVagas } from "@/modules/ofertas/visao";

import { ControleFila } from "./fila-turma";
import { comoTurma, type OfertaAluno } from "./modelo";
import { ConteudoOndeMaisCursar, tituloOndeMaisCursar, type TurmaOferta } from "./onde-mais-cursar";
import type { useSemana } from "./use-semana";

type AcoesSemana = ReturnType<typeof useSemana>;

export type EstadoFolhaSemana =
  | { tipo: "turma"; ofertaId: string }
  | { tipo: "trocar"; ofertaId: string }
  | { tipo: "onde"; ofertaId: string };

function Dados({ t }: { t: TurmaDaSemana }) {
  const linhas: Array<[string, string | null]> = [
    ["Horários", formatarHorarios(t.horarios)],
    ["Sala", t.sala],
    ["Professor(a)", t.professor || "A definir"],
    ["Modalidade", t.modalidade],
    ["Saldo de vagas", saldoDeVagas(t.vagas, t.vagasOcupadas)?.texto ?? null],
  ];
  return (
    <dl className="mz-turma-folha-dados">
      {linhas
        .filter(([, v]) => v)
        .map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt>{rotulo}</dt>
            <dd className={rotulo === "Horários" ? "mz-mono" : undefined}>{valor}</dd>
          </div>
        ))}
    </dl>
  );
}

export function FolhaSemana({
  estado,
  aoMudar,
  turmas,
  ofertas,
  lugarDe,
  periodoNome,
  naMatriz,
  acoes,
  ondeMaisCursarDe,
}: {
  estado: EstadoFolhaSemana | null;
  aoMudar: (e: EstadoFolhaSemana | null) => void;
  turmas: TurmaDaSemana[];
  ofertas: OfertaAluno[];
  lugarDe: Readonly<Record<string, string>>;
  periodoNome: string;
  naMatriz: (codigo: string) => boolean;
  acoes: AcoesSemana;
  ondeMaisCursarDe: (t: TurmaDaSemana) => OndeMaisCursar<TurmaOferta> | null;
}) {
  // Guarda o último conteúdo da folha para ela não piscar vazia enquanto fecha.
  const [ultimo, setUltimo] = useState(estado);
  useEffect(() => {
    if (estado) setUltimo(estado);
  }, [estado]);
  const atual = estado ?? ultimo;

  const turma = atual ? turmas.find((t) => t.ofertaId === atual.ofertaId) : undefined;
  const turmasOfertas = useMemo(() => ofertas.map((o) => noLugarDaOrigem(comoTurma(o), lugarDe)), [ofertas, lugarDe]);
  const porId = useMemo(() => new Map(ofertas.map((o) => [o.id, o])), [ofertas]);
  const alternativas = (t: TurmaDaSemana) => alternativasDeTurma(t, turmasOfertas, turmas);
  const comEquivalencia = (t: TurmaDaSemana) => {
    const r = ondeMaisCursarDe(t);
    return Boolean(t.equivalente) || Boolean(r && temEquivalencia(r));
  };
  useEffect(() => {
    if (estado && !turmas.some((t) => t.ofertaId === estado.ofertaId)) aoMudar(null);
  }, [estado, turmas, aoMudar]);

  let titulo = "";
  let subtitulo: string | undefined;
  let aoVoltar: (() => void) | undefined;
  let corpo: ReactNode = null;

  if (atual?.tipo === "trocar" && turma) {
    const lista = alternativas(turma);
    const codigo = turma.equivalente ? turma.equivalente.origem.codigo : turma.codigo;
    titulo = `Trocar turma de ${codigo}`;
    subtitulo = `Hoje: ${turma.equivalente ? `${turma.codigo}, turma ${turma.turma}` : `Turma ${turma.turma}`} · ${formatarHorarios(turma.horarios)}`;
    aoVoltar = () => aoMudar({ tipo: "turma", ofertaId: turma.ofertaId });
    corpo = lista.length ? (
      <Lista rotulo={turma.equivalente ? `Turmas de ${codigo}` : `Outras turmas de ${codigo}`}>
        {lista.map(({ oferta, conflito }) => {
          const o = porId.get(oferta.id)!;
          return (
            <CartaoOferta
              key={o.id}
              codigo={o.disciplina.codigo}
              turma={o.turma}
              nome={o.disciplina.nome}
              cor={o.disciplina.cor}
              horarios={formatarHorarios(o.horarios)}
              sala={o.sala}
              docente={o.professor || DOCENTE_A_DEFINIR}
              modalidade={o.modalidade}
              conflito={conflito}
              acao={
                <Botao
                  variante="secundario"
                  tamanho="compacto"
                  icone="arrow-right-arrow-left"
                  carregando={acoes.pendentes.has(o.id)}
                  aria-label={`Trocar para a turma ${o.turma} de ${o.disciplina.codigo}`}
                  onClick={async () => {
                    const trocou = await acoes.trocar({
                      vinculoId: turma.vinculoId,
                      ofertaId: o.id,
                      texto: `Trocada para a turma ${o.turma}.`,
                    });
                    if (trocou) aoMudar(null);
                  }}
                >
                  Trocar
                </Botao>
              }
            />
          );
        })}
      </Lista>
    ) : (
      <Vazio texto={`Não há ${turma.equivalente ? "turma" : "outra turma"} de ${codigo} em ${periodoNome}.`} />
    );
  } else if (atual?.tipo === "onde" && turma) {
    const r = ondeMaisCursarDe(turma);
    titulo = tituloOndeMaisCursar(turma);
    aoVoltar = () => aoMudar({ tipo: "turma", ofertaId: turma.ofertaId });
    corpo = r ? (
      <ConteudoOndeMaisCursar
        key={turma.disciplinaId}
        turma={turma}
        r={r}
        periodoNome={periodoNome}
        porId={porId}
        acoes={acoes}
        aoTrocar={() => aoMudar(null)}
        idBase="folha-onde"
      />
    ) : null;
  } else if (atual?.tipo === "turma" && turma) {
    const choques = turma.disponivel ? conflitoComSemana(turma, turmas.filter((t) => t.ofertaId !== turma.ofertaId)) : null;
    const podeTrocar = turma.disponivel && alternativas(turma).length > 0;
    const ondeMais = Boolean(choques) && comEquivalencia(turma);
    titulo = turma.nome;
    subtitulo = `${turma.codigo} · Turma ${turma.turma}`;
    corpo = (
      <div className="mz-pilha">
        {!turma.disponivel ? <Aviso tom="atencao" titulo="Turma indisponível" texto={turma.motivoIndisponivel} /> : null}
        {turma.bloqueada ? (
          <p className="mz-selo-linha-texto">
            <Selo status="bloqueada" forma="preenchido" />
            <span className="mz-texto-secundario">Falta pré-requisito na sua matriz. O sistema só avisa.</span>
          </p>
        ) : null}
        {turma.requisitosPendentes.map((r) => (
          <p key={r} className="mz-texto-secundario">
            {r} O sistema só avisa.
          </p>
        ))}
        {turma.equivalente ? (
          <p className="mz-texto-secundario">
            Equivale a {turma.equivalente.origem.codigo} {turma.equivalente.origem.nome}. Turma de {turma.equivalente.curso}.
          </p>
        ) : null}
        {choques ? <ConflitoOferta conflito={choques} /> : null}
        <Dados t={turma} />
        <ControleFila ofertaId={turma.ofertaId} codigo={turma.codigo} turma={turma.turma} />
        <div className="mz-acoes-coluna">
          {ondeMais ? (
            <Botao variante="secundario" icone="route" onClick={() => aoMudar({ tipo: "onde", ofertaId: turma.ofertaId })}>
              Onde mais cursar
            </Botao>
          ) : null}
          {podeTrocar && !ondeMais ? (
            <Botao
              variante="secundario"
              icone="arrow-right-arrow-left"
              onClick={() => aoMudar({ tipo: "trocar", ofertaId: turma.ofertaId })}
            >
              {turma.equivalente ? `Voltar para ${turma.equivalente.origem.codigo}` : "Trocar turma"}
            </Botao>
          ) : null}
          {naMatriz(codigoCoberto(turma)) ? (
            <BotaoLink
              variante="secundario"
              icone="book-open"
              href={`/aluno/matriz?disciplina=${encodeURIComponent(codigoCoberto(turma))}`}
            >
              Ver disciplina
            </BotaoLink>
          ) : null}
          <Botao
            variante="perigo-secundario"
            icone="trash-can"
            carregando={acoes.pendentes.has(turma.ofertaId)}
            onClick={async () => {
              if (await acoes.remover(turma.ofertaId, turma.vinculoId)) aoMudar(null);
            }}
          >
            Remover da semana
          </Botao>
        </div>
      </div>
    );
  }

  return (
    <Folha
      aberta={estado !== null && Boolean(turma)}
      aoFechar={() => aoMudar(null)}
      titulo={titulo}
      subtitulo={subtitulo}
      aoVoltar={aoVoltar}
      altura="auto"
    >
      {corpo}
    </Folha>
  );
}

export function FolhaContexto({
  aberta,
  aoFechar,
  soPublicados,
  cursos,
  cursoId,
  periodoId,
  aoAplicar,
}: {
  aberta: boolean;
  aoFechar: () => void;
  soPublicados: boolean;
  cursos: CursoHorarios[];
  cursoId: string | null;
  periodoId: string | null;
  aoAplicar: (curso: string, periodo: string | null) => void;
}) {
  const [curso, setCurso] = useState(cursoId ?? "");
  const [periodo, setPeriodo] = useState(periodoId ?? "");
  useEffect(() => {
    if (!aberta) return;
    setCurso(cursoId ?? "");
    setPeriodo(periodoId ?? "");
  }, [aberta, cursoId, periodoId]);

  const escolhido = cursos.find((c) => c.id === curso);
  const publicados = escolhido?.periodos.filter((p) => p.status === "PUBLICADO") ?? [];
  const arquivados = soPublicados ? [] : (escolhido?.periodos.filter((p) => p.status === "ARQUIVADO") ?? []);
  const grupos = [
    ...(publicados.length ? [{ rotulo: "Publicadas", opcoes: publicados.map((p) => ({ valor: p.id, rotulo: p.nome })) }] : []),
    ...(arquivados.length ? [{ rotulo: "Arquivadas, só consulta", opcoes: arquivados.map((p) => ({ valor: p.id, rotulo: p.nome })) }] : []),
  ];
  const semPeriodo = publicados.length + arquivados.length === 0;

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Oferta e curso"
      altura="auto"
      rodape={
        <BarraAcao>
          <Botao variante="primario" desabilitado={!curso} onClick={() => aoAplicar(curso, periodo || null)}>
            Ver horários
          </Botao>
        </BarraAcao>
      }
    >
      <div className="mz-pilha">
        <CampoSelecao
          rotulo="Curso"
          opcoes={cursos.map((c) => ({ valor: c.id, rotulo: c.rotulo }))}
          valor={curso}
          aoMudar={(v) => {
            setCurso(v);
            const novo = cursos.find((c) => c.id === v);
            setPeriodo(novo?.periodos.find((p) => p.status === "PUBLICADO")?.id ?? "");
          }}
          placeholder="Selecione"
        />
        <CampoSelecao
          rotulo="Oferta"
          opcoes={!soPublicados && !semPeriodo ? [{ valor: "todos", rotulo: "Todas as ofertas, só consulta" }] : []}
          grupos={grupos}
          valor={periodo}
          aoMudar={setPeriodo}
          placeholder={semPeriodo ? "Nenhuma oferta publicada" : publicados.length ? null : "Selecione"}
          ajuda={soPublicados ? "Minha semana usa só ofertas publicadas." : undefined}
          bloqueado={!curso ? "Escolha o curso antes." : undefined}
        />
      </div>
    </Folha>
  );
}

const LEGENDA_SEMANA: Array<{ icone: ReactNode; texto: string; tom?: string }> = [
  {
    icone: <Icone nome="triangle-exclamation" tamanho={16} />,
    texto: "Conflito: a turma choca com outra da sua semana.",
    tom: "mz-tom-perigo",
  },
  {
    icone: <Icone nome="lock" tamanho={16} />,
    texto: "Bloqueada: falta pré-requisito na sua matriz. O sistema só avisa.",
    tom: "mz-tom-neutro",
  },
  { icone: <span className="mz-dia-ponto" />, texto: "Ponto abaixo do dia: dia com aula." },
  { icone: <Selo status="na-sua-semana" />, texto: "A turma já está na sua semana." },
  {
    icone: <Icone nome="eye" tamanho={16} />,
    texto: "Prévia: no desktop, apontar para Adicionar, Trocar ou Remover mostra a semana como ficaria.",
    tom: "mz-tom-acento",
  },
];

export function FolhaLegendaHorarios({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  return (
    <Folha aberta={aberta} aoFechar={aoFechar} titulo="Legenda" altura="auto">
      <ul className="mz-legenda-horarios">
        {LEGENDA_SEMANA.map((l) => (
          <li key={l.texto}>
            <span className={`mz-legenda-horarios-icone ${l.tom ?? ""}`}>{l.icone}</span>
            <span>{l.texto}</span>
          </li>
        ))}
      </ul>
    </Folha>
  );
}
