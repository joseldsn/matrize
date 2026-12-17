import { TelaPrimeirosPassos } from "@/components/shell/primeiros-passos";
import { opcoesDeCursoEMatriz } from "@/modules/aluno/conta";
import { carregarFatosPassosAluno } from "@/modules/aluno/consultas";
import { passosAluno } from "@/modules/aluno/primeiros-passos";
import { previaPendente } from "@/modules/historico-importacao/historicos";

import { ImportarHistoricos } from "../perfil/historicos/importar-historicos";
import { encerrarPrimeirosPassosAction } from "./actions";
import { PassoCurso } from "./passo-curso";

export async function PrimeirosPassosAluno({
  modo,
  usuarioId,
  nome,
  curso,
  aberto,
}: {
  modo: "inicio" | "rever";
  usuarioId: string;
  nome: string;
  curso: { id: string; nome: string } | null;
  aberto: boolean;
}) {
  const opcoes = curso ? null : await opcoesDeCursoEMatriz();
  const fatos = await carregarFatosPassosAluno(usuarioId, curso, opcoes?.cursos.length ?? 0);
  const previa = curso && !fatos.historicos ? await previaPendente(usuarioId) : null;
  const formularios = opcoes
    ? { curso: <PassoCurso cursos={opcoes.cursos} matrizesPorCurso={opcoes.matrizesPorCurso} /> }
    : fatos.historicos
      ? {}
      : { historicos: <ImportarHistoricos previaInicial={previa} depois="passo" /> };
  return (
    <TelaPrimeirosPassos
      modo={modo}
      titulo={`Boas-vindas, ${nome}`}
      subtitulo="Três passos para começar."
      apresentacao="Planeje a matrícula com os horários publicados pela coordenação; a matrícula continua no portal da UFU."
      inicio="/aluno"
      passos={passosAluno(fatos)}
      aberto={aberto}
      encerrar={encerrarPrimeirosPassosAction}
      formularios={formularios}
      emPassos
      comSair={!curso}
    />
  );
}
