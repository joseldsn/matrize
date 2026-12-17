import { Role } from "@prisma/client";

import { ChipsDosFiltros } from "@/components/auditoria/chips-dos-filtros";
import { FiltrosAuditoria } from "@/components/auditoria/filtros-auditoria";
import { BotaoLink } from "@/components/ds/botao";
import { BuscaUrl } from "@/components/ds/filtros-url";
import { LinhaChips } from "@/components/ds/listas";
import { LinhaTempo } from "@/components/ds/linha-tempo";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { plural } from "@/lib/contagem";
import { diaLocal } from "@/lib/datas";
import { carregarLinhaTempo, carregarOpcoesFiltro, LIMITE_BUSCA, LIMITE_LINHA_TEMPO } from "@/modules/auditoria/consulta";

export const metadata = { title: "Auditoria geral" };

type Busca = { q?: string; tipo?: string; pessoa?: string; curso?: string; de?: string; ate?: string };

const BUSCA_ROTULO = "Buscar por ação, objeto, identificador, nome ou email de quem fez";
const BUSCA_EXEMPLO = "Ação, objeto, nome ou email";

export default async function AuditoriaAdminPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const sessao = await exigirRole(Role.ADMIN_GERAL);
  const sp = await searchParams;
  const filtros = { busca: sp.q?.trim(), tipo: sp.tipo, pessoa: sp.pessoa, curso: sp.curso, de: sp.de, ate: sp.ate };
  const [linha, opcoes] = await Promise.all([
    carregarLinhaTempo({ tipo: "tudo" }, filtros, { perfil: Role.ADMIN_GERAL, voce: sessao.user.id }),
    carregarOpcoesFiltro({ tipo: "tudo" }),
  ]);
  const filtrado = Boolean(filtros.busca || sp.tipo || sp.pessoa || sp.curso || sp.de || sp.ate);

  const contagem =
    linha.total > linha.mostrados
      ? `${plural(linha.total, "registro", "registros")}. Mostrando os ${LIMITE_LINHA_TEMPO} mais recentes.`
      : plural(linha.total, "registro", "registros");

  return (
    <>
      <BarraSuperior voltar="/admin" titulo="Auditoria geral">
        <BuscaUrl rotulo={BUSCA_ROTULO} placeholder={BUSCA_EXEMPLO} />
        <LinhaChips rolagem rotulo="Filtros">
          <FiltrosAuditoria opcoes={opcoes} modo="folha" />
          <ChipsDosFiltros caminho="/admin/auditoria" atuais={sp} opcoes={opcoes} hoje={diaLocal(new Date())} />
        </LinhaChips>
      </BarraSuperior>
      <CabecalhoPagina
        className="mz-so-desktop"
        titulo="Auditoria geral"
        contexto={`Ações em todo o sistema. Mostra as ${LIMITE_LINHA_TEMPO} mais recentes.`}
      />
      <div className="mz-conteudo mz-conteudo--filtros mz-so-desktop">
        <div className="mz-filtros" role="group" aria-label="Filtros">
          <BuscaUrl rotulo={BUSCA_ROTULO} placeholder={BUSCA_EXEMPLO} />
          <FiltrosAuditoria opcoes={opcoes} modo="linha" />
        </div>
      </div>
      <div className="mz-conteudo">
        <section className="mz-pilha mz-auditoria" aria-label="Ações registradas">
          <p className="mz-texto-secundario" aria-live="polite">
            {contagem}
          </p>
          {linha.grupos.length ? (
            <LinhaTempo grupos={linha.grupos} />
          ) : (
            <Vazio
              texto={filtrado ? "Nenhum registro com esses filtros." : "Nenhuma ação registrada ainda."}
              acoes={
                filtrado ? (
                  <BotaoLink variante="secundario" href="/admin/auditoria">
                    Limpar filtros
                  </BotaoLink>
                ) : null
              }
            />
          )}
          {linha.buscaLimitada ? (
            <p className="mz-texto-secundario">
              A busca por texto olhou os {LIMITE_BUSCA.toLocaleString("pt-BR")} registros mais recentes. Use o período para achar os mais antigos.
            </p>
          ) : null}
        </section>
      </div>
    </>
  );
}
