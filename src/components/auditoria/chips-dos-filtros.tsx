import { Chip } from "@/components/ds/listas";
import { enderecoCom } from "@/lib/endereco";
import { filtrosAplicados, type OpcoesDosChips } from "@/modules/auditoria/filtros";

export function ChipsDosFiltros({
  caminho,
  atuais,
  opcoes,
  hoje,
}: {
  caminho: string;
  atuais: Record<string, string | undefined>;
  opcoes: OpcoesDosChips;
  hoje: string;
}) {
  return filtrosAplicados(atuais, opcoes, hoje).map((f) => (
    <Chip
      key={f.chave}
      rotulo={f.rotulo}
      removivel
      href={enderecoCom(caminho, atuais, Object.fromEntries(f.remover.map((p) => [p, null])))}
    />
  ));
}
