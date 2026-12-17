import { Role } from "@prisma/client";
import { Fragment } from "react";

import { Icone, Selo } from "@/components/ds/base";
import { BotaoLink } from "@/components/ds/botao";
import { BotaoFlutuante } from "@/components/ds/botao-flutuante";
import { BuscaUrl } from "@/components/ds/filtros-url";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { CelulaAcoes, Chip, LinhaChips, LinhaLista, Lista, Tabela } from "@/components/ds/listas";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { comPontos, plural } from "@/lib/contagem";
import { enderecoCom } from "@/lib/endereco";
import { lerStatusFeminino, listarUniversidadesAdmin, type StatusFeminino } from "@/modules/admin/consultas";

import { AcoesUniversidade } from "./acoes-universidade";

export const metadata = { title: "Universidades" };

const CAMINHO = "/admin/universidades";

export default async function UniversidadesPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await exigirRole(Role.ADMIN_GERAL);
  const sp = await searchParams;
  const status = lerStatusFeminino(sp.status);
  const { itens, contagem, total } = await listarUniversidadesAdmin({ busca: sp.q, status });
  const atuais = { q: sp.q, status: sp.status };

  const chip = (valor: StatusFeminino, rotulo: string) => (
    <Chip
      rotulo={rotulo}
      contagem={contagem[valor]}
      selecionado={status === valor}
      href={enderecoCom(CAMINHO, atuais, { status: valor === "todas" ? null : valor })}
    />
  );
  const local = (u: { cidade: string | null; estado: string | null }) => [u.cidade, u.estado].filter(Boolean).join(", ");
  const linkCursos = (u: { id: string; cursos: number }) => (
    <Link href={`/admin/cursos?universidade=${u.id}`} className="mz-link mz-link--seta">
      {plural(u.cursos, "curso", "cursos")}
      <Icone nome="chevron-right" tamanho={16} />
    </Link>
  );

  return (
    <>
      <BarraSuperior raiz titulo="Universidades" />
      <CabecalhoPagina
        className="mz-so-desktop"
        titulo="Universidades"
        acoes={
          <BotaoLink href={`${CAMINHO}/nova`} icone="plus">
            Nova universidade
          </BotaoLink>
        }
      />
      <div className="mz-conteudo mz-conteudo--filtros">
        <div className="mz-filtros">
          <BuscaUrl rotulo="Buscar universidade por nome, sigla ou cidade" placeholder="Nome, sigla ou cidade" />
          <LinhaChips rotulo="Filtrar por status">
            {chip("todas", "Todas")}
            {chip("ativas", "Ativas")}
            {chip("inativas", "Inativas")}
          </LinhaChips>
        </div>
      </div>
      <div className="mz-conteudo">
        {itens.length === 0 ? (
          <Vazio
            texto={
              sp.q
                ? `Nenhuma universidade com "${sp.q}".`
                : total === 0
                  ? "Nenhuma universidade cadastrada."
                  : status === "ativas"
                    ? "Nenhuma universidade ativa."
                    : "Nenhuma universidade inativa."
            }
            acoes={
              sp.q ? (
                <BotaoLink variante="secundario" href={enderecoCom(CAMINHO, atuais, { q: null })}>
                  Limpar busca
                </BotaoLink>
              ) : null
            }
          />
        ) : (
          <>
            <div className="mz-so-celular">
              <Lista rotulo="Universidades">
                {itens.map((u) => (
                  <Fragment key={u.id}>
                    <LinhaLista
                      titulo={u.sigla}
                      meta={comPontos([u.nome, local(u)])}
                      meta2={u.cursos === 0 ? "Nenhum curso" : undefined}
                      selo={u.ativa ? "ativa" : "inativa"}
                      inativa={!u.ativa}
                      href={`${CAMINHO}/${u.id}`}
                      menu={<AcoesUniversidade id={u.id} sigla={u.sigla} ativa={u.ativa} />}
                    />
                    {u.cursos > 0 ? <div className="mz-linha-extra">{linkCursos(u)}</div> : null}
                  </Fragment>
                ))}
              </Lista>
            </div>
            <div className="mz-so-desktop">
              <Tabela
                rotulo="Universidades"
                colunas={[
                  { rotulo: "Sigla", largura: 120 },
                  { rotulo: "Nome" },
                  { rotulo: "Cidade e UF", largura: 200 },
                  { rotulo: "Cursos", largura: 140 },
                  { rotulo: "Status", largura: 140 },
                  { rotulo: "Ações", oculto: true, largura: 64, alinhar: "right" },
                ]}
                linhas={itens.map((u) => ({
                  chave: u.id,
                  inativa: !u.ativa,
                  celulas: [
                    <Link key="sigla" href={`${CAMINHO}/${u.id}`} className="mz-link mz-forte">
                      {u.sigla}
                    </Link>,
                    u.nome,
                    local(u) || "Não informada",
                    u.cursos > 0 ? linkCursos(u) : "Nenhum curso",
                    <Selo key="status" status={u.ativa ? "ativa" : "inativa"} />,
                    <CelulaAcoes key="acoes">
                      <AcoesUniversidade id={u.id} sigla={u.sigla} ativa={u.ativa} />
                    </CelulaAcoes>,
                  ],
                }))}
              />
            </div>
          </>
        )}
      </div>
      <BotaoFlutuante rotulo="Nova universidade" href={`${CAMINHO}/nova`} />
    </>
  );
}
