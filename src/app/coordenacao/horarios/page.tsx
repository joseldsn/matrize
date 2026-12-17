import { Role, type StatusPeriodo } from "@prisma/client";

import { Icone, Selo } from "@/components/ds/base";
import { BotaoLink } from "@/components/ds/botao";
import { BotaoLupa, CampoLupa, ComLupa } from "@/components/ds/filtros-url";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { CelulaAcoes, Chip, LinhaChips, LinhaLista, Lista, Tabela } from "@/components/ds/listas";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { plural } from "@/lib/contagem";
import { dataCurta } from "@/lib/datas";
import { enderecoCom } from "@/lib/endereco";
import { cursosDaCoordenacao } from "@/modules/matrizes/consultas";
import { listarPeriodosDaCoordenacao, type LinhaPeriodo } from "@/modules/periodos/consultas";
import {
  contarPeriodosPorStatus,
  dataDoPeriodo,
  FILTROS_PERIODO,
  lerFiltroPeriodo,
  ofertasDoPeriodo,
  ROTULO_FILTRO_PERIODO,
  statusDoFiltroPeriodo,
} from "@/modules/periodos/lista";

import { FiltroCurso } from "../matriz/filtro-curso";
import { AcoesPeriodo } from "./acoes-periodo";
import { BotaoNovoPeriodo } from "./novo-periodo";
import { SELO_DO_PERIODO } from "./selo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ofertas" };

const CAMINHO = "/coordenacao/horarios";

const VAZIO_DO_STATUS: Record<StatusPeriodo, string> = {
  RASCUNHO: "em rascunho",
  PUBLICADO: "publicada",
  ARQUIVADO: "arquivada",
};

type Busca = { q?: string; status?: string; curso?: string };

const conflitosDe = (p: LinhaPeriodo) => (p.status === "ARQUIVADO" ? 0 : p.conflitos);

function Conflitos({ n }: { n: number }) {
  return (
    <span className="mz-texto-conflito">
      <Icone nome="triangle-exclamation" tamanho={14} />
      {plural(n, "conflito", "conflitos")}
    </span>
  );
}

