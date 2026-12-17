import { CabecalhoPagina, TituloSecao } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { LinkVigiado } from "@/components/ds/link-vigiado";
import { sumarioDoManual } from "@/modules/manual/regras";
import type { Manual } from "@/modules/manual/tipos";

export function TelaManual({ manual, inicio }: { manual: Manual; inicio: string }) {
  const sumario = sumarioDoManual(manual);
  return (
    <>
      <BarraSuperior voltar={inicio} titulo="Manual" subtitulo={manual.titulo} />
      <CabecalhoPagina className="mz-so-desktop" titulo="Manual" contexto={manual.titulo} />
      <div className="mz-conteudo mz-manual">
        <p className="mz-texto">{manual.introducao}</p>
        <nav className="mz-manual-sumario" aria-label="Sumário do manual">
          {sumario.map((g) => (
            <div key={g.titulo} className="mz-manual-sumario-grupo">
              <p className="mz-manual-sumario-titulo">{g.titulo}</p>
              <ul className="mz-manual-sumario-lista">
                {g.secoes.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className="mz-link">
                      {s.titulo}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        {manual.grupos.map((grupo) => (
          <section key={grupo.titulo} className="mz-secao">
            <TituloSecao titulo={grupo.titulo} />
            {grupo.secoes.map((s) => (
              <article key={s.id} className="mz-manual-tarefa">
                <h3 id={s.id} className="mz-manual-tarefa-titulo">
                  {s.titulo}
                </h3>
                <p className="mz-texto-secundario">{s.resumo}</p>
                <ol className="mz-manual-passos">
                  {s.passos.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ol>
                {s.avisos?.length ? (
                  <ul className="mz-manual-avisos">
                    {s.avisos.map((a, i) => (
                      <li key={i} className="mz-legenda">
                        {a}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {s.tela ? (
                  <LinkVigiado href={s.tela.href} className="mz-link mz-link--alvo" aria-label={`Abrir a tela: ${s.tela.rotulo}`}>
                    Abrir a tela
                  </LinkVigiado>
                ) : null}
              </article>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
