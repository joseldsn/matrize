import { TituloSecao } from "@/components/ds/navegacao";
import { horas } from "@/components/ds/util";
import { partePratica, temDivisao, type CargaDaDisciplina } from "@/modules/disciplinas/carga";

export function CelulaCarga({ d }: { d: Pick<CargaDaDisciplina, "cargaHoraria" | "chPratica"> }) {
  const pratica = partePratica(d);
  return (
    <span>
      <span className="mz-mono">{horas(d.cargaHoraria)}</span>
      {pratica ? <span className="mz-celula-sub">{pratica}</span> : null}
    </span>
  );
}

export function SecaoCarga({
  d,
  semDivisao,
}: {
  d: CargaDaDisciplina;
  semDivisao?: string;
}) {
  const dividida = temDivisao(d);
  if (!dividida && !semDivisao) return null;
  const linhas: Array<[string, number | null]> = dividida
    ? [
        ["Teórica", d.chTeorica],
        ["Prática", d.chPratica],
        ["Total", d.cargaHoraria],
      ]
    : [["Total", d.cargaHoraria]];
  return (
    <section className="mz-secao">
      <TituloSecao titulo="Carga horária" nivel={3} />
      <dl className="mz-turma-folha-dados">
        {linhas.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt>{rotulo}</dt>
            <dd>{horas(valor)}</dd>
          </div>
        ))}
      </dl>
      {dividida ? null : <p className="mz-texto-secundario">{semDivisao}</p>}
    </section>
  );
}
