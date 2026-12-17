import { Role } from "@prisma/client";

import { ChipsDosFiltros } from "@/components/auditoria/chips-dos-filtros";
import { FiltrosAuditoria } from "@/components/auditoria/filtros-auditoria";
import { BotaoLink } from "@/components/ds/botao";
import { LinhaTempo } from "@/components/ds/linha-tempo";
import { LinhaChips } from "@/components/ds/listas";
import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { Vazio } from "@/components/ds/retorno";
import { exigirRole } from "@/lib/auth/session";
import { listaPorExtenso, plural } from "@/lib/contagem";
import { diaLocal } from "@/lib/datas";
import { carregarLinhaTempo, carregarOpcoesFiltro, LIMITE_LINHA_TEMPO } from "@/modules/auditoria/consulta";
import { cursosDaConta } from "@/modules/coordenacao/consultas";

export const dynamic = "force-dynamic";
export const metadata = { title: "Auditoria do curso" };

const CAMINHO = "/coordenacao/auditoria";

type Busca = { tipo?: string; pessoa?: string; curso?: string; de?: string; ate?: string };

export default async function AuditoriaCursoPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const sessao = await exigirRole(Role.COORDENACAO);
  const sp = await searchParams;
  const cursos = await cursosDaConta(sessao.user.id);
  const variosCursos = cursos.length > 1;
  const escopo = { tipo: "cursos" as const, cursoIds: cursos.map((c) => c.id) };
  const atuais = { tipo: sp.tipo, pessoa: sp.pessoa, curso: variosCursos ? sp.curso : undefined, de: sp.de, ate: sp.ate };
  const [linha, opcoesFiltro] = await Promise.all([
    carregarLinhaTempo(escopo, atuais, { perfil: Role.COORDENACAO, voce: sessao.user.id }),
    carregarOpcoesFiltro(escopo),
  ]);
  const opcoes = {
    tipos: opcoesFiltro.tipos,
    pessoas: opcoesFiltro.pessoas,
    cursos: variosCursos
      ? opcoesFiltro.cursos.map((o) => ({ valor: o.valor, rotulo: cursos.find((c) => c.id === o.valor)?.nome ?? o.rotulo }))
      : undefined,
  };
  const filtrado = Object.values(atuais).some(Boolean);
  const nomes = cursos.map((c) => c.nome);
  const contexto = `Ações ${nomes.length === 1 ? "no curso" : "nos cursos"} ${listaPorExtenso(nomes)}. Mostra as ${LIMITE_LINHA_TEMPO} mais recentes.`;

  if (cursos.length === 0) {
    return (
      <>
        <BarraSuperior voltar="/coordenacao" titulo="Auditoria do curso" />
        <CabecalhoPagina className="mz-so-desktop" titulo="Auditoria" />
        <div className="mz-conteudo">
          <Vazio
            texto="Sua conta ainda não coordena nenhum curso."
            detalhe="A auditoria mostra as ações nos cursos que você coordena. Peça o vínculo à administração."
          />
        </div>
      </>
    );
  }

  return (
    <>
      <BarraSuperior voltar="/coordenacao" titulo="Auditoria do curso">
        <LinhaChips rolagem rotulo="Filtros">
          <FiltrosAuditoria opcoes={opcoes} modo="folha" />
          <ChipsDosFiltros caminho={CAMINHO} atuais={atuais} opcoes={opcoes} hoje={diaLocal(new Date())} />
        </LinhaChips>
      </BarraSuperior>
      <CabecalhoPagina className="mz-so-desktop" titulo="Auditoria" contexto={contexto} />
      <div className="mz-conteudo mz-conteudo--filtros mz-so-desktop">
        <div className="mz-filtros" role="group" aria-label="Filtros">
          <FiltrosAuditoria opcoes={opcoes} modo="linha" />
        </div>
      </div>
      <div className="mz-conteudo">
        <section className="mz-pilha mz-auditoria" aria-label="Ações registradas">
          <div className="mz-contagem">
            <p className="mz-texto-secundario" aria-live="polite">
              {plural(linha.total, "ação registrada", "ações registradas")}
            </p>
            <p className="mz-legenda mz-so-celular">Mostra as {LIMITE_LINHA_TEMPO} ações mais recentes dos cursos da conta.</p>
          </div>
          {linha.grupos.length ? (
            <LinhaTempo grupos={linha.grupos} />
          ) : (
            <Vazio
              texto={filtrado ? "Nenhuma ação com esses filtros." : "Nenhuma ação registrada ainda."}
              detalhe={filtrado ? undefined : "As ações que mudam matrizes, ofertas, turmas e equivalências do curso aparecem aqui."}
              acoes={
                filtrado ? (
                  <BotaoLink variante="secundario" href={CAMINHO}>
                    Limpar filtros
                  </BotaoLink>
                ) : null
              }
            />
          )}
        </section>
      </div>
    </>
  );
}
