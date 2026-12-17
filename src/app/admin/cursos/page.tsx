import { Role } from "@prisma/client";

import { Selo } from "@/components/ds/base";
import { BotaoLink } from "@/components/ds/botao";
import { BotaoFlutuante } from "@/components/ds/botao-flutuante";
import { BuscaUrl } from "@/components/ds/filtros-url";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { CelulaAcoes, Chip, LinhaChips, LinhaLista, Lista, Tabela } from "@/components/ds/listas";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Aviso, Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { comPontos } from "@/lib/contagem";
import { enderecoCom } from "@/lib/endereco";
import { lerStatusMasculino, listarCursosAdmin, type StatusMasculino } from "@/modules/admin/consultas";

import { AcoesCurso } from "./acoes-curso";
import { FiltroUniversidade } from "./filtros-cursos";

export const metadata = { title: "Cursos" };

const CAMINHO = "/admin/cursos";

type Busca = { q?: string; status?: string; universidade?: string };

export default async function CursosPage({ searchParams }: { searchParams: Promise<Busca> }) {
  await exigirRole(Role.ADMIN_GERAL);
  const sp = await searchParams;
  const status = lerStatusMasculino(sp.status);
  const { itens, contagem, universidades, total } = await listarCursosAdmin({ busca: sp.q, status, universidadeId: sp.universidade });
  const atuais = { q: sp.q, status: sp.status, universidade: sp.universidade };
  const haUniversidadeAtiva = universidades.some((u) => u.ativa);
  const opcoesUniversidade = universidades.map((u) => ({ valor: u.id, rotulo: `${u.sigla} · ${u.nome}` }));
  const universidadeFiltrada = universidades.find((u) => u.id === sp.universidade);

  const chip = (valor: StatusMasculino, rotulo: string) => (
    <Chip
      rotulo={rotulo}
      contagem={contagem[valor]}
      selecionado={status === valor}
      href={enderecoCom(CAMINHO, atuais, { status: valor === "todos" ? null : valor })}
    />
  );

  const qual = status === "ativos" ? " ativo" : status === "inativos" ? " inativo" : "";
  const onde = universidadeFiltrada ? ` em ${universidadeFiltrada.sigla}` : "";
  const vazio = sp.q ? `Nenhum curso com "${sp.q}"${onde}.` : total === 0 ? "Nenhum curso cadastrado." : `Nenhum curso${qual}${onde}.`;

  return (
    <>
      <BarraSuperior raiz titulo="Cursos" />
      <CabecalhoPagina
        className="mz-so-desktop"
        titulo="Cursos"
        acoes={
          haUniversidadeAtiva ? (
            <>
              <BotaoLink variante="secundario" href="/admin/importar" icone="file-arrow-up">
                Importar relatórios
              </BotaoLink>
              <BotaoLink href={`${CAMINHO}/novo`} icone="plus">
                Novo curso
              </BotaoLink>
            </>
          ) : null
        }
      />
      <div className="mz-conteudo mz-conteudo--filtros">
        {!haUniversidadeAtiva ? (
          <Aviso
            tom="atencao"
            texto="Cadastre ou ative uma universidade antes de criar cursos."
            acao={
              <Link href="/admin/universidades" className="mz-link-botao">
                Ir para Universidades
              </Link>
            }
          />
        ) : null}
        <div className="mz-filtros">
          <BuscaUrl rotulo="Buscar curso por nome, código ou universidade" placeholder="Curso, código ou universidade" />
          <LinhaChips rotulo="Filtrar por status">
            {chip("todos", "Todos")}
            {chip("ativos", "Ativos")}
            {chip("inativos", "Inativos")}
          </LinhaChips>
          <div className="mz-so-celular">
            <FiltroUniversidade opcoes={opcoesUniversidade} modo="folha" />
          </div>
          <div className="mz-so-desktop mz-filtros-campo">
            <FiltroUniversidade opcoes={opcoesUniversidade} modo="linha" />
          </div>
        </div>
      </div>
      <div className="mz-conteudo">
        {itens.length === 0 ? (
          <Vazio
            texto={vazio}
            acoes={
              sp.q || sp.universidade ? (
                <BotaoLink variante="secundario" href={enderecoCom(CAMINHO, atuais, { q: null, universidade: null })}>
                  Limpar filtros
                </BotaoLink>
              ) : null
            }
          />
        ) : (
          <>
            <div className="mz-so-celular">
              <Lista rotulo="Cursos">
                {itens.map((c) => (
                  <LinhaLista
                    key={c.id}
                    titulo={c.nome}
                    meta={comPontos([c.universidade.sigla, c.codigo, c.grau, c.turno, c.campus])}
                    selo={c.ativo ? "ativo" : "inativo"}
                    inativa={!c.ativo}
                    href={`${CAMINHO}/${c.id}`}
                    menu={<AcoesCurso id={c.id} nome={c.nome} ativo={c.ativo} />}
                  />
                ))}
              </Lista>
            </div>
            <div className="mz-so-desktop">
              <Tabela
                rotulo="Cursos"
                colunas={[
                  { rotulo: "Curso" },
                  { rotulo: "Universidade", largura: 120 },
                  { rotulo: "Código", largura: 120 },
                  { rotulo: "Grau", largura: 130 },
                  { rotulo: "Turno", largura: 110 },
                  { rotulo: "Campus", largura: 150 },
                  { rotulo: "Status", largura: 120 },
                  { rotulo: "Ações", oculto: true, largura: 64, alinhar: "right" },
                ]}
                linhas={itens.map((c) => ({
                  chave: c.id,
                  inativa: !c.ativo,
                  celulas: [
                    <Link key="nome" href={`${CAMINHO}/${c.id}`} className="mz-link mz-forte">
                      {c.nome}
                    </Link>,
                    c.universidade.sigla,
                    c.codigo ? <span className="mz-mono">{c.codigo}</span> : "Sem código",
                    c.grau ?? "Não informado",
                    c.turno ?? "Não informado",
                    c.campus ?? "Não informado",
                    <Selo key="status" status={c.ativo ? "ativo" : "inativo"} />,
                    <CelulaAcoes key="acoes">
                      <AcoesCurso id={c.id} nome={c.nome} ativo={c.ativo} />
                    </CelulaAcoes>,
                  ],
                }))}
              />
            </div>
          </>
        )}
      </div>
      {haUniversidadeAtiva ? <BotaoFlutuante rotulo="Novo curso" href={`${CAMINHO}/novo`} /> : null}
    </>
  );
}
