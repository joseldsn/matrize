"use client";

import { useMemo, useState } from "react";

import { Botao } from "@/components/ds/botao";
import { CamadaFormulario } from "@/components/ds/camadas";
import { CampoArea, CampoSelecao, CampoTexto } from "@/components/ds/campos";
import { Aviso } from "@/components/ds/retorno";
import { EscolherDisciplinas, SeletorDisciplina, type GrupoMarcavel } from "@/components/ds/seletor-disciplina";
import { useToast } from "@/components/ds/toast";
import { normalizarBusca } from "@/lib/busca";
import { comPontos } from "@/lib/contagem";
import { MENSAGENS } from "@/lib/mensagens";
import { codigoDaExterna } from "@/modules/catalogo-externo/codigo-externa";
import type { CatalogoDoFormulario, DisciplinaExternaDoSeletor } from "@/modules/equivalencias/consultas";
import { LIMITE_POR_LADO } from "@/modules/equivalencias/seletor";
import { totalDoLado } from "@/modules/equivalencias/visao";

import { cadastrarDisciplinaExternaAction, type CampoDisciplinaExterna, type ResultadoDisciplinaExterna } from "./actions";

const VAZIA: Record<CampoDisciplinaExterna, string> = {
  codigo: "",
  nome: "",
  cargaHoraria: "",
  periodoRecomendado: "",
  anoReferencia: "",
  ementa: "",
};

export interface EscolhaExterna {
  instituicaoId: string;
  cursoId: string;
  ids: string[];
}

const porCodigoENome = (a: DisciplinaExternaDoSeletor, b: DisciplinaExternaDoSeletor) =>
  Number(!a.codigo?.trim()) - Number(!b.codigo?.trim()) ||
  (a.codigo ?? "").localeCompare(b.codigo ?? "", "pt-BR") ||
  a.nome.localeCompare(b.nome, "pt-BR");

