"use client";

import { useState, type ReactNode } from "react";

import { Etiqueta, EtiquetaCodigo, Icone, Marca, Marcador, Selo } from "@/components/ds/base";
import { BarraAcao, Botao, BotaoIcone } from "@/components/ds/botao";
import { BotaoFlutuante } from "@/components/ds/botao-flutuante";
import { Dialogo, DialogoConsequencia, Folha, PainelLateral } from "@/components/ds/camadas";
import {
  Alternador,
  Busca,
  CaixaMarcacao,
  CampoArea,
  CampoSelecao,
  CampoTexto,
  GrupoOpcoes,
  OpcaoCartao,
  Segmentado,
  SeletorCor,
} from "@/components/ds/campos";
import { CaixaMarcacaoGrupo } from "@/components/ds/caixa-grupo";
import { CampoSenha } from "@/components/ds/campo-senha";
import { CartaoLinha, CartaoOferta } from "@/components/ds/cartoes";
import { BotaoFiltros, CabecalhoGrupo, CelulaCodigo, CelulaForte, CelulaSelos, Chip, LinhaChips, LinhaLista, Lista, Tabela } from "@/components/ds/listas";
import { MenuAcoes } from "@/components/ds/menu";
import { AcessoRapido, Abas, BarraLateral, CabecalhoConta, CabecalhoPagina, TituloSecao, type DestinoNavegacao } from "@/components/ds/navegacao";
import { BarraInferior, BarraSuperior, NavegadorPeriodos } from "@/components/ds/navegacao-cliente";
import { IndicadorPassos, ListaPassos, Passo } from "@/components/ds/passos";
import { Aviso, ErroCarregamento, Esqueleto, FaixaConexao, FaixaEstado, IndicadorSalvamento, Vazio } from "@/components/ds/retorno";
import { useToast } from "@/components/ds/toast";
import type { CorDs } from "@/lib/cor-disciplina";

import { GaleriaAluno } from "./galeria-aluno";

const DESTINOS_ALUNO: DestinoNavegacao[] = [
  { id: "inicio", rotulo: "Início", icone: "house", href: "/lab/ds#inicio" },
  { id: "matriz", rotulo: "Matriz", icone: "table-cells-large", href: "/lab/ds#matriz" },
  { id: "horarios", rotulo: "Horários", icone: "calendar-days", href: "/lab/ds#horarios" },
  { id: "equivalencias", rotulo: "Equiva­lências", icone: "arrow-right-arrow-left", href: "/lab/ds#equivalencias" },
];

const LATERAL_COORDENACAO: DestinoNavegacao[] = [
  { id: "inicio", rotulo: "Início", icone: "house", href: "#" },
  { id: "matrizes", rotulo: "Matrizes", icone: "table-cells-large", href: "#" },
  { id: "periodos", rotulo: "Ofertas", icone: "calendar-days", href: "#" },
  {
    id: "equivalencias",
    rotulo: "Equivalências",
    icone: "arrow-right-arrow-left",
    href: "#",
    subitens: [
      { id: "internas", rotulo: "Internas", href: "#" },
      { id: "externas", rotulo: "Externas", href: "#" },
      { id: "instituicoes", rotulo: "Instituições", href: "#" },
    ],
  },
  { id: "auditoria", rotulo: "Auditoria", icone: "clock-rotate-left", href: "#" },
];

