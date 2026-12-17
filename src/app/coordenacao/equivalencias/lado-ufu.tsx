"use client";

import { useMemo, useState } from "react";

import { CampoSelecao } from "@/components/ds/campos";
import { EscolherDisciplinas, SeletorDisciplina, type GrupoMarcavel } from "@/components/ds/seletor-disciplina";
import { comPontos } from "@/lib/contagem";
import type { DisciplinaDaUfu, SeletorDaUfu } from "@/modules/equivalencias/consultas";
import {
  alternarNaEscolha,
  metaDaDisciplina,
  opcoesDoSeletor,
  type EscolhaEquivalencia,
  type LadoEquivalencia,
} from "@/modules/equivalencias/seletor";
import { totalDoLado } from "@/modules/equivalencias/visao";

export function focarCampo(id: string) {
  requestAnimationFrame(() => {
    const el = document.getElementById(id);
    if (!el) return;
    const foco = el.matches("input, textarea, select, button")
      ? el
      : (el.querySelector<HTMLElement>("input:checked") ?? el.querySelector<HTMLElement>("input:not([type=hidden]), button, textarea, select"));
    foco?.focus();
  });
}

export function LadoDaUfu({
  id,
  lado,
  name,
  rotulo,
  ajuda,
  erro,
  escolha,
  aoMudar,
  seletor,
  extras,
  cursosPermitidos,
  vazio,
}: {
  id: string;
  lado: LadoEquivalencia;
  name: string;
  rotulo: string;
  ajuda: string;
  erro?: string;
  escolha: EscolhaEquivalencia;
  aoMudar: (escolha: EscolhaEquivalencia) => void;
  seletor: SeletorDaUfu;
  extras: DisciplinaDaUfu[];
  cursosPermitidos?: readonly string[];
  vazio: string;
}) {
  const [aberta, setAberta] = useState(false);
  const [andamento, setAndamento] = useState<EscolhaEquivalencia>(escolha);
  const [busca, setBusca] = useState("");
  const [cursoId, setCursoId] = useState("");
  const [matrizId, setMatrizId] = useState("");

  const porId = useMemo(() => new Map([...extras, ...seletor.disciplinas].map((d) => [d.id, d])), [extras, seletor.disciplinas]);
  const matrizPorId = useMemo(() => new Map(seletor.matrizes.map((m) => [m.id, m])), [seletor.matrizes]);
  const permitidos = useMemo(() => (cursosPermitidos ? new Set(cursosPermitidos) : null), [cursosPermitidos]);
  const cursos = seletor.cursos.filter((c) => !permitidos || permitidos.has(c.id));
  const matrizes = seletor.matrizes.filter((m) => (!permitidos || permitidos.has(m.cursoId)) && (!cursoId || m.cursoId === cursoId));

  const escolhidas = escolha[lado].map((x) => porId.get(x)).filter((d): d is DisciplinaDaUfu => Boolean(d));

  const abrir = () => {
    setAndamento(escolha);
    setBusca("");
    setCursoId("");
    setMatrizId("");
    setAberta(true);
  };
  const limpar = () => {
    setBusca("");
    setCursoId("");
    setMatrizId("");
  };

  const grupos: GrupoMarcavel[] = aberta
    ? opcoesDoSeletor({
        lado,
        escolha: andamento,
        disciplinas: seletor.disciplinas,
        matrizes: seletor.matrizes,
        filtro: { busca, cursoId: cursoId || undefined, matrizId: matrizId || undefined },
        cursosPermitidos,
      }).map((g) => ({
        chave: g.matriz.id,
        titulo: comPontos([g.matriz.cursoNome, g.matriz.nome]),
        opcoes: g.opcoes.map((o) => {
          const d = o.disciplina as DisciplinaDaUfu;
          const ja = escolha[lado].includes(d.id);
          return {
            chave: d.id,
            codigo: d.codigo,
            nome: d.nome,
            horas: d.horas,
            cor: d.cor,
            meta: metaDaDisciplina(d),
            marcada: o.marcada,
            motivo: ja ? "Já escolhida" : o.motivo,
          };
        }),
      }))
    : [];
  const novas = andamento[lado].filter((x) => !escolha[lado].includes(x)).length;

  const alternar = (chave: string) => {
    const d = porId.get(chave);
    if (!d || escolha[lado].includes(chave)) return;
    setAndamento((a) => alternarNaEscolha(a, lado, d, porId, matrizPorId));
  };

  const filtros =
    cursos.length > 1 || matrizes.length > 1 ? (
      <div className="mz-escolher-filtros">
        {cursos.length > 1 ? (
          <CampoSelecao
            rotulo="Curso"
            placeholder="Todos"
            opcoes={cursos.map((c) => ({ valor: c.id, rotulo: c.nome }))}
            valor={cursoId}
            aoMudar={(v) => {
              setCursoId(v);
              setMatrizId("");
            }}
          />
        ) : null}
        {matrizes.length > 1 ? (
          <CampoSelecao
            rotulo="Matriz"
            placeholder="Todas"
            opcoes={matrizes.map((m) => ({ valor: m.id, rotulo: cursos.length > 1 && !cursoId ? `${m.nome} (${m.cursoNome})` : m.nome }))}
            valor={matrizId}
            aoMudar={setMatrizId}
          />
        ) : null}
      </div>
    ) : null;

  return (
    <>
      <div id={id}>
        <SeletorDisciplina
          rotulo={rotulo}
          itens={escolhidas.map((d) => ({ chave: d.id, codigo: d.codigo, nome: d.nome, horas: d.horas, cor: d.cor }))}
          total={totalDoLado(escolhidas)}
          ajuda={ajuda}
          erro={erro}
          aoAdicionar={abrir}
          aoRemover={(chave) => aoMudar({ ...escolha, [lado]: escolha[lado].filter((x) => x !== chave) })}
        />
      </div>
      {escolha[lado].map((x) => (
        <input key={x} type="hidden" name={name} value={x} />
      ))}
      <EscolherDisciplinas
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        titulo="Adicionar disciplina"
        busca={busca}
        aoBuscar={setBusca}
        filtros={filtros}
        grupos={grupos}
        aoAlternar={alternar}
        aoConfirmar={() => {
          aoMudar({ ...escolha, [lado]: andamento[lado] });
          setAberta(false);
        }}
        novas={novas}
        vazio={vazio}
        aoLimpar={busca || cursoId || matrizId ? limpar : undefined}
      />
    </>
  );
}
