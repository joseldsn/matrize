import { BotaoLink } from "@/components/ds/botao";
import { TelaPrimeirosPassos } from "@/components/shell/primeiros-passos";
import { listaPorExtenso } from "@/lib/contagem";
import { carregarFatosPassosCoordenacao } from "@/modules/coordenacao/consultas";
import { passosCoordenacao } from "@/modules/coordenacao/primeiros-passos";

import { encerrarPrimeirosPassosAction } from "./actions";
import { DefinirSenha } from "./definir-senha";

export async function PrimeirosPassosCoordenacao({
  modo,
  usuarioId,
  nome,
  email,
}: {
  modo: "inicio" | "rever";
  usuarioId: string;
  nome: string;
  email: string;
}) {
  const fatos = await carregarFatosPassosCoordenacao(usuarioId);
  return (
    <TelaPrimeirosPassos
      modo={modo}
      titulo={`Boas-vindas, ${nome}`}
      subtitulo={`Você coordena ${listaPorExtenso(fatos.cursos.map((c) => c.nome))}, e o aluno só vê o que você publicar.`}
      inicio="/coordenacao"
      passos={passosCoordenacao(fatos)}
      aberto={fatos.caminhoAberto}
      encerrar={encerrarPrimeirosPassosAction}
      formularios={{ senha: <DefinirSenha email={email} /> }}
      depois={
        <>
          <p className="mz-paragrafo">
            Equivalências: cadastre quando houver outra versão da matriz ou alunos vindos de outra instituição.
          </p>
          <div>
            <BotaoLink href="/coordenacao/equivalencias" variante="secundario" tamanho="compacto">
              Ver equivalências
            </BotaoLink>
          </div>
        </>
      }
    />
  );
}
