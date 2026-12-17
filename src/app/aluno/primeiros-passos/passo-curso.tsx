"use client";

import { useState } from "react";

import { BarraAcao } from "@/components/ds/botao";
import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoSelecao, CampoTexto } from "@/components/ds/campos";
import { useToast } from "@/components/ds/toast";
import { MENSAGENS } from "@/lib/mensagens";
import { useRecarregar } from "@/lib/use-recarregar";
import { OPCOES_SEMESTRE_INGRESSO, sugerirMatriz, type CursoOpcao, type MatrizOpcao } from "@/modules/aluno/perfil";

import { escolherCursoAction, type ErroPrimeiroAcesso } from "../actions";

export function PassoCurso({ cursos, matrizesPorCurso }: { cursos: CursoOpcao[]; matrizesPorCurso: Record<string, MatrizOpcao[]> }) {
  const [cursoId, setCursoId] = useState("");
  const [ano, setAno] = useState("");
  const [semestre, setSemestre] = useState("");
  const [matrizId, setMatrizId] = useState("");
  const [escolhida, setEscolhida] = useState(false);
  const [erro, setErro] = useState<ErroPrimeiroAcesso | null>(null);
  const recarregar = useRecarregar();
  const { mostrar } = useToast();

  const matrizes = matrizesPorCurso[cursoId] ?? [];
  const anoNum = /^\d{4}$/.test(ano.trim()) ? Number(ano) : null;
  const sugerida = sugerirMatriz(matrizes, anoNum);
  const valorMatriz = escolhida ? matrizId : (sugerida ?? matrizes[0]?.id ?? "");
  const erroDe = (c: ErroPrimeiroAcesso["campo"]) => (erro && erro.campo === c ? erro.erro : undefined);

  return (
    <form
      className="mz-pilha"
      action={async (dados) => {
        setErro(null);
        const r = await escolherCursoAction(dados);
        if (!r.ok) return setErro(r);
        mostrar({ texto: MENSAGENS["aluno.curso-salvo"] });
        recarregar();
      }}
    >
      <CampoSelecao
        rotulo="Curso"
        name="cursoId"
        opcoes={cursos.map((c) => ({ valor: c.id, rotulo: c.rotulo }))}
        valor={cursoId}
        aoMudar={(v) => {
          setCursoId(v);
          setEscolhida(false);
        }}
        placeholder="Selecione"
        erro={erroDe("cursoId")}
        required
      />
      <CampoTexto
        rotulo="Ano de ingresso"
        name="anoIngresso"
        tipo="numero"
        largura={160}
        maxLength={4}
        valor={ano}
        aoMudar={setAno}
        erro={erroDe("anoIngresso")}
        ajuda="Serve para sugerir a matriz do seu ano."
        opcional
      />
      <CampoSelecao
        rotulo="Semestre de ingresso"
        name="semestreIngresso"
        opcoes={OPCOES_SEMESTRE_INGRESSO}
        valor={semestre}
        aoMudar={setSemestre}
        placeholder="Não informado"
        erro={erroDe("semestreIngresso")}
        ajuda="Com o ano, indica seu período no semestre que você planeja."
        opcional
      />
      <CampoSelecao
        rotulo="Matriz"
        name="matrizCurricularId"
        opcoes={matrizes.map((m) => ({
          valor: m.id,
          rotulo: m.id === sugerida ? `${m.nome} (sugerida)` : m.nome,
        }))}
        valor={valorMatriz}
        aoMudar={(v) => {
          setMatrizId(v);
          setEscolhida(true);
        }}
        placeholder={cursoId && matrizes.length === 0 ? "Nenhuma matriz publicada" : "Selecione"}
        ajuda={cursoId && matrizes.length ? "A sugerida é a vigente no seu ano de ingresso." : undefined}
        erro={erroDe("matrizCurricularId")}
        bloqueado={!cursoId ? "Escolha o curso antes." : undefined}
      />
      {erro && !erro.campo ? <p className="mz-campo-erro">{erro.erro}</p> : null}
      <BarraAcao fixa>
        <BotaoEnviar variante="primario">Salvar e continuar</BotaoEnviar>
      </BarraAcao>
    </form>
  );
}
