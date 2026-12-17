import { Icone } from "@/components/ds/base";
import { BotaoLink } from "@/components/ds/botao";
import { LinkVigiado as Link } from "@/components/ds/link-vigiado";
import { TituloSecao } from "@/components/ds/navegacao";
import { plural } from "@/lib/contagem";
import type { HistoricosGuardados } from "@/modules/historico-importacao/historicos";

const NOME = { VALIDAVEL: "Histórico Validável", VISUAL: "Histórico Visual" } as const;

const tamanho = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("pt-BR")} KB`
    : `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;

export function SecaoHistoricos({ guardados }: { guardados: HistoricosGuardados | null }) {
  return (
    <section className="mz-secao mz-secao--divisoria" aria-labelledby="secao-historicos">
      <TituloSecao titulo="Históricos da UFU" nivel={3} id="secao-historicos" />
      {guardados ? (
        <>
          <p className="mz-texto-secundario">
            Importados em {guardados.aplicadaEm}
            {guardados.resultado ? `, com ${plural(guardados.resultado.gravadas, "disciplina gravada", "disciplinas gravadas")}` : ""}.
          </p>
          {guardados.foraDaMatriz.length ? (
            <p className="mz-texto-secundario">
              {plural(guardados.foraDaMatriz.length, "disciplina", "disciplinas")} fora da sua matriz.{" "}
              <Link className="mz-link" href="/aluno/perfil/historicos#fora-da-matriz">
                Ver quais
              </Link>
            </p>
          ) : null}
          <ul className="mz-pilha mz-pilha--justa" style={{ listStyle: "none", margin: 0, padding: 0 }} aria-label="Arquivos guardados">
            {guardados.documentos.map((d) => (
              <li key={d.id}>
                <a className="mz-link" href={`/aluno/perfil/historicos/arquivo/${d.id}`} download>
                  <Icone nome="file-lines" tamanho={16} /> {NOME[d.tipo]}
                </a>
                <span className="mz-texto-secundario">
                  {" "}
                  {[tamanho(d.tamanho), d.emitidoEm ? `emitido em ${d.emitidoEm}` : null].filter(Boolean).join(", ")}
                </span>
              </li>
            ))}
          </ul>
          <div>
            <BotaoLink variante="secundario" tamanho="compacto" icone="arrows-rotate" href="/aluno/perfil/historicos">
              Refazer a importação
            </BotaoLink>
          </div>
        </>
      ) : (
        <>
          <p className="mz-texto-secundario">Envie o Histórico Validável para preencher o seu histórico; o Visual é opcional.</p>
          <div>
            <BotaoLink variante="secundario" tamanho="compacto" icone="file-arrow-up" href="/aluno/perfil/historicos">
              Importar os históricos
            </BotaoLink>
          </div>
        </>
      )}
    </section>
  );
}
