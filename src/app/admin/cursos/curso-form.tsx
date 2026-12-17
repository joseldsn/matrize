"use client";

import { useActionState, type ReactNode } from "react";

import { BarraAcao, BotaoLink } from "@/components/ds/botao";
import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoSelecao, CampoTexto } from "@/components/ds/campos";
import { Aviso } from "@/components/ds/retorno";
import { errosPorCampo } from "@/lib/formularios";
import { useEnvioValidado } from "@/lib/use-envio-validado";
import { cursoSchema } from "@/modules/cursos/schemas";

import { salvarCursoAction, type CampoCurso, type EstadoCurso } from "./actions";

const CAMPOS = ["universidadeId", "nome", "codigo", "grau", "turno", "campus"] as const;

function validar(v: Record<CampoCurso, string>) {
  const r = cursoSchema.safeParse(v);
  return r.success ? {} : errosPorCampo<CampoCurso>(r.error);
}

const opcoesDe = (valores: string[]) => valores.map((v) => ({ valor: v, rotulo: v }));

export function CursoForm({
  id,
  inicial,
  universidades,
  graus,
  turnos,
  children,
}: {
  id: string | null;
  inicial?: { universidadeId: string; nome: string; codigo: string | null; grau: string | null; turno: string | null; campus: string | null };
  universidades: Array<{ id: string; nome: string; sigla: string; ativa: boolean }>;
  graus: string[];
  turnos: string[];
  children?: ReactNode;
}) {
  const [estado, enviar, pendente] = useActionState<EstadoCurso, FormData>(salvarCursoAction.bind(null, id), {});
  const { erros, aoEnviar } = useEnvioValidado({ enviar, campos: CAMPOS, validar, estado });
  const ativas = universidades.filter((u) => u.ativa);
  const universidadeInicial = inicial?.universidadeId ?? (ativas.length === 1 ? ativas[0]!.id : "");
  return (
    <div className="mz-pagina-formulario">
      <div className="mz-conteudo">
        <form id="form-curso" action={enviar} onSubmit={aoEnviar} noValidate className="mz-formulario">
          {estado.erro ? <Aviso tom="perigo" titulo={estado.erro} /> : null}
          <CampoSelecao
            name="universidadeId"
            rotulo="Universidade"
            ajuda="Só aparecem universidades ativas."
            opcoes={universidades.map((u) => ({ valor: u.id, rotulo: u.ativa ? u.nome : `${u.nome} (inativa)` }))}
            valorInicial={universidadeInicial}
            erro={erros.universidadeId}
            required
          />
          <CampoTexto
            name="nome"
            rotulo="Nome"
            ajuda="Não pode repetir outro curso da mesma universidade."
            valorInicial={inicial?.nome}
            erro={erros.nome}
            required
            maxLength={255}
            autoComplete="off"
          />
          <div className="mz-campos-par">
            <CampoTexto name="codigo" rotulo="Código" opcional valorInicial={inicial?.codigo ?? ""} erro={erros.codigo} maxLength={50} autoComplete="off" />
            <CampoSelecao name="grau" rotulo="Grau" opcional opcoes={opcoesDe(graus)} placeholder="Nenhum" valorInicial={inicial?.grau ?? ""} erro={erros.grau} />
          </div>
          <div className="mz-campos-par">
            <CampoSelecao name="turno" rotulo="Turno" opcional opcoes={opcoesDe(turnos)} placeholder="Nenhum" valorInicial={inicial?.turno ?? ""} erro={erros.turno} />
            <CampoTexto name="campus" rotulo="Campus" opcional valorInicial={inicial?.campus ?? ""} erro={erros.campus} maxLength={120} />
          </div>
        </form>
        {children}
      </div>
      <BarraAcao fixa>
        <BotaoLink variante="secundario" href="/admin/cursos">
          Cancelar
        </BotaoLink>
        <BotaoEnviar form="form-curso" carregando={pendente}>
          Salvar
        </BotaoEnviar>
      </BarraAcao>
    </div>
  );
}
