"use client";

import { useState, type ReactNode } from "react";

import {
  Agenda,
  ItemConflito,
  SeletorDias,
  SemanaEmLista,
  type BlocoAgenda,
  type DiaOuSemana,
  type FaixaAgenda,
} from "@/components/ds/agenda";
import { Alternativa, AlternativaComDetalhe, Bandeja, EstadoAlternativa, GrupoAlternativas } from "@/components/ds/bandeja";
import { Selo } from "@/components/ds/base";
import { Botao } from "@/components/ds/botao";
import { CartaoOferta } from "@/components/ds/cartoes";
import {
  CaminhoCritico,
  CartaoNo,
  CartaoQuadro,
  GrafoFoco,
  ProgressoCurso,
  type ItemRelacao,
  type ProgressoDoCurso,
} from "@/components/ds/curso";
import { ComparacaoEquivalencia } from "@/components/ds/equivalencia";
import { GrafoCanvas } from "@/components/ds/grafo-canvas";
import { EnvioArquivo, PassosImportacao } from "@/components/ds/importacao";
import { Chip, LinhaChips, Lista, SecaoRecolhivel } from "@/components/ds/listas";
import type { Dia } from "@/components/ds/util";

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

const PROGRESSO: ProgressoDoCurso = {
  horasCumpridas: 1320,
  horasCursando: 120,
  exigida: { total: 3000, obrigatorias: 2700, optativas: 180, complementares: 120, foraDaGrade: 0 },
  obrigatorias: { total: 42, aprovadas: 18, cursando: 2, horasAprovadas: 1260 },
  optativas: { horasAprovadas: 60, horasCursando: 0 },
};

const BLOCOS: BlocoAgenda[] = [
  { chave: "1", dia: "Seg", inicio: "08:00", fim: "10:00", codigo: "GSI011", nome: "Estruturas de Dados", turma: "A", sala: "Bloco 1B-101", cor: "teal" },
  { chave: "2", dia: "Seg", inicio: "09:00", fim: "10:40", codigo: "GSI013", nome: "Banco de Dados", turma: "B", sala: "Bloco 1B-204", cor: "violet", conflito: "Conflita com GSI011 Estruturas de Dados (08:00–10:00)" },
  { chave: "3", dia: "Qua", inicio: "14:00", fim: "15:40", codigo: "GSI015", nome: "Redes de Computadores", turma: "A", sala: "Bloco 3N-110", cor: "sky", bloqueada: true },
  { chave: "4", dia: "Sex", inicio: "19:00", fim: "20:40", codigo: "GSI020", nome: "Engenharia de Software", turma: "U", sala: "Bloco 1B-302", cor: "amber" },
];

const SEMANA_EM_LISTA: Array<{ dia: Dia; faixas: FaixaAgenda[] }> = [
  { dia: "Seg", faixas: [{ inicio: "08:00", fim: "10:40", blocos: [BLOCOS[0]!, BLOCOS[1]!], conflito: true }] },
  { dia: "Qua", faixas: [{ inicio: "14:00", fim: "15:40", blocos: [BLOCOS[2]!], conflito: false }] },
  { dia: "Sex", faixas: [{ inicio: "19:00", fim: "20:40", blocos: [BLOCOS[3]!], conflito: false }] },
];

