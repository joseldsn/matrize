import { Role } from "@prisma/client";

import { Agenda } from "@/components/ds/agenda";
import { Lista, LinhaLista } from "@/components/ds/listas";
import { AcessoRapido, CabecalhoPagina, TituloSecao } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { ProgressoCurso } from "@/components/ds/curso";
import { Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { situacaoDasEquivalentes } from "@/lib/equivalencia-cumprida";
import {
  carregarContaAluno,
  carregarDadosDaMatriz,
  listarOfertasParaAluno,
  periodoPublicadoMaisRecente,
  periodosArquivados,
  resolverMatrizDoAluno,
} from "@/modules/aluno/consultas";
import { derivarMatrizDoAluno } from "@/modules/aluno/matriz-derivacao";
import { primeiroNome } from "@/modules/aluno/perfil";
import { cursandoComPeriodoEncerrado, proximosPassos } from "@/modules/aluno/proximos-passos";
import { DIA_LONGO, aulasDoDia, diaDeHojeNoFuso, montarSemana } from "@/modules/aluno/semana";
import { filasDoAluno } from "@/modules/fila-espera/consultas";
import { paraFilaDoInicio } from "@/modules/fila-espera/inicio";
import { carregarSemanaDoAluno } from "@/modules/planejamentos/service";
import { plural } from "@/lib/contagem";

import { FilasDoInicio } from "./filas-do-inicio";
import { PrimeirosPassosAluno } from "./primeiros-passos/tela";

export const dynamic = "force-dynamic";
export const metadata = { title: "Início" };

export default async function InicioAlunoPage() {
  const sessao = await exigirRole(Role.ALUNO);
  const conta = await carregarContaAluno(sessao.user.id);
  const nome = primeiroNome(conta?.nome ?? sessao.user.nome);

  if (!conta?.curso || !conta.primeirosPassosEm) {
    return (
      <PrimeirosPassosAluno
        modo="inicio"
        usuarioId={sessao.user.id}
        nome={nome}
        curso={conta?.curso ?? null}
        aberto={!conta?.primeirosPassosEm}
      />
    );
  }

  const curso = conta.curso;
  const [resolucao, periodo, arquivados] = await Promise.all([
    resolverMatrizDoAluno(sessao.user.id),
    periodoPublicadoMaisRecente(curso.id),
    periodosArquivados(curso.id),
  ]);
  const matriz = resolucao.tipo === "ok" ? resolucao.matriz : null;
  const [dados, semanaDoPeriodo, ofertas, filas] = await Promise.all([
    matriz ? carregarDadosDaMatriz(matriz.id, sessao.user.id) : null,
    periodo ? carregarSemanaDoAluno(sessao.user.id, periodo.id) : null,
    periodo ? listarOfertasParaAluno({ cursoId: curso.id, periodoId: periodo.id }) : [],
    filasDoAluno(sessao.user.id),
  ]);

  const derivado =
    dados && matriz ? derivarMatrizDoAluno(dados.disciplinas, dados.relacoes, dados.registros, matriz.campos, dados.equivalencias) : null;
  const semana = semanaDoPeriodo ? montarSemana(semanaDoPeriodo.turmas) : null;
  const valeComo = derivado && dados ? situacaoDasEquivalentes(derivado.disciplinas, dados.equivalencias.lista) : {};
  const comOferta = new Set(
    ofertas.flatMap((o) => [o.disciplina.codigo, ...(valeComo[o.disciplina.codigo]?.origem.map((x) => x.codigo) ?? [])]),
  );
  const passos = proximosPassos({
    temMatriz: Boolean(matriz),
    registros: dados ? Object.keys(dados.registros).length + Object.keys(dados.equivalencias.registros).length : 0,
    periodo: periodo ? { id: periodo.id, nome: periodo.nome } : null,
    turmasNaSemana: semana?.turmas.length ?? 0,
    conflitos: semana?.conflitos.length ?? 0,
    cursandoParaRegistrar: dados ? cursandoComPeriodoEncerrado(Object.values(dados.registros), arquivados) : 0,
    podeCursarComOferta: derivado
      ? derivado.disciplinas.filter((d) => d.progresso === "LIBERADA" && !d.optativa && comOferta.has(d.codigo)).length
      : 0,
  });
  const hoje = semana ? aulasDoDia(semana, diaDeHojeNoFuso(new Date())) : null;
  const conflitos = semana?.conflitos.length ?? 0;
  const contexto = matriz ? `Matriz ${matriz.nome}` : null;

  return (
    <>
      <BarraSuperior raiz marca titulo={`Olá, ${nome}`} subtitulo={curso.nome}>
        {contexto ? <p className="mz-texto-secundario">{contexto}</p> : null}
      </BarraSuperior>
      <CabecalhoPagina
        className="mz-so-desktop"
        titulo={`Olá, ${nome}`}
        contexto={[curso.nome, contexto].filter(Boolean).join(" · ")}
      />
      <div className="mz-conteudo">
        <div className="mz-al1">
          <div className="mz-al1-esquerda">
            <div className="mz-al1-acesso">
              <AcessoRapido
                itens={[
                  { rotulo: "Ver matriz", icone: "table-cells-large", href: "/aluno/matriz" },
                  {
                    rotulo: "Minha semana",
                    icone: "calendar-days",
                    href: "/aluno/planejador",
                    meta: conflitos ? plural(conflitos, "conflito", "conflitos") : undefined,
                  },
                  { rotulo: "Importar histórico", icone: "upload", href: "/aluno/matriz/importar" },
                  { rotulo: "Equivalências", icone: "arrow-right-arrow-left", href: "/aluno/equivalencias" },
                ]}
              />
            </div>
            <section className="mz-secao mz-al1-progresso" aria-labelledby="seu-progresso">
              <TituloSecao
                titulo="Seu progresso"
                id="seu-progresso"
                acao={matriz ? { rotulo: "Ver matriz", href: "/aluno/matriz" } : undefined}
              />
              {derivado ? (
                <ProgressoCurso
                  variante="completo"
                  progresso={derivado.resumo}
                  podeCursar={derivado.resumo.obrigatorias.podeCursar}
                  hrefPodeCursar="/aluno/matriz?status=pode-cursar"
                />
              ) : (
                <Vazio texto="Nenhuma matriz publicada. Peça à coordenação do seu curso." />
              )}
            </section>
          </div>
          <div className="mz-al1-direita">
            <section className="mz-secao mz-al1-passos" aria-labelledby="proximos-passos">
              <TituloSecao titulo="Próximos passos" id="proximos-passos" />
              <p className="mz-texto-secundario">
                Planeje a matrícula com os horários publicados pela coordenação; a matrícula continua no portal da UFU.
              </p>
              {passos.length ? (
                <Lista rotulo="Próximos passos">
                  {passos.map((p) => (
                    <LinhaLista
                      key={p.chave}
                      titulo={p.texto}
                      meta={p.meta}
                      icone={p.icone}
                      tom={p.tom}
                      href={p.href}
                      chevron
                    />
                  ))}
                </Lista>
              ) : (
                <p className="mz-texto-secundario">Nada pendente por agora.</p>
              )}
            </section>
            {hoje ? (
              <section className="mz-secao mz-al1-hoje" aria-labelledby="hoje">
                <TituloSecao
                  titulo={hoje.hoje ? `Hoje, ${DIA_LONGO[hoje.dia].toLowerCase()}` : `Próxima aula: ${DIA_LONGO[hoje.dia].toLowerCase()}`}
                  id="hoje"
                  acao={{ rotulo: "Ver semana", href: "/aluno/planejador" }}
                />
                <Agenda
                  modo="lista"
                  rotulo={hoje.hoje ? "Aulas de hoje" : `Aulas de ${DIA_LONGO[hoje.dia].toLowerCase()}`}
                  blocos={hoje.blocos.map((b) => ({
                    chave: b.chave,
                    dia: b.dia,
                    inicio: b.inicio,
                    fim: b.fim,
                    codigo: b.codigo,
                    nome: b.nome,
                    turma: b.turma,
                    sala: b.sala,
                    cor: b.cor,
                    conflito: b.conflito,
                  }))}
                />
              </section>
            ) : null}
            {filas.length ? (
              <section className="mz-secao" aria-labelledby="filas-de-espera">
                <TituloSecao titulo="Filas de espera" id="filas-de-espera" />
                <FilasDoInicio filas={filas.map(paraFilaDoInicio)} idTitulo="filas-de-espera" />
              </section>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}
