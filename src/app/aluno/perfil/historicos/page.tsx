import { Role } from "@prisma/client";

import { LinhaLista, Lista } from "@/components/ds/listas";
import { CabecalhoPagina, TituloSecao } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";
import { plural } from "@/lib/contagem";
import { historicosGuardados, previaPendente } from "@/modules/historico-importacao/historicos";
import { ROTULO_STATUS_HISTORICO, textoForaDaMatriz } from "@/modules/historico-importacao/ufu/plano";

import { ImportarHistoricos } from "./importar-historicos";

export const dynamic = "force-dynamic";
export const metadata = { title: "Históricos da UFU" };

export default async function HistoricosAlunoPage() {
  const sessao = await exigirRole(Role.ALUNO);
  const [previa, guardados] = await Promise.all([previaPendente(sessao.user.id), historicosGuardados(sessao.user.id)]);
  const contexto = guardados ? `Importados em ${guardados.aplicadaEm}` : undefined;
  return (
    <>
      <BarraSuperior voltar="/aluno/perfil" titulo="Históricos da UFU" subtitulo={contexto} />
      <CabecalhoPagina
        className="mz-so-desktop"
        trilha={[{ rotulo: "Perfil", href: "/aluno/perfil" }, { rotulo: "Históricos da UFU" }]}
        titulo="Históricos da UFU"
        contexto={contexto}
      />
      <div className="mz-conteudo mz-conteudo--estreito">
        <p className="mz-texto">
          Envie o Histórico Validável mais recente; o Visual é opcional. O que mudou entra no seu histórico, e o que você já
          tem e os documentos não citam fica como está.
        </p>
        <ImportarHistoricos previaInicial={previa} guardados={Boolean(guardados)} depois="perfil" />
        {guardados?.foraDaMatriz.length ? (
          <section className="mz-secao" aria-labelledby="fora-da-matriz">
            <TituloSecao
              titulo="Fora da sua matriz"
              id="fora-da-matriz"
              contagem={plural(guardados.foraDaMatriz.length, "disciplina", "disciplinas")}
            />
            <p className="mz-texto-secundario">
              Estão nos seus históricos, mas não contam na matriz. O aproveitamento depende da coordenação.
            </p>
            <Lista rotulo="Disciplinas fora da sua matriz">
              {guardados.foraDaMatriz.map((f) => (
                <LinhaLista
                  key={f.codigo}
                  codigo={f.codigo}
                  titulo={f.nome}
                  meta={`${ROTULO_STATUS_HISTORICO[f.status]} em ${f.periodo} · ${textoForaDaMatriz(f)}`}
                />
              ))}
            </Lista>
          </section>
        ) : null}
      </div>
    </>
  );
}
