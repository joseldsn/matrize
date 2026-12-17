"use client";

import { useState, useTransition, type ReactNode } from "react";

import { AvisoSaida } from "@/components/ds/aviso-saida";
import { BarraAcao, Botao } from "@/components/ds/botao";
import { DialogoConsequencia } from "@/components/ds/camadas";
import { CampoSelecao, CampoTexto } from "@/components/ds/campos";
import { TituloSecao } from "@/components/ds/navegacao";
import { useToast } from "@/components/ds/toast";
import { OPCOES_SEMESTRE_INGRESSO, sugerirMatriz, type CursoOpcao, type MatrizOpcao } from "@/modules/aluno/perfil";

import { excluirContaAction, salvarPerfilAction, type CampoPerfil } from "./actions";

interface Valores {
  nome: string;
  cursoId: string;
  ano: string;
  semestre: string;
  matrizId: string;
}

function anoValido(ano: string): number | null {
  return /^\d{4}$/.test(ano.trim()) ? Number(ano) : null;
}

export function FormPerfil({
  inicial,
  email,
  criadaEm,
  cursos,
  matrizesPorCurso,
  historicos,
}: {
  inicial: Valores;
  email: string;
  criadaEm: string;
  cursos: CursoOpcao[];
  matrizesPorCurso: Record<string, MatrizOpcao[]>;
  historicos?: ReactNode;
}) {
  const { mostrar } = useToast();
  const [base, setBase] = useState(inicial);
  const [v, setV] = useState(inicial);
  const [escolhida, setEscolhida] = useState(Boolean(inicial.matrizId));
  const [erro, setErro] = useState<{ erro: string; campo?: CampoPerfil } | null>(null);
  const [salvando, iniciar] = useTransition();
  const [excluir, setExcluir] = useState(false);

  const matrizes = v.cursoId ? (matrizesPorCurso[v.cursoId] ?? []) : [];
  const sugerida = sugerirMatriz(matrizes, anoValido(v.ano));
  const sujo =
    v.nome !== base.nome ||
    v.cursoId !== base.cursoId ||
    v.ano !== base.ano ||
    v.semestre !== base.semestre ||
    v.matrizId !== base.matrizId;
  const erroDe = (c: CampoPerfil) => (erro && erro.campo === c ? erro.erro : undefined);

  const mudar = (patch: Partial<Valores>) => {
    setErro(null);
    setV((atual) => ({ ...atual, ...patch }));
  };

  const salvar = () => {
    const dados = new FormData();
    dados.set("nome", v.nome);
    dados.set("cursoId", v.cursoId);
    dados.set("anoIngresso", v.ano);
    dados.set("semestreIngresso", v.semestre);
    dados.set("matrizCurricularId", v.cursoId ? v.matrizId : "");
    iniciar(async () => {
      try {
        const r = await salvarPerfilAction(dados);
        if (!r.ok) {
          setErro({ erro: r.erro, campo: r.campo });
          if (!r.campo) mostrar({ texto: r.erro, erro: true });
          return;
        }
        const salvo = { ...v, nome: v.nome.trim(), ano: v.ano.trim(), matrizId: v.cursoId ? v.matrizId : "" };
        setV(salvo);
        setBase(salvo);
        mostrar({ texto: "Alterações salvas." });
      } catch {
        mostrar({ texto: "Não deu para salvar. Confira a conexão e tente de novo.", erro: true });
      }
    });
  };

  return (
    <div className="mz-pagina-formulario">
      <div className="mz-conteudo">
        <form
          id="form-perfil"
          className="mz-formulario"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (sujo && !salvando) salvar();
          }}
        >
          <TituloSecao titulo="Seus dados" />
          <CampoTexto
            rotulo="Nome completo"
            valor={v.nome}
            aoMudar={(nome) => mudar({ nome })}
            erro={erroDe("nome")}
            autoComplete="name"
            maxLength={100}
            required
          />
          <CampoTexto rotulo="Email" tipo="email" valorInicial={email} bloqueado="O email não muda." />
          <CampoSelecao
            rotulo="Curso"
            opcoes={cursos.map((c) => ({ valor: c.id, rotulo: c.rotulo }))}
            placeholder="Sem curso"
            valor={v.cursoId}
            erro={erroDe("cursoId")}
            aoMudar={(cursoId) => {
              const lista = cursoId ? (matrizesPorCurso[cursoId] ?? []) : [];
              setEscolhida(false);
              mudar({ cursoId, matrizId: sugerirMatriz(lista, anoValido(v.ano)) ?? "" });
            }}
          />
          <CampoTexto
            rotulo="Ano de ingresso"
            tipo="numero"
            largura={160}
            maxLength={4}
            ajuda="Serve para sugerir a matriz do seu ano."
            opcional
            valor={v.ano}
            erro={erroDe("anoIngresso")}
            aoMudar={(ano) => {
              const nova = escolhida ? null : sugerirMatriz(matrizes, anoValido(ano));
              mudar(nova !== null ? { ano, matrizId: nova } : { ano });
            }}
          />
          <CampoSelecao
            rotulo="Semestre de ingresso"
            opcoes={OPCOES_SEMESTRE_INGRESSO}
            placeholder="Não informado"
            ajuda="Com o ano, indica seu período no semestre que você planeja."
            opcional
            valor={v.semestre}
            erro={erroDe("semestreIngresso")}
            aoMudar={(semestre) => mudar({ semestre })}
          />
          <CampoSelecao
            rotulo="Matriz curricular"
            opcoes={matrizes.map((m) => ({ valor: m.id, rotulo: m.id === sugerida ? `${m.nome} (sugerida)` : m.nome }))}
            placeholder={matrizes.length ? "Selecione" : "Nenhuma matriz publicada"}
            valor={v.cursoId ? v.matrizId : ""}
            bloqueado={v.cursoId ? undefined : "Escolha o curso antes."}
            ajuda={v.cursoId && matrizes.length ? "Mudar a matriz muda os status calculados na sua matriz." : undefined}
            erro={erroDe("matrizCurricularId")}
            aoMudar={(matrizId) => {
              setEscolhida(true);
              mudar({ matrizId });
            }}
          />
          {erro && !erro.campo ? <p className="mz-campo-erro">{erro.erro}</p> : null}
          <p className="mz-legenda">Conta criada em {criadaEm}</p>
        </form>
        {historicos}
        <section className="mz-secao mz-secao--divisoria" aria-labelledby="secao-excluir">
          <TituloSecao titulo="Excluir conta" nivel={3} id="secao-excluir" />
          <p className="mz-texto-secundario">Sua conta é desativada e a sessão termina. Digite EXCLUIR para confirmar.</p>
          <div>
            <Botao variante="perigo-secundario" icone="trash-can" tamanho="compacto" onClick={() => setExcluir(true)}>
              Excluir conta
            </Botao>
          </div>
        </section>
      </div>
      <BarraAcao fixa>
        <Botao tipo="submit" form="form-perfil" desabilitado={!sujo} carregando={salvando}>
          Salvar
        </Botao>
      </BarraAcao>
      <AvisoSaida sujo={sujo && !salvando} />
      <DialogoConsequencia
        aberta={excluir}
        aoFechar={() => setExcluir(false)}
        titulo="Excluir a sua conta?"
        consequencias={[
          "A conta é desativada e a sessão termina agora.",
          "Os históricos em PDF que você enviou são apagados.",
          "Você sai das filas de espera em que estiver.",
          "Seu histórico e sua semana ficam guardados; para voltar, peça à administração que reative a conta.",
        ]}
        confirmar="Excluir conta"
        tom="perigo"
        digitar="EXCLUIR"
        aoConfirmar={() => excluirContaAction()}
      />
    </div>
  );
}
