import { TelaPrimeirosPassos } from "@/components/shell/primeiros-passos";
import { carregarFatosPassosAdmin } from "@/modules/admin/consultas";
import { passosAdmin } from "@/modules/admin/primeiros-passos";

import { encerrarPrimeirosPassosAction } from "./actions";

export async function PrimeirosPassosAdmin({ modo, nome, aberto }: { modo: "inicio" | "rever"; nome: string; aberto: boolean }) {
  const passos = passosAdmin(await carregarFatosPassosAdmin());
  return (
    <TelaPrimeirosPassos
      modo={modo}
      titulo={`Boas-vindas, ${nome}`}
      subtitulo="A administração cadastra a estrutura e entrega cada curso à sua coordenação."
      inicio="/admin"
      passos={passos}
      aberto={aberto}
      encerrar={encerrarPrimeirosPassosAction}
      depois={
        <p className="mz-paragrafo">
          A partir daqui, o trabalho é da coordenação. O início avisa quando um curso fica sem coordenação.
        </p>
      }
    />
  );
}
