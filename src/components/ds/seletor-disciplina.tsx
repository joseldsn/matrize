"use client";

import { useId, useMemo, useState, type ReactNode } from "react";

import { normalizarBusca } from "@/lib/busca";
import { plural } from "@/lib/contagem";

import { Icone, Marcador } from "./base";
import { BarraAcao, Botao, BotaoIcone } from "./botao";
import { Dialogo, Folha, useFaixa } from "./camadas";
import { Busca } from "./campos";
import { CartaoLinha } from "./cartoes";
import { CabecalhoGrupo, CelulaCodigo, Lista, Tabela } from "./listas";
import { Vazio } from "./retorno";
import { cx, horas, type CorDs } from "./util";

export interface ItemSeletorDisciplina {
  chave: string;
  codigo: string;
  nome: string;
  horas?: number | null;
  cor?: CorDs | null;
  inativa?: boolean;
  tipo?: ReactNode;
}

export function SeletorDisciplina({
  rotulo,
  itens,
  total,
  acao = "Adicionar disciplina",
  vazio,
  ajuda,
  erro,
  bloqueado,
  aoAdicionar,
  aoRemover,
}: {
  rotulo: ReactNode;
  itens: ItemSeletorDisciplina[];
  total?: ReactNode;
  acao?: string;
  vazio?: string;
  ajuda?: ReactNode;
  erro?: string;
  bloqueado?: string | null;
  aoAdicionar?: () => void;
  aoRemover?: (chave: string) => void;
}) {
  const id = useId();
  const ids = { rotulo: `${id}-rotulo`, erro: `${id}-erro`, ajuda: `${id}-ajuda` };
  const travado = Boolean(bloqueado);
  return (
    <div
      className={cx("mz-seletor-disc", erro && "mz-campo--erro")}
      role="group"
      aria-labelledby={ids.rotulo}
      aria-describedby={[erro && ids.erro, (bloqueado || ajuda) && ids.ajuda].filter(Boolean).join(" ") || undefined}
    >
      <span className="mz-campo-rotulo" id={ids.rotulo}>
        {rotulo}
      </span>
      {itens.length ? (
        <ul className="mz-lista">
          {itens.map((x) => (
            <li key={x.chave}>
              <div className="mz-seletor-disc-item">
                <Marcador cor={x.cor} inativa={x.inativa} />
                <span className="mz-codigo">{x.codigo}</span>
                <span className="mz-seletor-disc-nome">{x.nome}</span>
                {x.horas ? <span className="mz-cartao-horas">{horas(x.horas)}</span> : null}
                {x.tipo ? <span className="mz-seletor-disc-tipo">{x.tipo}</span> : null}
                {travado || !aoRemover ? null : (
                  <BotaoIcone icone="xmark" rotulo={`Remover ${x.codigo}`} tamanho="pequeno" onClick={() => aoRemover(x.chave)} />
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : vazio ? (
        <p className="mz-texto-secundario">{vazio}</p>
      ) : null}
      {total ? <span className="mz-seletor-disc-total">{total}</span> : null}
      {travado || !aoAdicionar ? null : (
        <Botao variante="secundario" icone="plus" tamanho="compacto" onClick={aoAdicionar}>
          {acao}
        </Botao>
      )}
      {erro ? (
        <span className="mz-campo-erro" id={ids.erro}>
          <Icone nome="circle-exclamation" tamanho={16} />
          {erro}
        </span>
      ) : null}
      {travado ? (
        <span className="mz-campo-ajuda" id={ids.ajuda}>
          <Icone nome="lock" tamanho={14} />
          {bloqueado}
        </span>
      ) : ajuda ? (
        <span className="mz-campo-ajuda" id={ids.ajuda}>
          {ajuda}
        </span>
      ) : null}
    </div>
  );
}

export interface OpcaoDisciplina {
  chave: string;
  codigo: string;
  nome: string;
  horas?: number | null;
  cor?: CorDs | null;
  inativa?: boolean;
  meta?: ReactNode;
}

export interface GrupoOpcoesDisciplina {
  chave: string;
  titulo: string;
  opcoes: OpcaoDisciplina[];
}

export function FolhaEscolherDisciplina({
  aberta,
  aoFechar,
  titulo,
  grupos,
  aoEscolher,
  vazio = "Nenhuma disciplina disponível.",
}: {
  aberta: boolean;
  aoFechar: () => void;
  titulo: string;
  grupos: GrupoOpcoesDisciplina[];
  aoEscolher: (chave: string) => void;
  vazio?: string;
}) {
  const [busca, setBusca] = useState("");
  const termo = normalizarBusca(busca.trim());
  const filtrados = useMemo(
    () =>
      grupos
        .map((g) => ({
          ...g,
          opcoes: termo ? g.opcoes.filter((o) => normalizarBusca(`${o.codigo} ${o.nome}`).includes(termo)) : g.opcoes,
        }))
        .filter((g) => g.opcoes.length > 0),
    [grupos, termo],
  );
  const fechar = () => {
    setBusca("");
    aoFechar();
  };
  return (
    <Folha aberta={aberta} aoFechar={fechar} titulo={titulo} altura="cheia">
      <Busca rotulo="Buscar disciplina" placeholder="Código ou nome" valor={busca} aoMudar={setBusca} />
      {filtrados.length === 0 ? (
        <Vazio texto={termo ? `Nenhuma disciplina com "${busca.trim()}".` : vazio} />
      ) : (
        filtrados.map((g) => (
          <section key={g.chave} className="mz-secao" aria-labelledby={`escolher-${g.chave}`}>
            <CabecalhoGrupo id={`escolher-${g.chave}`} titulo={g.titulo} nivel={3} />
            <Lista rotulo={g.titulo}>
              {g.opcoes.map((o) => (
                <CartaoLinha
                  key={o.chave}
                  codigo={o.codigo}
                  nome={o.nome}
                  horas={o.horas}
                  cor={o.cor}
                  inativa={o.inativa}
                  meta={o.meta}
                  aoClicar={() => {
                    setBusca("");
                    aoEscolher(o.chave);
                  }}
                />
              ))}
            </Lista>
          </section>
        ))
      )}
    </Folha>
  );
}

export interface OpcaoMarcavel extends OpcaoDisciplina {
  marcada: boolean;
  motivo?: string | null;
}

export interface GrupoMarcavel {
  chave: string;
  titulo: string;
  opcoes: OpcaoMarcavel[];
}

function CaixaDaOpcao({ opcao, id, aoAlternar, visivel }: { opcao: OpcaoMarcavel; id: string; aoAlternar: () => void; visivel?: boolean }) {
  return (
    <input
      id={id}
      type="checkbox"
      className="mz-vh"
      checked={opcao.marcada}
      disabled={Boolean(opcao.motivo) || undefined}
      onChange={aoAlternar}
      aria-describedby={opcao.motivo ? `${id}-motivo` : undefined}
      aria-label={visivel ? undefined : `${opcao.codigo} ${opcao.nome}`}
    />
  );
}

export function EscolherDisciplinas({
  aberta,
  aoFechar,
  titulo,
  busca,
  aoBuscar,
  filtros,
  grupos,
  aoAlternar,
  aoConfirmar,
  novas,
  vazio,
  aoLimpar,
  acaoExtra,
  rotuloMeta = "Na matriz",
}: {
  aberta: boolean;
  aoFechar: () => void;
  titulo: string;
  busca: string;
  aoBuscar: (valor: string) => void;
  filtros?: ReactNode;
  grupos: GrupoMarcavel[];
  aoAlternar: (chave: string) => void;
  aoConfirmar: () => void;
  novas: number;
  vazio: string;
  aoLimpar?: () => void;
  acaoExtra?: ReactNode;
  rotuloMeta?: string;
}) {
  const faixa = useFaixa();
  const base = useId();
  const total = grupos.reduce((n, g) => n + g.opcoes.length, 0);
  const confirmar = novas > 0 ? `Adicionar ${plural(novas, "disciplina", "disciplinas")}` : "Adicionar";
  const idDe = (g: GrupoMarcavel, o: OpcaoMarcavel) => `${base}-${g.chave}-${o.chave}`;

  const resultados =
    total === 0 ? (
      <Vazio
        texto={aoLimpar ? "Nenhuma disciplina encontrada." : vazio}
        acoes={
          aoLimpar ? (
            <Botao variante="secundario" onClick={aoLimpar}>
              Limpar filtros
            </Botao>
          ) : undefined
        }
      />
    ) : faixa === "celular" ? (
      <div className="mz-escolher-grupos">
        {grupos.map((g) => (
          <section key={g.chave} className="mz-secao" aria-labelledby={`${base}-${g.chave}`}>
            <CabecalhoGrupo id={`${base}-${g.chave}`} titulo={g.titulo} nivel={3} />
            <Lista rotulo={g.titulo}>
              {g.opcoes.map((o) => {
                const id = idDe(g, o);
                return (
                  <label key={o.chave} className={cx("mz-caixa-rotulo", "mz-escolher-opcao", o.motivo && "mz-escolher-opcao--indisponivel")}>
                    <CaixaDaOpcao opcao={o} id={id} aoAlternar={() => aoAlternar(o.chave)} visivel />
                    <span className="mz-caixa" aria-hidden="true">
                      <Icone nome="check" tamanho={14} />
                    </span>
                    <span className="mz-escolher-textos">
                      <span className="mz-cartao-linha-topo">
                        <Marcador cor={o.cor} inativa={o.inativa} />
                        <span className="mz-codigo">{o.codigo}</span>
                        {o.horas ? <span className="mz-cartao-horas">{horas(o.horas)}</span> : null}
                      </span>
                      <span className="mz-cartao-nome">{o.nome}</span>
                      {o.motivo ? (
                        <span className="mz-escolher-motivo" id={`${id}-motivo`}>
                          {o.motivo}
                        </span>
                      ) : o.meta ? (
                        <span className="mz-escolher-motivo">{o.meta}</span>
                      ) : null}
                    </span>
                  </label>
                );
              })}
            </Lista>
          </section>
        ))}
      </div>
    ) : (
      <Tabela
        rotulo={titulo}
        densa
        colunas={[
          { rotulo: "Escolher", oculto: true, largura: 48 },
          { rotulo: "Código", largura: 128 },
          { rotulo: "Disciplina" },
          { rotulo: rotuloMeta, largura: 168 },
          { rotulo: "Carga", largura: 72, alinhar: "right" },
        ]}
        grupos={grupos.map((g) => ({
          chave: g.chave,
          titulo: g.titulo,
          linhas: g.opcoes.map((o) => {
            const id = idDe(g, o);
            return {
              chave: o.chave,
              inativa: Boolean(o.motivo),
              selecionada: o.marcada && !o.motivo,
              celulas: [
                <label key="caixa" className="mz-caixa-rotulo mz-caixa-rotulo--tabela">
                  <CaixaDaOpcao opcao={o} id={id} aoAlternar={() => aoAlternar(o.chave)} />
                  <span className="mz-caixa" aria-hidden="true">
                    <Icone nome="check" tamanho={14} />
                  </span>
                </label>,
                <CelulaCodigo key="codigo" codigo={o.codigo} cor={o.cor} inativa={o.inativa} />,
                <label key="nome" htmlFor={id} className="mz-escolher-celula">
                  <span>{o.nome}</span>
                  {o.motivo ? (
                    <span className="mz-escolher-motivo" id={`${id}-motivo`}>
                      {o.motivo}
                    </span>
                  ) : null}
                </label>,
                o.meta ?? null,
                o.horas ? horas(o.horas) : null,
              ],
            };
          }),
        }))}
      />
    );

  const corpo = (
    <>
      <Busca rotulo="Buscar disciplina" placeholder="Código ou nome" valor={busca} aoMudar={aoBuscar} />
      {filtros}
      {resultados}
      {acaoExtra}
    </>
  );

  if (faixa === "celular") {
    return (
      <Folha
        aberta={aberta}
        aoFechar={aoFechar}
        titulo={titulo}
        altura="cheia"
        sujo={novas > 0}
        rodape={
          <BarraAcao>
            <Botao desabilitado={novas === 0} onClick={aoConfirmar}>
              {confirmar}
            </Botao>
          </BarraAcao>
        }
      >
        {corpo}
      </Folha>
    );
  }
  return (
    <Dialogo
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={titulo}
      largura="formulario"
      sujo={novas > 0}
      acoes={
        <>
          <Botao variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao desabilitado={novas === 0} onClick={aoConfirmar}>
            {confirmar}
          </Botao>
        </>
      }
    >
      {corpo}
    </Dialogo>
  );
}