const BLOCOS_PREVIA: BlocoAgenda[] = [
  {
    chave: "g1",
    dia: "Seg",
    inicio: "19:00",
    fim: "20:40",
    codigo: "GSI011",
    nome: "Estruturas de Dados",
    grupo: {
      rotulo: "Conflito de horário na segunda, 19:00 a 20:40: GSI011 Estruturas de Dados, Turma A, e GSI013 Banco de Dados, Turma B",
      itens: [
        { chave: "g1a", codigo: "GSI011", turma: "A" },
        { chave: "g1b", codigo: "GSI013", turma: "B" },
      ],
    },
  },
  { chave: "p1", dia: "Qua", inicio: "19:00", fim: "20:40", codigo: "GSI013", nome: "Banco de Dados", turma: "A", sala: "Bloco 1B-204", cor: "violet", previa: "entra" },
  { chave: "p2", dia: "Qui", inicio: "20:50", fim: "22:30", codigo: "GSI013", nome: "Banco de Dados", turma: "B", sala: "Bloco 1B-204", cor: "violet", previa: "sai" },
  { chave: "p3", dia: "Sex", inicio: "19:00", fim: "20:40", codigo: "GSI020", nome: "Engenharia de Software", turma: "U", sala: "Bloco 1B-302", cor: "amber", nota: "GSI013 sai" },
  { chave: "p4", dia: "Ter", inicio: "14:00", fim: "15:40", codigo: "GSI023", nome: "Sistemas Operacionais", turma: "A", cor: "teal", previa: "entra" },
];

const ANTES: ItemRelacao[] = [
  { chave: "a1", codigo: "GSI005", nome: "Algoritmos II", cor: "rose", status: "reprovada", relacao: "obrigatorio", horas: 60 },
  { chave: "a2", codigo: "GSI009", nome: "Estrutura de Dados", cor: "teal", status: "aprovada", relacao: "obrigatorio", horas: 60 },
];
const FOCO: ItemRelacao = { chave: "f", codigo: "GSI013", nome: "Análise de Algoritmos", cor: "violet", status: "cursando", horas: 60 };
const DEPOIS: ItemRelacao[] = [
  { chave: "d1", codigo: "GSI020", nome: "Projeto de Algoritmos", cor: "amber", status: "bloqueada", relacao: "obrigatorio", horas: 60 },
];

