import { Abas } from "@/components/ds/navegacao";

export type AbaEquivalencias = "internas" | "externas" | "instituicoes";

export function AbasEquivalencias({ ativo }: { ativo: AbaEquivalencias }) {
  return (
    <div className="mz-so-celular">
      <Abas
        rotulo="Equivalências"
        ativo={ativo}
        itens={[
          { id: "internas", rotulo: "Internas", href: "/coordenacao/equivalencias" },
          { id: "externas", rotulo: "Externas", href: "/coordenacao/equivalencias/externas" },
          { id: "instituicoes", rotulo: "Instituições", href: "/coordenacao/equivalencias/instituicoes" },
        ]}
      />
    </div>
  );
}
