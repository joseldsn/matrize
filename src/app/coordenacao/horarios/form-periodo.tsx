"use client";

import { useActionState, useState } from "react";

import { BarraAcao, BotaoLink } from "@/components/ds/botao";
import { BotaoEnviar } from "@/components/ds/botao-enviar";
import { CampoSelecao, CampoTexto, Segmentado } from "@/components/ds/campos";
import { Aviso } from "@/components/ds/retorno";
import { errosPorCampo } from "@/lib/formularios";
import { useEnvioValidado } from "@/lib/use-envio-validado";
import { periodoEdicaoSchema, periodoSchema } from "@/modules/periodos/schemas";

import { salvarPeriodoAction, type CampoPeriodo, type EstadoPeriodo } from "./actions";

const CAMPOS_NOVO = ["cursoId", "ano", "semestre", "nome"] as const;
const CAMPOS_EDICAO = ["ano", "semestre", "nome"] as const;
const SEMESTRES = [
  { valor: "1", rotulo: "1º" },
  { valor: "2", rotulo: "2º" },
];

function validarNovo(v: Record<CampoPeriodo, string>) {
  const r = periodoSchema.safeParse(v);
  return r.success ? {} : errosPorCampo<CampoPeriodo>(r.error);
}

function validarEdicao(v: Record<(typeof CAMPOS_EDICAO)[number], string>) {
  const r = periodoEdicaoSchema.safeParse(v);
  return r.success ? {} : errosPorCampo<CampoPeriodo>(r.error);
}

export function PeriodoForm({
  id,
  cursos,
  inicial,
  anoMaximo,
  bloqueio,
  voltar,
}: {
  id: string | null;
  cursos: Array<{ id: string; nome: string }>;
  inicial: { cursoId: string; nome: string; ano: number; semestre: number };
  anoMaximo: number;
  bloqueio?: string | null;
  voltar: string;
}) {
  const [estado, enviar, pendente] = useActionState<EstadoPeriodo, FormData>(salvarPeriodoAction.bind(null, id), {});
  const novo = id === null;
  const { erros, aoEnviar } = useEnvioValidado<CampoPeriodo>({
    enviar,
    campos: novo ? CAMPOS_NOVO : CAMPOS_EDICAO,
    validar: novo ? validarNovo : validarEdicao,
    estado,
  });
  const [ano, setAno] = useState(String(inicial.ano));
  const [semestre, setSemestre] = useState(String(inicial.semestre));
  const [nome, setNome] = useState(inicial.nome);
  const [nomeEditado, setNomeEditado] = useState(!novo);
  const travado = bloqueio ?? undefined;

  const mudarAno = (v: string) => {
    setAno(v);
    if (!nomeEditado) setNome(`${v}/${semestre}`);
  };
  const mudarSemestre = (v: string) => {
    setSemestre(v);
    if (!nomeEditado) setNome(`${ano}/${v}`);
  };

  return (
    <div className="mz-pagina-formulario">
      <div className="mz-conteudo">
        <form id="form-periodo" action={enviar} onSubmit={aoEnviar} noValidate className="mz-formulario">
          {estado.erro ? <Aviso tom="perigo" titulo={estado.erro} /> : null}
          {novo ? (
            <CampoSelecao
              name="cursoId"
              rotulo="Curso"
              opcoes={cursos.map((c) => ({ valor: c.id, rotulo: c.nome }))}
              valorInicial={inicial.cursoId}
              erro={erros.cursoId}
              required
            />
          ) : (
            <CampoSelecao
              rotulo="Curso"
              opcoes={cursos.map((c) => ({ valor: c.id, rotulo: c.nome }))}
              valorInicial={inicial.cursoId}
              placeholder={null}
              bloqueado="O curso não muda depois de criada a oferta."
            />
          )}
          <CampoTexto
            name="ano"
            rotulo="Ano"
            tipo="numero"
            inputMode="numeric"
            valor={ano}
            aoMudar={mudarAno}
            ajuda={travado ? undefined : `De 2000 a ${anoMaximo}.`}
            erro={erros.ano}
            bloqueado={travado}
            required
          />
          <Segmentado
            name="semestre"
            rotulo="Semestre"
            larguraTotal
            opcoes={SEMESTRES}
            valor={semestre}
            aoMudar={mudarSemestre}
            erro={erros.semestre}
            bloqueado={travado}
          />
          <CampoTexto
            name="nome"
            rotulo="Nome da oferta"
            valor={nome}
            aoMudar={(v) => {
              setNome(v);
              setNomeEditado(true);
            }}
            ajuda={travado ? undefined : novo ? "Sugerido pelo ano e pelo semestre." : undefined}
            erro={erros.nome}
            bloqueado={travado}
            required
            maxLength={120}
            autoComplete="off"
          />
        </form>
      </div>
      <BarraAcao fixa className={travado ? "mz-so-desktop" : undefined}>
        <BotaoLink variante="secundario" href={voltar} className="mz-so-desktop">
          {travado ? "Voltar" : "Cancelar"}
        </BotaoLink>
        {travado ? null : (
          <BotaoEnviar form="form-periodo" carregando={pendente}>
            {novo ? "Criar oferta" : "Salvar"}
          </BotaoEnviar>
        )}
      </BarraAcao>
    </div>
  );
}