export function GaleriaAluno() {
  const [dia, setDia] = useState<DiaOuSemana>("Seg");
  const [cadeia, setCadeia] = useState(0);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(() => new Set(["p1"]));
  const [equivalenteAberto, setEquivalenteAberto] = useState(true);
  const alternar = (chave: string) =>
    setAbertas((atuais) => {
      const novas = new Set(atuais);
      if (!novas.delete(chave)) novas.add(chave);
      return novas;
    });
  const adicionar = (
    <Botao variante="secundario" tamanho="compacto" icone="plus">
      Adicionar
    </Botao>
  );

  return (
    <>
      <Secao titulo="Curso e matriz" id="curso">
        <ProgressoCurso variante="completo" progresso={PROGRESSO} podeCursar={5} hrefPodeCursar="#curso" />
        <ProgressoCurso progresso={PROGRESSO} />
        <div className="mz-fila">
          <CartaoQuadro codigo="GSI013" nome="Análise de Algoritmos" horas={60} cor="violet" status="cursando" destaque="selecionada" />
          <CartaoQuadro codigo="GSI005" nome="Algoritmos II" horas={60} cor="rose" status="reprovada" destaque="antes" />
          <CartaoQuadro codigo="GSI020" nome="Projeto de Algoritmos" horas={60} cor="amber" status="bloqueada" destaque="depois" />
        </div>
        <div className="mz-fila">
          <CartaoNo codigo="GSI013" nome="Análise de Algoritmos" cor="violet" status="cursando" foco />
          <CartaoNo codigo="GSI001" nome="Lógica" cor="lime" status="aprovada" fora />
        </div>
        <GrafoFoco antes={ANTES} foco={FOCO} depois={DEPOIS} />
        <CaminhoCritico
          cadeias={[
            { rotulo: "1ª", total: "360 h" },
            { rotulo: "2ª", total: "300 h" },
          ]}
          ativa={cadeia}
          aoTrocar={setCadeia}
          itens={cadeia === 0 ? [...ANTES, FOCO, ...DEPOIS] : [ANTES[1]!, FOCO]}
          resumo={cadeia === 0 ? "4 disciplinas · 240 h" : "2 disciplinas · 120 h"}
        />
        <GrafoCanvas
          largura={696}
          altura={256}
          alturaVisivel={300}
          colunas={[
            { rotulo: "1º", x: 28 },
            { rotulo: "2º", x: 260 },
            { rotulo: "3º", x: 492 },
          ]}
          nos={[
            { id: "a", codigo: "GSI005", nome: "Algoritmos II", cor: "rose", status: "reprovada", x: 28, y: 40, realce: "cadeia" },
            { id: "b", codigo: "GSI009", nome: "Estrutura de Dados", cor: "teal", status: "aprovada", x: 28, y: 148, realce: "cadeia" },
            { id: "c", codigo: "GSI013", nome: "Análise de Algoritmos", cor: "violet", status: "cursando", x: 260, y: 40, foco: true },
            { id: "e", codigo: "GSI016", nome: "Banco de Dados", cor: "lime", status: "aprovada", x: 260, y: 148, fora: true },
            { id: "d", codigo: "GSI020", nome: "Projeto de Algoritmos", cor: "amber", status: "bloqueada", x: 492, y: 40, realce: "cadeia" },
          ]}
          arestas={[
            { chave: "ac", de: "a", para: "c", tipo: "obrigatorio", realce: "cadeia" },
            { chave: "bc", de: "b", para: "c", tipo: "obrigatorio", realce: "cadeia" },
            { chave: "cd", de: "c", para: "d", tipo: "obrigatorio", realce: "cadeia" },
          ]}
        />
      </Secao>

      <Secao titulo="Semana" id="semana">
        <SeletorDias ativo={dia} aulas={["Seg", "Qua", "Sex"]} conflitos={["Seg"]} aoEscolher={setDia} />
        <Agenda modo="dia" dia={dia === "Semana" ? "Seg" : dia} blocos={BLOCOS} horaInicio="07:00" horaFim="21:00" alturaHora={64} rotulo="Agenda do dia" />
        <Agenda modo="semana-compacta" blocos={BLOCOS} horaInicio="07:00" horaFim="21:00" rotulo="Semana compacta" />
        <div className="mz-so-desktop">
          <Agenda modo="semana" blocos={BLOCOS} horaInicio="07:00" horaFim="21:00" alturaHora={48} conflitosLargos rotulo="Semana" />
        </div>
        <div className="mz-so-desktop">
          <Agenda
            modo="semana"
            blocos={BLOCOS_PREVIA}
            horaInicio="19:00"
            horaFim="23:00"
            dias={["Seg", "Ter", "Qua", "Qui", "Sex"]}
            alturaHora={48}
            rotulo="Prévia da semana"
          />
        </div>
        <Agenda modo="lista" blocos={BLOCOS.filter((b) => b.dia === "Seg")} rotulo="Aulas de hoje" />
        <SemanaEmLista dias={SEMANA_EM_LISTA} hoje="Seg" nivel={3} idBase="lab-semana" aoAbrirBloco={() => undefined} />
        <ItemConflito
          quando="Segunda, 09:00–10:00"
          ofertas={[
            { chave: "1", codigo: "GSI011", turma: "A", nome: "Estruturas de Dados", detalhe: "Seg 08:00–10:00", cor: "teal" },
            { chave: "2", codigo: "GSI013", turma: "B", nome: "Banco de Dados", detalhe: "Seg 09:00–10:40", cor: "violet" },
          ]}
          acoes={
            <>
              <Botao variante="secundario" tamanho="compacto" icone="arrow-right-arrow-left">
                Trocar turma de GSI013
              </Botao>
              <Botao variante="secundario" tamanho="compacto">
                Remover GSI011
              </Botao>
            </>
          }
        />
        <ItemConflito
          quando="Terça e Quinta, 19:00–20:40"
          ofertas={[
            { chave: "1", codigo: "GSI006", turma: "S", nome: "Estrutura de Dados 1", detalhe: "Ter, Qui 19:00–20:40", cor: "teal" },
            { chave: "2", codigo: "GSI011", turma: "S", nome: "Banco de Dados 1", detalhe: "Ter, Qui 19:00–20:40", cor: "violet" },
            { chave: "3", codigo: "GSI013", turma: "S", nome: "Interação Humano-Computador", detalhe: "Ter, Qui 19:00–20:40", cor: "amber" },
          ]}
        />
        <ItemConflito tipo="sala" recurso="Bloco 1B-101" quando="Terça, 14:00–15:40" ofertas={[{ chave: "1", codigo: "GSI030", turma: "A", nome: "Sistemas Operacionais" }, { chave: "2", codigo: "GSI031", turma: "A", nome: "Compiladores" }]} />
        <div className="mz-recolhiveis">
          <SecaoRecolhivel id="lab-p1" titulo="1º período" contagem="2 turmas" aberta={abertas.has("p1")} aoAlternar={() => alternar("p1")}>
            <Lista rotulo="1º período">
              <CartaoOferta
                codigo="GSI016"
                turma="S"
                nome="Programação Lógica"
                cor="sky"
                horarios="Ter, Qui 19:00–20:40"
                conflito={[{ chave: "1", codigo: "GSI006", nome: "Estrutura de Dados 1", quando: "Ter, Qui 19:00–20:40" }]}
                acao={adicionar}
              />
              <CartaoOferta
                codigo="GSI018"
                turma="S"
                nome="Sistemas Distribuídos"
                cor="rose"
                horarios="Qua 20:50–22:30 · Qui 19:00–20:40"
                conflito={[
                  { chave: "1", codigo: "GSI007", nome: "Programação Funcional", quando: "Qua 20:50–22:30 · Qui 19:00–20:40" },
                  { chave: "2", codigo: "GSI012", nome: "Sistemas Operacionais", quando: "Qua 20:50–22:30" },
                  { chave: "3", codigo: "GSI014", nome: "Engenharia de Requisitos", quando: "Qui 19:00–20:40" },
                ]}
                acao={adicionar}
              />
            </Lista>
          </SecaoRecolhivel>
          <SecaoRecolhivel id="lab-p2" titulo="2º período" contagem="1 turma" aberta={abertas.has("p2")} aoAlternar={() => alternar("p2")}>
            <Lista rotulo="2º período">
              <CartaoOferta codigo="GSI020" turma="U" nome="Engenharia de Software" cor="amber" horarios="Sex 19:00–20:40" acao={adicionar} />
            </Lista>
          </SecaoRecolhivel>
        </div>
        <div className="mz-so-desktop">
          <Bandeja
            titulo="Onde mais cursar GSI023 Redes de Computadores"
            aoFechar={() => undefined}
            rotuloFechar="Fechar onde mais cursar"
            acoes={
              <LinhaChips rotulo="Turmas em conflito">
                <Chip rotulo="GSI023" selecionado aoClicar={() => undefined} />
                <Chip rotulo="GSI035" selecionado={false} aoClicar={() => undefined} />
              </LinhaChips>
            }
          >
            <div className="mz-onde-colunas">
              <GrupoAlternativas id="lab-onde-turmas" titulo="Turmas">
                <Alternativa
                  rotulo="Turma S"
                  horarios="Ter 20:50–22:30 · Sex 19:00–20:40"
                  estado={<EstadoAlternativa choques={[{ chave: "1", codigo: "GSI035", nome: "Auditoria e Segurança da Informação", quando: "Ter 20:50–22:30" }]} />}
                  extra={<Selo status="na-sua-semana" />}
                />
                <Alternativa
                  rotulo="Turma T"
                  horarios="Seg 19:00–20:40 · Qua 20:50–22:30"
                  estado={<EstadoAlternativa choques={null} />}
                  acao={
                    <Botao variante="secundario" tamanho="denso" icone="arrow-right-arrow-left">
                      Trocar
                    </Botao>
                  }
                />
              </GrupoAlternativas>
              <GrupoAlternativas id="lab-onde-equivalentes" titulo="Equivalentes" nota="Aproveitamento sujeito à coordenação. Pré-requisitos não verificados.">
                <AlternativaComDetalhe
                  id="lab-onde-gbc066"
                  rotulo="GBC066 · Turma C"
                  horarios="Seg, Ter 16:50–18:30"
                  estado={<EstadoAlternativa choques={null} />}
                  aberta={equivalenteAberto}
                  aoAlternar={() => setEquivalenteAberto((a) => !a)}
                  detalhe={
                    <>
                      <li>Arquitetura de Redes TCP/IP · Ciência da Computação</li>
                      <li>60 h · Bloco 1B-204 · 40 vagas</li>
                      <li>A matrícula segue as regras e as vagas do curso da turma.</li>
                    </>
                  }
                  acao={
                    <Botao variante="secundario" tamanho="denso" icone="arrow-right-arrow-left" aria-label="Trocar GSI023 por GBC066, turma C">
                      Trocar
                    </Botao>
                  }
                />
                <AlternativaComDetalhe
                  id="lab-onde-gbc083"
                  rotulo="GBC083 · Turma C"
                  horarios="Ter 20:50–22:30"
                  estado={<EstadoAlternativa choques={[{ chave: "1", codigo: "GSI035", nome: "Auditoria e Segurança da Informação", quando: "Ter 20:50–22:30" }]} />}
                  extra={<Selo rotulo="Cheia" tom="atencao" prefixo="" />}
                  aberta={false}
                  aoAlternar={() => undefined}
                  detalhe={<li>Segurança da Informação · Ciência da Computação</li>}
                  acao={
                    <Botao variante="secundario" tamanho="denso" icone="arrow-right-arrow-left" aria-label="Trocar GSI023 por GBC083, turma C">
                      Trocar
                    </Botao>
                  }
                />
              </GrupoAlternativas>
            </div>
          </Bandeja>
        </div>
      </Secao>

      <Secao titulo="Importação e equivalência" id="importacao">
        <PassosImportacao atual={1} passos={["Enviar PDF", "Conferir", "Aplicar"]} />
        <EnvioArquivo arquivo={arquivo} aoEscolher={setArquivo} area />
        <EnvioArquivo aoEscolher={() => undefined} erro="O PDF não tem texto selecionável." oQueFazer="Baixe o histórico de novo pelo portal e envie o arquivo original." />
        <ComparacaoEquivalencia
          origem={{
            contexto: "Sistemas de Informação · SI 2024",
            disciplinas: [{ chave: "o", codigo: "GSI011", nome: "Estruturas de Dados", horas: 60, cor: "teal", carater: "Obrigatória", periodo: "2º período", ementa: "Listas, pilhas, filas, árvores e tabelas de dispersão." }],
          }}
          equivalente={{
            contexto: "Ciência da Computação · BCC 2023",
            disciplinas: [
              { chave: "e1", codigo: "FACOM31102", nome: "Estruturas de Dados I", horas: 30, cor: "sky", carater: "Obrigatória", ementa: null },
              { chave: "e2", codigo: "FACOM31103", nome: "Estruturas de Dados II", horas: 30, cor: "indigo", carater: "Obrigatória" },
            ],
          }}
          cobertura={{ percentual: 100, texto: "Cumpre 60 h para aproveitar 60 h." }}
          rotuloOrigem="Para aproveitar"
          rotuloEquivalente="Precisa cumprir"
        />
        <ComparacaoEquivalencia
          orientacao="adaptavel"
          rotuloOrigem="Para aproveitar"
          rotuloEquivalente="O aluno precisa cumprir"
          rotuloSeta="exige"
          origem={{
            contexto: "Sistemas de Informação · SI 2024",
            disciplinas: [{ chave: "o", codigo: "GBC001", nome: "Algoritmos I", horas: 60, cor: "blue", carater: "Obrigatória", periodo: "1º período", ementa: "Algoritmos, tipos de dados e estruturas de controle." }],
          }}
          equivalente={{
            contexto: "Ciência da Computação · BCC 2023",
            disciplinas: [{ chave: "e", codigo: "FACOM31102", nome: "Introdução à Ciência da Computação", horas: 30, cor: "sky", carater: "Obrigatória", periodo: "1º período", ementa: null }],
          }}
          cobertura={{ percentual: 50, texto: "Cumpre 30 h para aproveitar 60 h." }}
        />
      </Secao>
    </>
  );
}
