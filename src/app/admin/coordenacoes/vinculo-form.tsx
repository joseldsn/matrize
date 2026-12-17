"use client";

import { useActionState, useEffect, useMemo, useState } from "react";

import { Botao, BarraAcao } from "@/components/ds/botao";
import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoSenha } from "@/components/ds/campo-senha";
import { CampoSelecao, CampoTexto, Segmentado } from "@/components/ds/campos";
import { Aviso } from "@/components/ds/retorno";
import { gerarSenha } from "@/lib/auth/gerar-senha";
import { errosPorCampo } from "@/lib/formularios";
import { useEnvioValidado } from "@/lib/use-envio-validado";
import { novaCoordenacaoSchema } from "@/modules/coordenacoes/schemas";

import { vincularCoordenacaoAction, type CampoVinculo, type EstadoVinculo } from "./actions";

type Modo = "usuarioExistente" | "novoUsuario";
const CAMPOS: readonly CampoVinculo[] = ["cursoId", "usuarioId", "nome", "email", "senha"];

function validador(modo: Modo) {
  return (v: Record<CampoVinculo, string>) => {
    const r = novaCoordenacaoSchema.safeParse(
      modo === "novoUsuario"
        ? { modo, cursoId: v.cursoId, nome: v.nome, email: v.email, senha: v.senha }
        : { modo, cursoId: v.cursoId, usuarioId: v.usuarioId },
    );
    return r.success ? {} : errosPorCampo<CampoVinculo>(r.error);
  };
}

export function VinculoForm({
  cursos,
  contas,
  cursoInicial,
}: {
  cursos: Array<{ valor: string; rotulo: string }>;
  contas: Array<{ id: string; nome: string; email: string; cursoIds: string[] }>;
  cursoInicial?: string;
}) {
  const [estado, enviar, pendente] = useActionState<EstadoVinculo, FormData>(vincularCoordenacaoAction, {});
  const [cursoId, setCursoId] = useState(cursoInicial ?? (cursos.length === 1 ? cursos[0]!.valor : ""));
  const candidatas = contas.filter((c) => !cursoId || !c.cursoIds.includes(cursoId));
  const semCandidata = candidatas.length === 0;
  const [modo, setModo] = useState<Modo>(semCandidata ? "novoUsuario" : "usuarioExistente");
  const validar = useMemo(() => validador(modo), [modo]);
  const { erros, aoEnviar } = useEnvioValidado({ enviar, campos: CAMPOS, validar, estado });
  const [senha, setSenha] = useState("");
  const [senhaVisivel, setSenhaVisivel] = useState(false);

  useEffect(() => {
    if (semCandidata && modo === "usuarioExistente") setModo("novoUsuario");
  }, [semCandidata, modo]);

  return (
    <div className="mz-pagina-formulario">
      <div className="mz-conteudo">
        <form id="form-vinculo" action={enviar} onSubmit={aoEnviar} noValidate className="mz-formulario">
          {estado.erro ? <Aviso tom="perigo" titulo={estado.erro} /> : null}
          <CampoSelecao
            name="cursoId"
            rotulo="Curso"
            opcoes={cursos}
            valor={cursoId}
            aoMudar={setCursoId}
            erro={erros.cursoId}
            required
          />
          <div className="mz-secao mz-pilha--justa">
            <Segmentado
              rotulo="Pessoa"
              name="modo"
              larguraTotal
              opcoes={[
                { valor: "usuarioExistente", rotulo: "Conta existente", desabilitada: semCandidata },
                { valor: "novoUsuario", rotulo: "Nova conta" },
              ]}
              valor={modo}
              aoMudar={(v) => setModo(v as Modo)}
            />
            {semCandidata ? (
              <p className="mz-texto-secundario">
                {contas.length === 0
                  ? "Nenhuma conta de coordenação ativa: crie uma nova conta."
                  : "Todas as contas de coordenação ativas já têm vínculo com este curso."}
              </p>
            ) : null}
          </div>
          {modo === "usuarioExistente" ? (
            <CampoSelecao
              key={cursoId}
              name="usuarioId"
              rotulo="Conta"
              ajuda="Só aparecem contas de coordenação ativas sem vínculo com este curso."
              opcoes={candidatas.map((c) => ({ valor: c.id, rotulo: `${c.nome} (${c.email})` }))}
              erro={erros.usuarioId}
              required
            />
          ) : (
            <>
              <CampoTexto name="nome" rotulo="Nome" autoComplete="off" erro={erros.nome} required maxLength={255} />
              <CampoTexto name="email" rotulo="Email" tipo="email" placeholder="nome@ufu.br" autoComplete="off" erro={erros.email} required maxLength={255} />
              <div className="mz-secao mz-pilha--justa">
                <CampoSenha
                  name="senha"
                  rotulo="Senha inicial"
                  ajuda="8 ou mais caracteres. A coordenação troca a senha no primeiro acesso."
                  autoComplete="new-password"
                  valor={senha}
                  aoMudar={setSenha}
                  visivel={senhaVisivel}
                  aoAlternarVisivel={setSenhaVisivel}
                  erro={erros.senha}
                  required
                />
                <Botao
                  variante="terciario"
                  tamanho="compacto"
                  icone="key"
                  onClick={() => {
                    setSenha(gerarSenha());
                    setSenhaVisivel(true);
                  }}
                >
                  Gerar senha
                </Botao>
              </div>
              <Aviso tom="info" texto="Repasse a senha por um canal seguro." />
            </>
          )}
        </form>
      </div>
      <BarraAcao fixa>
        <BotaoEnviar form="form-vinculo" carregando={pendente}>
          Vincular coordenação
        </BotaoEnviar>
      </BarraAcao>
    </div>
  );
}