function Secao({ titulo, id, children }: { titulo: string; id: string; children: ReactNode }) {
  return (
    <section className="mz-secao" aria-labelledby={`lab-${id}`} id={id}>
      <h2 className="mz-titulo-secao-texto" id={`lab-${id}`}>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

export function Galeria() {
  const toast = useToast();
  const [folha, setFolha] = useState(false);
  const [folhaInterna, setFolhaInterna] = useState(false);
  const [dialogo, setDialogo] = useState(false);
  const [consequencia, setConsequencia] = useState<null | "publicar" | "excluir" | "recusa">(null);
  const [nota, setNota] = useState("");
  const [cor, setCor] = useState<CorDs | "">("teal");
  const [visao, setVisao] = useState("lista");
  const [chip, setChip] = useState("todas");
  const [busca, setBusca] = useState("");
  const [marcada, setMarcada] = useState(true);

  return (
    <>
      <BarraSuperior titulo="Componentes" raiz marca subtitulo="Design System MATRIZE" />
      <div className="mz-so-desktop" style={{ padding: "24px 32px 0" }}>
        <CabecalhoPagina
          trilha={[{ rotulo: "Laboratório", href: "/lab/ds" }, { rotulo: "Componentes" }]}
          titulo="Componentes"
          contexto="Design System MATRIZE, versão 11"
          selo="rascunho"
          acoes={
            <>
              <Botao variante="secundario">Dados da matriz</Botao>
              <Botao icone="plus">Nova matriz</Botao>
              <MenuAcoes
                titulo="SI 2026"
                itens={[
                  { rotulo: "Criar nova versão", icone: "copy" },
                  { rotulo: "Arquivar", icone: "box-archive", motivo: "Só matrizes publicadas podem ser arquivadas" },
                  { rotulo: "Excluir matriz", icone: "trash-can", perigo: true },
                ]}
              />
            </>
          }
        />
      </div>
      <main id="conteudo" className="mz-conteudo">
        <Secao titulo="Base" id="base">
          <div className="mz-fila">
            <Marca />
            <Marca assinatura />
          </div>
          <div className="mz-fila">
            <Icone nome="house" />
            <Icone nome="graduation-cap" />
            <Icone nome="triangle-exclamation" rotulo="Atenção" />
            <Marcador cor="teal" />
            <Marcador cor="orange" />
            <Marcador inativa />
            <EtiquetaCodigo>GBC013</EtiquetaCodigo>
            <Etiqueta icone="user">Coordenação</Etiqueta>
          </div>
          <div className="mz-fila">
            {(["aprovada", "cursando", "pode-cursar", "bloqueada", "pendente", "reprovada", "conflito", "na-sua-semana"] as const).map((s) => (
              <Selo key={s} status={s} />
            ))}
          </div>
          <div className="mz-fila">
            {(["rascunho", "publicada", "arquivada", "em-analise", "rejeitada", "inativa"] as const).map((s) => (
              <Selo key={s} status={s} forma="preenchido" />
            ))}
          </div>
        </Secao>

        <Secao titulo="Ações" id="acoes">
          <div className="mz-fila">
            <Botao>Publicar matriz</Botao>
            <Botao variante="secundario" icone="copy">
              Duplicar matriz
            </Botao>
            <Botao variante="terciario">Cancelar</Botao>
            <Botao variante="perigo">Excluir GBC013</Botao>
            <Botao variante="perigo-secundario" icone="trash-can">
              Remover registro
            </Botao>
          </div>
          <div className="mz-fila">
            <Botao carregando>Publicando</Botao>
            <Botao desabilitado>Publicar matriz</Botao>
            <Botao variante="secundario" tamanho="compacto" icone="upload">
              Importar histórico
            </Botao>
            <Botao variante="secundario" tamanho="denso">
              Ver
            </Botao>
            <BotaoIcone icone="pencil" rotulo="Editar" />
            <BotaoIcone icone="trash-can" rotulo="Excluir" tom="perigo" />
          </div>
          <BarraAcao resumo="3 disciplinas selecionadas">
            <Botao variante="secundario">Cancelar</Botao>
            <Botao>Salvar</Botao>
          </BarraAcao>
        </Secao>

        <Secao titulo="Navegação" id="navegacao">
          <AcessoRapido
            itens={[
              { rotulo: "Ver matriz", icone: "table-cells-large", href: "#" },
              { rotulo: "Minha semana", icone: "calendar-days", href: "#", meta: "1 conflito" },
              { rotulo: "Importar histórico", icone: "upload", href: "#" },
              { rotulo: "Equivalências", icone: "arrow-right-arrow-left", href: "#" },
            ]}
          />
          <Abas
            rotulo="Horários"
            ativo="semana"
            itens={[
              { id: "semana", rotulo: "Minha semana", href: "#" },
              { id: "ofertas", rotulo: "Turmas", href: "#", contagem: 42 },
              { id: "conflitos", rotulo: "Conflitos", href: "#", contagem: 1 },
            ]}
          />
          <Segmentado
            rotulo="Visão da matriz"
            rotuloOculto
            name="visao"
            valor={visao}
            aoMudar={setVisao}
            opcoes={[
              { valor: "lista", rotulo: "Lista" },
              { valor: "relacoes", rotulo: "Relações" },
            ]}
          />
          <LinhaChips rolagem rotulo="Status" chaveAtivo={chip}>
            {[
              ["todas", "Todas", 42],
              ["aprovadas", "Aprovadas", 18],
              ["cursando", "Cursando", 2],
              ["pode", "Pode cursar", 5],
              ["bloqueadas", "Bloqueadas", 17],
            ].map(([id, rotulo, n]) => (
              <Chip key={id} rotulo={rotulo} contagem={n} selecionado={chip === id} aoClicar={() => setChip(String(id))} />
            ))}
          </LinhaChips>
          <div className="mz-fila">
            <BotaoFiltros contagem={2} />
            <Busca valor={busca} aoMudar={setBusca} />
          </div>
          <TituloSecao titulo="Seu progresso" acao={{ rotulo: "Ver matriz", href: "#" }} />
          <CabecalhoConta nome="Ana Souza" email="ana@example.com" perfil="Aluno" curso="Sistemas de Informação" />
          <div style={{ display: "flex", minHeight: 360, border: "1px solid var(--borda)" }}>
            <BarraLateral itens={LATERAL_COORDENACAO} ativo="equivalencias" subativo="externas" />
          </div>
        </Secao>

        <Secao titulo="Períodos" id="periodos">
          <NavegadorPeriodos
            itens={Array.from({ length: 8 }, (_, i) => ({ id: `lab-periodo-${i + 1}`, rotulo: `${i + 1}º`, completo: i < 2, vazio: i === 7 }))}
          />
          {Array.from({ length: 3 }, (_, i) => (
            <section key={i} id={`lab-periodo-${i + 1}`}>
              <CabecalhoGrupo titulo={`${i + 1}º período`} totais="5 disciplinas · 300 h" />
              <Lista>
                <CartaoLinha codigo="GBC001" nome="Algoritmos I" horas={60} cor="blue" status="aprovada" href="#" />
                <CartaoLinha codigo="GBC002" nome="Cálculo I" horas={60} cor="orange" status="cursando" meta="1 pré-requisito" href="#" />
                <CartaoLinha codigo="GBC003" nome="Álgebra Linear" horas={60} cor="teal" relacao="recomendado" meta="Recomendado antes" href="#" />
                <CartaoLinha codigo="GBC004" nome="Introdução a Sistemas de Informação" horas={60} inativa href="#" />
              </Lista>
            </section>
          ))}
        </Secao>

        <Secao titulo="Listas" id="listas">
          <Lista rotulo="Próximos passos">
            <LinhaLista icone="triangle-exclamation" tom="perigo" titulo="1 conflito na sua semana de 2026/1" href="#" chevron />
            <LinhaLista
              icone="circle"
              titulo="Veja as turmas que você pode cursar"
              meta="5 obrigatórias com turma em 2026/1."
              href="#"
              chevron
            />
            <LinhaLista
              titulo="Sistemas de Informação"
              meta="Matriz SI 2024 · 42 disciplinas"
              selo="publicada"
              menu={<MenuAcoes titulo="SI 2024" itens={[{ rotulo: "Dados da matriz", icone: "pencil" }, { rotulo: "Excluir", icone: "trash-can", perigo: true }]} />}
            />
            <LinhaLista titulo="Engenharia de Software" meta="Desativado em 2025" inativa />
          </Lista>
          <CartaoOferta
            codigo="GBC013"
            turma="A"
            nome="Análise de Algoritmos"
            horas={60}
            carater="obrigatoria"
            horarios="Seg 08:00–10:00 · Qua 10:00–12:00"
            sala="1B-101"
            docente="Profa. Lima"
            vagas={40}
            cor="indigo"
            conflito="Conflita com GBC005 08:00–10:00"
            acao={<Botao variante="secundario" tamanho="compacto">Trocar turma</Botao>}
            naSemana
          />
          <Tabela
            rotulo="Coordenações"
            colunas={[{ rotulo: "Código", largura: 120 }, { rotulo: "Curso" }, { rotulo: "Status" }, { rotulo: "Ações", oculto: true, alinhar: "right" }]}
            grupos={[
              {
                chave: "ufu",
                titulo: "Universidade Federal de Uberlândia",
                totais: "2 cursos",
                linhas: [
                  {
                    chave: "si",
                    celulas: [
                      <CelulaCodigo key="c" codigo="SI" cor="blue" />,
                      <CelulaForte key="f" texto="Sistemas de Informação" sub="Ana Souza" />,
                      <CelulaSelos key="s">
                        <Selo status="publicada" />
                        <Selo status="rascunho" />
                      </CelulaSelos>,
                      <MenuAcoes key="m" pequeno itens={[{ rotulo: "Editar", icone: "pencil" }]} />,
                    ],
                  },
                  { chave: "bcc", inativa: true, celulas: [<CelulaCodigo key="c" codigo="BCC" inativa />, "Ciência da Computação", <Selo key="s" status="inativo" />, null] },
                ],
              },
            ]}
          />
        </Secao>

        <Secao titulo="Campos" id="campos">
          <form className="mz-formulario" onSubmit={(e) => e.preventDefault()}>
            <CampoTexto rotulo="Nome da matriz" name="nome" valorInicial="SI 2026" ajuda="Aparece para os alunos." />
            <div className="mz-campos-par">
              <CampoTexto rotulo="Código" name="codigo" valorInicial="GBC013" bloqueado="Matriz publicada: o código não muda." />
              <CampoTexto rotulo="Carga horária" tipo="numero" name="ch" valorInicial="60" sufixo="h" erro="Informe a carga horária." />
            </div>
            <CampoSelecao
              rotulo="Turno"
              name="turno"
              opcional
              opcoes={[
                { valor: "INTEGRAL", rotulo: "Integral" },
                { valor: "NOTURNO", rotulo: "Noturno" },
              ]}
            />
            <CampoArea rotulo="Ementa" name="ementa" opcional linhas={3} />
            <CampoSenha rotulo="Senha" name="senha" autoComplete="new-password" ajuda="Pelo menos 8 caracteres." />
            <CaixaMarcacao rotulo="Mostrar disciplinas inativas" marcada={marcada} aoMudar={setMarcada} />
            <div className="mz-fila">
              <CaixaMarcacaoGrupo rotulo="Importar FACOM31102 (parte das turmas)" marcada={false} mista aoMudar={() => undefined} />
              <span className="mz-texto">Caixa de grupo, com parte marcada</span>
            </div>
            <Alternador rotulo="Notificar por email" descricao="Quando uma matriz for publicada." marcadaInicial />
            <GrupoOpcoes legenda="Tipo de oferta">
              <OpcaoCartao name="tipo" value="regular" rotulo="Regular" descricao="Semestre letivo." marcadaInicial />
              <OpcaoCartao name="tipo" value="especial" rotulo="Especial" descricao="Férias ou intensivo." />
            </GrupoOpcoes>
            <SeletorCor valor={cor} aoMudar={setCor} />
            <Segmentado
              rotulo="Exibir"
              name="exibir"
              valorInicial="semana"
              opcoes={[
                { valor: "dia", rotulo: "Dia" },
                { valor: "semana", rotulo: "Semana" },
                { valor: "mes", rotulo: "Mês", desabilitada: true },
              ]}
            />
          </form>
        </Secao>

        <Secao titulo="Retorno" id="retorno">
          <FaixaEstado acao={<Botao variante="secundario" tamanho="compacto">Publicar</Botao>}>Rascunho: os alunos ainda não veem esta matriz.</FaixaEstado>
          <Aviso tom="info" titulo="Importação pendente de conferência" texto="12 turmas vieram do PDF de 08/10." />
          <Aviso tom="atencao" texto="3 disciplinas sem pré-requisito cadastrado." />
          <Aviso tom="perigo" titulo="Não foi possível salvar" texto="Tente de novo em alguns segundos." />
          <Aviso tom="sucesso" texto="Matriz publicada." />
          <Vazio texto="Nenhuma turma nesta oferta." acoes={<><Botao tamanho="compacto">Nova turma</Botao><Botao variante="secundario" tamanho="compacto">Importar de PDF</Botao></>} />
          <ErroCarregamento texto="O servidor não respondeu." tentarDeNovo={<Botao tamanho="compacto" icone="arrows-rotate">Tentar de novo</Botao>} />
          <Esqueleto forma="lista" linhas={3} />
          <FaixaConexao />
          <div className="mz-fila">
            <IndicadorSalvamento estado="salvando" />
            <IndicadorSalvamento estado="salvo" hora="14:32" />
            <IndicadorSalvamento estado="nao-salvo" aoTentarDeNovo={() => undefined} aoDescartar={() => undefined} />
          </div>
        </Secao>

        <Secao titulo="Primeiros passos" id="passos">
          <ListaPassos rotulo="Exemplo de primeiros passos">
            <Passo numero={1} titulo="Criar a matriz curricular" estado="feito" detalhe="SI 2026." />
            <Passo
              numero={2}
              titulo="Cadastrar disciplinas e pré-requisitos"
              texto="O PDF não traz pré-requisitos; cadastre-os na folha de cada disciplina."
              estado="atual"
              detalhe="SI 2026: 32 disciplinas, 0 pré-requisitos."
              acoes={[
                { rotulo: "Abrir a matriz", href: "#passos" },
                { rotulo: "Importar de PDF", href: "#passos-pdf" },
              ]}
            />
            <Passo
              numero={3}
              titulo="Publicar a matriz"
              texto="Publicada, a matriz aparece para os alunos e libera as turmas."
              estado="bloqueado"
              motivo="Disponível quando a matriz tiver ao menos uma disciplina."
            />
          </ListaPassos>
          <div className="mz-caminho">
            <IndicadorPassos
              rotulo="Exemplo de caminho em passos"
              ativo={2}
              passos={[
                { numero: 1, rotulo: "Curso e matriz", estado: "feito" },
                { numero: 2, rotulo: "Histórico", estado: "atual" },
                { numero: 3, rotulo: "Semana", estado: "bloqueado" },
              ]}
            />
          </div>
        </Secao>

        <GaleriaAluno />

        <Secao titulo="Camadas e toast" id="camadas">
          <div className="mz-fila">
            <Botao variante="secundario" onClick={() => setFolha(true)}>
              Abrir folha
            </Botao>
            <Botao variante="secundario" onClick={() => setDialogo(true)}>
              Abrir diálogo
            </Botao>
            <Botao variante="secundario" onClick={() => setConsequencia("publicar")}>
              Publicar matriz
            </Botao>
            <Botao variante="perigo-secundario" onClick={() => setConsequencia("excluir")}>
              Excluir matriz
            </Botao>
            <Botao variante="perigo-secundario" onClick={() => setConsequencia("recusa")}>
              Excluir curso
            </Botao>
            <Botao variante="terciario" onClick={() => toast.mostrar({ texto: "Matriz publicada." })}>
              Toast
            </Botao>
            <Botao
              variante="terciario"
              onClick={() => toast.mostrar({ texto: "Registro removido.", acao: { rotulo: "Desfazer", aoClicar: () => toast.mostrar({ texto: "Registro de volta." }) } })}
            >
              Toast com Desfazer
            </Botao>
            <Botao variante="terciario" onClick={() => toast.mostrar({ texto: "Não foi possível salvar.", erro: true })}>
              Toast de erro
            </Botao>
          </div>
          <div className="mz-so-desktop" style={{ display: "flex", minHeight: 320, border: "1px solid var(--borda)" }}>
            <div style={{ flex: 1, padding: 16 }}>Lista ao lado do painel</div>
            <PainelLateral titulo="Análise de Algoritmos" sobre="GBC013" aoFechar={() => undefined}>
              <p className="mz-paragrafo">Painel lateral não modal, a partir de 1280 px.</p>
            </PainelLateral>
          </div>
        </Secao>
      </main>

      <BotaoFlutuante rotulo="Nova matriz" onClick={() => setFolha(true)} />
      <BarraInferior itens={DESTINOS_ALUNO} ativo="inicio" aoAbrirMais={() => setFolha(true)} />

      <Folha
        aberta={folha}
        aoFechar={() => {
          setFolha(false);
          setNota("");
        }}
        titulo="Análise de Algoritmos"
        subtitulo="GBC013 · 60 h"
        sujo={nota.length > 0}
        rodape={
          <BarraAcao>
            <Botao variante="secundario" onClick={() => setFolhaInterna(true)}>
              Ver turmas
            </Botao>
            <Botao
              onClick={() => {
                setNota("");
                setFolha(false);
                toast.mostrar({ texto: "Histórico salvo." });
              }}
            >
              Salvar
            </Botao>
          </BarraAcao>
        }
      >
        <div className="mz-formulario">
          <CampoTexto rotulo="Nota" tipo="numero" valor={nota} aoMudar={setNota} ajuda="Digite algo e tente fechar: a folha pergunta antes." />
          <p className="mz-paragrafo">Esc, o ✕, o véu e o voltar do navegador fecham a folha.</p>
        </div>
      </Folha>
      <Folha aberta={folhaInterna} aoFechar={() => setFolhaInterna(false)} aoVoltar={() => setFolhaInterna(false)} titulo="Turmas de GBC013" altura="cheia">
        <p className="mz-paragrafo">Folha dentro de folha: a seta volta um nível.</p>
      </Folha>
      <Dialogo
        aberta={dialogo}
        aoFechar={() => setDialogo(false)}
        titulo="Dados da matriz"
        largura="detalhe"
        acoes={
          <>
            <Botao variante="secundario" onClick={() => setDialogo(false)}>
              Cancelar
            </Botao>
            <Botao onClick={() => setDialogo(false)}>Salvar</Botao>
          </>
        }
      >
        <CampoTexto rotulo="Nome" valorInicial="SI 2026" />
      </Dialogo>
      <DialogoConsequencia
        aberta={consequencia === "publicar"}
        aoFechar={() => setConsequencia(null)}
        titulo='Publicar a matriz "SI 2026"?'
        consequencias={[
          "quem escolher esta matriz no perfil passa a vê‑la",
          "código, carga horária, tipo e pré-requisitos ficam bloqueados",
          "para mudar a estrutura depois, será preciso criar nova versão",
        ]}
        confirmar="Publicar matriz"
        aoConfirmar={async () => {
          await new Promise((r) => setTimeout(r, 600));
          toast.mostrar({ texto: "Matriz publicada." });
          return { ok: true };
        }}
      />
      <DialogoConsequencia
        aberta={consequencia === "excluir"}
        aoFechar={() => setConsequencia(null)}
        titulo='Excluir a matriz "SI 2026"?'
        consequencias={["as 42 disciplinas e os pré-requisitos saem junto"]}
        irreversivel
        tom="perigo"
        digitar="SI 2026"
        confirmar="Excluir matriz"
        aoConfirmar={async () => ({ erro: "Exemplo de erro: a exclusão falhou." })}
      />
      <DialogoConsequencia
        aberta={consequencia === "recusa"}
        aoFechar={() => setConsequencia(null)}
        titulo='Excluir o curso "Sistemas de Informação"?'
        recusa="Há 120 alunos com histórico neste curso."
        saida={{ rotulo: "Desativar curso", aoClicar: () => setConsequencia(null) }}
        confirmar="Excluir curso"
        aoConfirmar={() => undefined}
      />
    </>
  );
}
