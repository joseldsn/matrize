import { Role, type StatusPeriodo } from "@prisma/client";

import { SELO_DO_PERIODO } from "@/app/coordenacao/horarios/selo";
import { FiltroCurso } from "@/app/coordenacao/matriz/filtro-curso";
import { Icone, Selo } from "@/components/ds/base";
import { BotaoLink } from "@/components/ds/botao";
import { BuscaUrl } from "@/components/ds/filtros-url";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { Chip, LinhaChips, LinhaLista, Lista, Tabela } from "@/components/ds/listas";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { comPontos, plural } from "@/lib/contagem";
import { dataCurta } from "@/lib/datas";
import { enderecoCom } from "@/lib/endereco";
import { cursosDoFiltroAdmin } from "@/modules/matrizes/consultas";
import { opcoesDeCursoAdmin } from "@/modules/matrizes/lista";
import { listarPeriodosAdmin, type LinhaPeriodo } from "@/modules/periodos/consultas";
import {
  contarPeriodosPorStatus,
  dataDoPeriodo,
  FILTROS_PERIODO,
  lerFiltroPeriodo,
  ofertasDoPeriodo,
  ROTULO_FILTRO_PERIODO,
  statusDoFiltroPeriodo,
} from "@/modules/periodos/lista";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ofertas" };

const CAMINHO = "/admin/periodos";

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

export default async function PeriodosAdminPage({ searchParams }: { searchParams: Promise<Busca> }) {
  await exigirRole(Role.ADMIN_GERAL);
  const sp = await searchParams;
  const filtro = lerFiltroPeriodo(sp.status);
  const [todos, cursos] = await Promise.all([listarPeriodosAdmin({ busca: sp.q, cursoId: sp.curso }), cursosDoFiltroAdmin()]);
  const contagem = contarPeriodosPorStatus(todos);
  const status = statusDoFiltroPeriodo(filtro);
  const periodos = status ? todos.filter((p) => p.status === status) : todos;
  const atuais = { q: sp.q, status: sp.status, curso: sp.curso };
  const hoje = new Date();
  const opcoesCurso = opcoesDeCursoAdmin(cursos);
  const cursoFiltrado = cursos.find((c) => c.id === sp.curso);

  const filtrado = Boolean(sp.q || sp.curso || status);
  const vazio = sp.q
    ? `Nenhuma oferta com "${sp.q}".`
    : status
      ? `Nenhuma oferta ${VAZIO_DO_STATUS[status]}${cursoFiltrado ? ` em ${cursoFiltrado.nome}` : ""}.`
      : cursoFiltrado
        ? `Nenhuma oferta em ${cursoFiltrado.nome}.`
        : "Nenhuma oferta cadastrada.";
  const importar = (
    <BotaoLink variante="secundario" href="/admin/importar" icone="file-arrow-up">
      Importar relatórios
    </BotaoLink>
  );

  return (
    <>
      <BarraSuperior voltar="/admin" titulo="Ofertas" />
      <CabecalhoPagina className="mz-so-desktop" titulo="Ofertas" acoes={importar} />
      <div className="mz-conteudo mz-conteudo--filtros">
        <div className="mz-filtros">
          <BuscaUrl rotulo="Buscar oferta por nome ou curso" placeholder="Nome da oferta ou curso" />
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
                importar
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
                    meta={comPontos([p.universidadeSigla, p.cursoNome])}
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
                    chevron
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
                  { rotulo: "Universidade", largura: 120 },
                  { rotulo: "Turmas (ativas)", largura: 140, alinhar: "right" },
                  { rotulo: "Conflitos", largura: 140 },
                  { rotulo: "Status", largura: 128 },
                  { rotulo: "Alterada em", largura: 120 },
                ]}
                linhas={periodos.map((p) => ({
                  chave: p.id,
                  celulas: [
                    <Link key="nome" href={`${CAMINHO}/${p.id}`} className="mz-link mz-forte">
                      {p.nome}
                    </Link>,
                    p.cursoNome,
                    p.universidadeSigla,
                    p.ofertas ? `${p.ofertas} (${p.ofertasAtivas})` : "0",
                    conflitosDe(p) ? <Conflitos key="c" n={conflitosDe(p)} /> : <span className="mz-texto-secundario">Nenhum</span>,
                    <Selo key="status" status={SELO_DO_PERIODO[p.status]} />,
                    dataCurta(p.alteradoEm),
                  ],
                }))}
              />
            </div>
          </>
        )}
      </div>
    </>
  );
}
