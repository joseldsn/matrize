import { Role } from "@prisma/client";

import { Selo } from "@/components/ds/base";
import { BotaoLink } from "@/components/ds/botao";
import { BotaoLupa, CampoLupa, ComLupa } from "@/components/ds/filtros-url";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { CelulaAcoes, Chip, LinhaChips, LinhaLista, Lista, Tabela } from "@/components/ds/listas";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { comPontos } from "@/lib/contagem";
import { dataCurta } from "@/lib/datas";
import { enderecoCom } from "@/lib/endereco";
import { cursosDaCoordenacao, listarMatrizesDaCoordenacao } from "@/modules/matrizes/consultas";
import {
  contarMatrizesPorStatus,
  dataDaMatriz,
  FILTROS_MATRIZ,
  lerFiltroMatriz,
  metaDaMatriz,
  ROTULO_FILTRO_MATRIZ,
  statusDoFiltroMatriz,
} from "@/modules/matrizes/lista";

import { AcoesMatriz } from "./acoes-matriz";
import { SELO_DA_MATRIZ } from "./selo";
import { FiltroCurso } from "./filtro-curso";
import { BotaoNovaMatriz } from "./nova-matriz";

export const dynamic = "force-dynamic";
export const metadata = { title: "Matrizes" };

const CAMINHO = "/coordenacao/matriz";

type Busca = { q?: string; status?: string; curso?: string };

export default async function MatrizesPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const sp = await searchParams;
  const filtro = lerFiltroMatriz(sp.status);
  const [todas, cursos] = await Promise.all([
    listarMatrizesDaCoordenacao(sessao.user.id, { busca: sp.q, cursoId: sp.curso }),
    cursosDaCoordenacao(sessao.user.id),
  ]);
  const contagem = contarMatrizesPorStatus(todas);
  const status = statusDoFiltroMatriz(filtro);
  const matrizes = status ? todas.filter((m) => m.status === status) : todas;
  const atuais = { q: sp.q, status: sp.status, curso: sp.curso };
  const hoje = new Date();
  const opcoesCurso = cursos.map((c) => ({ valor: c.id, rotulo: c.ativo ? c.nome : `${c.nome} (inativo)` }));
  const cursoFiltrado = cursos.find((c) => c.id === sp.curso);

  const filtrado = Boolean(sp.q || sp.curso || status);
  const vazio = sp.q
    ? `Nenhuma matriz com "${sp.q}".`
    : status
      ? `Nenhuma matriz ${ROTULO_FILTRO_MATRIZ[filtro].toLowerCase()}${cursoFiltrado ? ` em ${cursoFiltrado.nome}` : ""}.`
      : cursoFiltrado
        ? `Nenhuma matriz em ${cursoFiltrado.nome}.`
        : "Nenhuma matriz cadastrada.";

  return (
    <ComLupa>
      <BarraSuperior raiz titulo="Matrizes" acoes={<BotaoLupa rotulo="Buscar matriz" />} />
      <CabecalhoPagina className="mz-so-desktop" titulo="Matrizes" acoes={<BotaoNovaMatriz cabecalho />} />
      <div className="mz-conteudo mz-conteudo--filtros">
        <div className="mz-filtros">
          <CampoLupa rotulo="Buscar matriz por nome ou curso" placeholder="Nome da matriz ou curso" />
          <LinhaChips rolagem rotulo="Filtrar por status" chaveAtivo={filtro}>
            {FILTROS_MATRIZ.map((f) => (
              <Chip
                key={f}
                rotulo={ROTULO_FILTRO_MATRIZ[f]}
                contagem={contagem[f]}
                selecionado={f === filtro}
                href={enderecoCom(CAMINHO, atuais, { status: f === "todas" ? null : f })}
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
        {matrizes.length === 0 ? (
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
                  <BotaoLink href={`${CAMINHO}/nova`} icone="pencil">
                    Começar do zero
                  </BotaoLink>
                  <BotaoLink variante="secundario" href={`${CAMINHO}/importar`} icone="file-arrow-up">
                    Importar de PDF
                  </BotaoLink>
                </>
              )
            }
          />
        ) : (
          <>
            <div className="mz-so-celular">
              <Lista rotulo="Matrizes">
                {matrizes.map((m) => (
                  <LinhaLista
                    key={m.id}
                    titulo={m.nome}
                    meta={comPontos([m.cursoNome, String(m.anoInicio)])}
                    meta2={metaDaMatriz(m)}
                    href={`${CAMINHO}/${m.id}`}
                    menu={<AcoesMatriz matriz={{ id: m.id, nome: m.nome, status: m.status, qtdePeriodos: m.periodos }} />}
                  >
                    <span className="mz-fila">
                      <Selo status={SELO_DA_MATRIZ[m.status]} forma={m.status === "RASCUNHO" ? "preenchido" : "linha"} />
                      <span className="mz-texto-secundario">{dataDaMatriz(m, hoje)}</span>
                    </span>
                  </LinhaLista>
                ))}
              </Lista>
            </div>
            <div className="mz-so-desktop">
              <Tabela
                rotulo="Matrizes"
                colunas={[
                  { rotulo: "Nome" },
                  { rotulo: "Curso" },
                  { rotulo: "Ano", largura: 72, alinhar: "right" },
                  { rotulo: "Períodos", largura: 88, alinhar: "right" },
                  { rotulo: "Disciplinas", largura: 104, alinhar: "right" },
                  { rotulo: "Carga", largura: 96, alinhar: "right" },
                  { rotulo: "Status", largura: 128 },
                  { rotulo: "Alterada em", largura: 120 },
                  { rotulo: "Ações", oculto: true, largura: 64, alinhar: "right" },
                ]}
                linhas={matrizes.map((m) => ({
                  chave: m.id,
                  celulas: [
                    <Link key="nome" href={`${CAMINHO}/${m.id}`} className="mz-link mz-forte">
                      {m.nome}
                    </Link>,
                    m.cursoNome,
                    m.anoInicio,
                    m.periodos,
                    m.disciplinas,
                    `${m.horas.toLocaleString("pt-BR")} h`,
                    <Selo key="status" status={SELO_DA_MATRIZ[m.status]} />,
                    dataCurta(m.alteradaEm),
                    <CelulaAcoes key="acoes">
                      <AcoesMatriz matriz={{ id: m.id, nome: m.nome, status: m.status, qtdePeriodos: m.periodos }} />
                    </CelulaAcoes>,
                  ],
                }))}
              />
            </div>
          </>
        )}
      </div>
      <BotaoNovaMatriz />
    </ComLupa>
  );
}