export function LadoExterno({
  id,
  erro,
  catalogo,
  inativas,
  escolha,
  aoMudar,
  aoCadastrar,
}: {
  id: string;
  erro?: string;
  catalogo: CatalogoDoFormulario;
  inativas: DisciplinaExternaDoSeletor[];
  escolha: EscolhaExterna;
  aoMudar: (escolha: EscolhaExterna) => void;
  aoCadastrar?: (d: DisciplinaExternaDoSeletor) => void;
}) {
  const { mostrar } = useToast();
  const [novasNoCatalogo, setNovasNoCatalogo] = useState<DisciplinaExternaDoSeletor[]>([]);
  const [aberta, setAberta] = useState(false);
  const [andamento, setAndamento] = useState<string[]>(escolha.ids);
  const [busca, setBusca] = useState("");
  const [cadastrando, setCadastrando] = useState(false);
  const [valores, setValores] = useState(VAZIA);
  const [valoresIniciais, setValoresIniciais] = useState(VAZIA);
  const [resultado, setResultado] = useState<ResultadoDisciplinaExterna>({});
  const [salvando, setSalvando] = useState(false);

  const disciplinas = useMemo(() => [...catalogo.disciplinas, ...novasNoCatalogo], [catalogo.disciplinas, novasNoCatalogo]);
  const porId = useMemo(() => new Map([...inativas, ...disciplinas].map((d) => [d.id, d])), [inativas, disciplinas]);
  const cursos = catalogo.cursos.filter((c) => c.instituicaoId === escolha.instituicaoId);
  const escolhidas = escolha.ids.map((x) => porId.get(x)).filter((d): d is DisciplinaExternaDoSeletor => Boolean(d));
  const temInativa = escolhidas.some((d) => d.inativa);

  const mudarInstituicao = (instituicaoId: string) => {
    const doCurso = catalogo.cursos.filter((c) => c.instituicaoId === instituicaoId);
    aoMudar({ instituicaoId, cursoId: doCurso.length === 1 ? doCurso[0]!.id : "", ids: [] });
  };

  const abrir = () => {
    setAndamento(escolha.ids);
    setBusca("");
    setAberta(true);
  };

  const termo = normalizarBusca(busca);
  const doCurso = disciplinas
    .filter((d) => d.cursoId === escolha.cursoId)
    .filter((d) => !termo || normalizarBusca(`${d.codigo ?? ""} ${d.nome}`).includes(termo))
    .sort(porCodigoENome);
  const cheio = andamento.length >= LIMITE_POR_LADO;
  const curso = cursos.find((c) => c.id === escolha.cursoId);
  const instituicao = catalogo.instituicoes.find((i) => i.id === escolha.instituicaoId);
  const grupos: GrupoMarcavel[] =
    aberta && curso
      ? [
          {
            chave: curso.id,
            titulo: curso.nome,
            opcoes: doCurso.map((d) => {
              const ja = escolha.ids.includes(d.id);
              const marcada = andamento.includes(d.id);
              return {
                chave: d.id,
                codigo: codigoDaExterna(d.codigo),
                nome: d.nome,
                horas: d.horas,
                cor: "slate" as const,
                meta: d.ano ? String(d.ano) : undefined,
                marcada,
                motivo: ja ? "Já escolhida" : !marcada && cheio ? `Limite de ${LIMITE_POR_LADO} por lado` : null,
              };
            }),
          },
        ].filter((g) => g.opcoes.length > 0)
      : [];
  const novas = andamento.filter((x) => !escolha.ids.includes(x)).length;

  const alternar = (chave: string) => {
    if (escolha.ids.includes(chave)) return;
    setAndamento((a) => (a.includes(chave) ? a.filter((x) => x !== chave) : a.length >= LIMITE_POR_LADO ? a : [...a, chave]));
  };

  const abrirCadastro = () => {
    const t = busca.trim();
    const codigo = /\d/.test(t) && !/\s/.test(t);
    const iniciais = { ...VAZIA, codigo: codigo ? t.toUpperCase() : "", nome: codigo ? "" : t };
    setValores(iniciais);
    setValoresIniciais(iniciais);
    setResultado({});
    setCadastrando(true);
  };

  const cadastrar = async () => {
    setSalvando(true);
    try {
      const r = await cadastrarDisciplinaExternaAction(escolha.cursoId, valores);
      setResultado(r);
      if (r.disciplina) {
        const nova = r.disciplina;
        setNovasNoCatalogo((n) => [...n, nova]);
        aoCadastrar?.(nova);
        setAndamento((a) => (a.length >= LIMITE_POR_LADO ? a : [...a, nova.id]));
        setBusca("");
        setCadastrando(false);
        mostrar({ texto: MENSAGENS["externa.disciplina-criada"] });
      }
    } catch {
      setResultado({ erro: "Não foi possível cadastrar. Tente de novo." });
    } finally {
      setSalvando(false);
    }
  };

  const erros = resultado.erros ?? {};
  const mudar = (campo: CampoDisciplinaExterna) => (v: string) => setValores((x) => ({ ...x, [campo]: v }));

  return (
    <>
      <CampoSelecao
        rotulo="Instituição"
        placeholder="Escolha a instituição"
        opcoes={catalogo.instituicoes.map((i) => ({ valor: i.id, rotulo: i.sigla ? `${i.nome} (${i.sigla})` : i.nome }))}
        valor={escolha.instituicaoId}
        aoMudar={mudarInstituicao}
      />
      {escolha.instituicaoId ? (
        <CampoSelecao
          rotulo="Curso na instituição"
          placeholder="Escolha o curso"
          opcoes={cursos.map((c) => ({ valor: c.id, rotulo: c.nome }))}
          valor={escolha.cursoId}
          aoMudar={(cursoId) => aoMudar({ ...escolha, cursoId, ids: [] })}
        />
      ) : null}
      <div id={id}>
        <SeletorDisciplina
          rotulo="Disciplinas externas"
          itens={escolhidas.map((d) => ({ chave: d.id, codigo: codigoDaExterna(d.codigo), nome: d.nome, horas: d.horas, cor: "slate", inativa: d.inativa }))}
          total={totalDoLado(escolhidas)}
          vazio={escolha.cursoId ? undefined : "Escolha a instituição e o curso para buscar."}
          ajuda={temInativa ? "Há disciplina inativa no catálogo: remova-a para salvar." : "A busca também cadastra disciplina externa."}
          erro={erro}
          aoAdicionar={escolha.cursoId ? abrir : undefined}
          aoRemover={(chave) => aoMudar({ ...escolha, ids: escolha.ids.filter((x) => x !== chave) })}
        />
      </div>
      {escolha.ids.map((x) => (
        <input key={x} type="hidden" name="disciplinaExternaIds" value={x} />
      ))}
      <EscolherDisciplinas
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        titulo="Adicionar disciplina externa"
        busca={busca}
        aoBuscar={setBusca}
        grupos={grupos}
        aoAlternar={alternar}
        aoConfirmar={() => {
          aoMudar({ ...escolha, ids: andamento });
          setAberta(false);
        }}
        novas={novas}
        vazio="Nenhuma disciplina deste curso no catálogo."
        aoLimpar={busca ? () => setBusca("") : undefined}
        rotuloMeta="Ano"
        acaoExtra={
          <div>
            <Botao variante="secundario" icone="plus" tamanho="compacto" onClick={abrirCadastro}>
              Cadastrar disciplina externa
            </Botao>
          </div>
        }
      />
      <CamadaFormulario
        aberta={cadastrando}
        aoFechar={() => !salvando && setCadastrando(false)}
        titulo="Cadastrar disciplina externa"
        largura="formulario"
        sujo={!salvando && JSON.stringify(valores) !== JSON.stringify(valoresIniciais)}
        botoes={
          <>
            <Botao variante="secundario" onClick={() => setCadastrando(false)} desabilitado={salvando}>
              Cancelar
            </Botao>
            <Botao onClick={() => void cadastrar()} carregando={salvando}>
              Cadastrar e marcar
            </Botao>
          </>
        }
      >
        <div className="mz-formulario">
          {resultado.erro ? <Aviso tom="perigo" titulo={resultado.erro} /> : null}
          {curso ? <p className="mz-texto-secundario">{comPontos([instituicao?.sigla ?? instituicao?.nome, curso.nome])}</p> : null}
          <CampoTexto rotulo="Código" valor={valores.codigo} aoMudar={mudar("codigo")} erro={erros.codigo} maxLength={30} autoComplete="off" />
          <CampoTexto rotulo="Nome" valor={valores.nome} aoMudar={mudar("nome")} erro={erros.nome} maxLength={255} autoComplete="off" />
          <CampoTexto
            rotulo="Carga horária"
            tipo="numero"
            inputMode="numeric"
            sufixo="h"
            valor={valores.cargaHoraria}
            aoMudar={mudar("cargaHoraria")}
            erro={erros.cargaHoraria}
          />
          <CampoTexto
            rotulo="Período"
            opcional
            tipo="numero"
            inputMode="numeric"
            valor={valores.periodoRecomendado}
            aoMudar={mudar("periodoRecomendado")}
            erro={erros.periodoRecomendado}
          />
          <CampoTexto
            rotulo="Ano do documento"
            opcional
            tipo="numero"
            inputMode="numeric"
            valor={valores.anoReferencia}
            aoMudar={mudar("anoReferencia")}
            erro={erros.anoReferencia}
          />
          <CampoArea rotulo="Ementa" opcional valor={valores.ementa} aoMudar={mudar("ementa")} erro={erros.ementa} linhas={4} />
        </div>
      </CamadaFormulario>
    </>
  );
}