export default async function PeriodosPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const sp = await searchParams;
  const filtro = lerFiltroPeriodo(sp.status);
  const [todos, cursos] = await Promise.all([
    listarPeriodosDaCoordenacao(sessao.user.id, { busca: sp.q, cursoId: sp.curso }),
    cursosDaCoordenacao(sessao.user.id),
  ]);
  const contagem = contarPeriodosPorStatus(todos);
  const status = statusDoFiltroPeriodo(filtro);
  const periodos = status ? todos.filter((p) => p.status === status) : todos;
  const atuais = { q: sp.q, status: sp.status, curso: sp.curso };
  const hoje = new Date();
  const opcoesCurso = cursos.map((c) => ({ valor: c.id, rotulo: c.ativo ? c.nome : `${c.nome} (inativo)` }));
  const cursoFiltrado = cursos.find((c) => c.id === sp.curso);
  const ciclo = (p: LinhaPeriodo) => ({ id: p.id, nome: p.nome, status: p.status });

  const filtrado = Boolean(sp.q || sp.curso || status);
  const vazio = sp.q
    ? `Nenhuma oferta com "${sp.q}".`
    : status
      ? `Nenhuma oferta ${VAZIO_DO_STATUS[status]}${cursoFiltrado ? ` em ${cursoFiltrado.nome}` : ""}.`
      : cursoFiltrado
        ? `Nenhuma oferta em ${cursoFiltrado.nome}.`
        : "Nenhuma oferta cadastrada.";

  return (
    <ComLupa>
      <BarraSuperior raiz titulo="Ofertas" acoes={<BotaoLupa rotulo="Buscar oferta" />} />
      <CabecalhoPagina className="mz-so-desktop" titulo="Ofertas" acoes={<BotaoNovoPeriodo gatilho="cabecalho" />} />
      <div className="mz-conteudo mz-conteudo--filtros">
        <div className="mz-filtros">
          <CampoLupa rotulo="Buscar oferta por nome ou curso" placeholder="Nome da oferta ou curso" />
          <LinhaChips rolagem rotulo="Filtrar por status" chaveAtivo={filtro}>
            {FILTROS_PERIODO.map((f) => (
              <Chip
                key={f}
                rotulo={ROTULO_FILTRO_PERIODO[f]}
                contagem={contagem[f]}
                selecionado={f === filtro}
                href={enderecoCom(CAMINHO, atuais, { status: f === "todos" ? null : f })}
              />
            ))}
          </LinhaChips>
          {cursos.length > 1 ? (
            <>
              <div className="mz-so-celular">
                <FiltroCurso opcoes={opcoesCurso} modo="folha" />
              </div>
              <div className="mz-so-desktop mz-filtros-campo">
                <FiltroCurso opcoes={opcoesCurso} modo="linha" />
              </div>
            </>
          ) : null}
        </div>
      </div>
      <div className="mz-conteudo">
        {periodos.length === 0 ? (
          <Vazio
            texto={vazio}
            acoes={
              sp.q ? (
                <BotaoLink variante="secundario" href={enderecoCom(CAMINHO, atuais, { q: null })}>
                  Limpar busca
                </BotaoLink>
              ) : filtrado ? (
                <BotaoLink variante="secundario" href={enderecoCom(CAMINHO, atuais, { status: null, curso: null })}>
                  Ver todas
                </BotaoLink>
              ) : (
                <>
                  <BotaoLink href={`${CAMINHO}/novo`} icone="pencil">
                    Criar vazia
                  </BotaoLink>
                  <BotaoLink variante="secundario" href={`${CAMINHO}/importar`} icone="file-arrow-up">
                    Importar oferta de PDF
                  </BotaoLink>
                </>
              )
            }
          />
        ) : (
          <>
            <div className="mz-so-celular">
              <Lista rotulo="Ofertas">
                {periodos.map((p) => (
                  <LinhaLista
                    key={p.id}
                    titulo={p.nome}
                    meta={p.cursoNome}
                    meta2={
                      conflitosDe(p) ? (
                        <span className="mz-fila">
                          {ofertasDoPeriodo(p.ofertas)}
                          <Conflitos n={conflitosDe(p)} />
                        </span>
                      ) : (
                        ofertasDoPeriodo(p.ofertas)
                      )
                    }
                    href={`${CAMINHO}/${p.id}`}
                    menu={<AcoesPeriodo periodo={ciclo(p)} contexto={p.cursoNome} />}
                  >
                    <span className="mz-fila">
                      <Selo status={SELO_DO_PERIODO[p.status]} forma={p.status === "RASCUNHO" ? "preenchido" : "linha"} />
                      <span className="mz-texto-secundario">{dataDoPeriodo(p, hoje)}</span>
                    </span>
                  </LinhaLista>
                ))}
              </Lista>
            </div>
            <div className="mz-so-desktop">
              <Tabela
                rotulo="Ofertas"
                colunas={[
                  { rotulo: "Nome" },
                  { rotulo: "Curso" },
                  { rotulo: "Turmas (ativas)", largura: 140, alinhar: "right" },
                  { rotulo: "Conflitos", largura: 140 },
                  { rotulo: "Status", largura: 128 },
                  { rotulo: "Alterada em", largura: 120 },
                  { rotulo: "Ações", oculto: true, largura: 64, alinhar: "right" },
                ]}
                linhas={periodos.map((p) => ({
                  chave: p.id,
                  celulas: [
                    <Link key="nome" href={`${CAMINHO}/${p.id}`} className="mz-link mz-forte">
                      {p.nome}
                    </Link>,
                    p.cursoNome,
                    p.ofertas ? `${p.ofertas} (${p.ofertasAtivas})` : "0",
                    conflitosDe(p) ? <Conflitos key="c" n={conflitosDe(p)} /> : <span className="mz-texto-secundario">Nenhum</span>,
                    <Selo key="status" status={SELO_DO_PERIODO[p.status]} />,
                    dataCurta(p.alteradoEm),
                    <CelulaAcoes key="acoes">
                      <AcoesPeriodo periodo={ciclo(p)} contexto={p.cursoNome} />
                    </CelulaAcoes>,
                  ],
                }))}
              />
            </div>
          </>
        )}
      </div>
      <BotaoNovoPeriodo />
    </ComLupa>
  );
}
