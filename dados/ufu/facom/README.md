# Dados oficiais da FACOM/UFU

Dados coletados de fontes oficiais da UFU e da FACOM para carregar o banco do MATRIZE. Nenhum dado é
inventado: campo ausente ou ilegível fica `null`, e o registro fica `PENDENTE_CONFERENCIA` até
alguém conferir com a fonte.

Para importar: `pnpm db:facom` (prévia) e `pnpm db:facom:aplicar`.

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `cursos.json` | Cursos de graduação da FACOM, com a fonte de cada um |
| `fichas/<grade>/<codigo>.json` | Uma ficha de componente curricular por arquivo: nome, unidade, cargas, ementa, objetivos e bibliografia |
| `grades/<slug>.json` | Estrutura de um currículo (períodos, tipo e pré-requisitos), que aponta para as fichas pelo código |
| `equivalencias/*.json` | Equivalências oficiais entre currículos; `itens: []` quer dizer que a fonte foi procurada e não trouxe nenhuma |
| `quadros/ofertas-*.json` | Turmas e horários de 2026/2 do BSI e do BSI de Monte Carmelo, transcritos dos quadros de horários; grava com `pnpm db:ofertas-quadro:aplicar` |
| `quadros/equivalencias-bsi-antigo.json` | Pares de uma disciplina só do quadro de equivalências do BSI, currículo antigo (FACOM/UFU, 23/07/2026), entre a matriz BSI 2016-1 e o BCC. O `db:facom` não lê; grava com `pnpm db:equivalencias-bsi:aplicar` |
| `relatorios-sie/` | Cópia bruta do relatório de currículo, gravada pelo `pnpm coleta:curriculo` para registrar a origem; o importador não lê |
| `fontes/` | PDFs oficiais baixados, fora do git |
| `fontes.lock.json` | Manifesto dos PDFs: endereço, sha256 e data da coleta |

A validação está em `scripts/importar-facom/schema.ts` (Zod). A mesma ficha pode servir a várias
grades; código repetido com conteúdo diferente pede o campo `versao` (`"GBC043@2012-1"`).

## Regras de coleta

1. Só fontes oficiais da UFU e da FACOM: páginas institucionais, fichas em
   `facom.ufu.br/system/files/conteudo/`, PPCs e resoluções.
2. Todo arquivo declara a `fonte`: endereço, documento, data e método de coleta.
3. Transcrição ou OCR entra como `PENDENTE_CONFERENCIA` e só passa a `OFICIAL_CONFERIDO` depois de
   alguém conferir com o documento.
4. PDF baixado vai para `fontes/` e ganha entrada no `fontes.lock.json`.
5. Divergência entre fontes oficiais nunca é corrigida em silêncio: vale a fonte mais forte (PPC ou
   ficha), e o conflito fica registrado em `observacoesColeta`.

## Grade nova

1. Baixar a página oficial de fichas da grade para `fontes/<slug>/_pagina-fichas.html` e gerar
   `fontes/<slug>/_inventario.json`, com código, nome, período, tipo e endereço de cada item.
2. Baixar os PDFs das fichas (`fontes/<slug>/<codigo>.pdf`) e registrar cada um no
   `fontes.lock.json`, com endereço, sha256 e data.
3. Fichas digitais do SEI: `pnpm exec tsx scripts/coleta-facom/extrair-ficha-pdf.ts --grade <slug>`
   gera os JSONs em `fichas/<slug>/`. Fichas escaneadas são transcritas à mão, com `null` no que não
   dá para ler.
4. Escrever `grades/<slug>.json`, com períodos e tipos da página e pré-requisitos do fluxo curricular
   oficial ou das fichas, nunca deduzidos. Quando houver o relatório 11.02.01.99.13, ele vale mais
   que o fluxograma (veja abaixo): traz período, tipo, cargas e pré-requisitos em texto.
5. Conferir e importar: `pnpm db:facom -- --verificar`, depois `pnpm db:facom` e, por fim,
   `pnpm db:facom:aplicar`.

## Relatório de currículo (11.02.01.99.13)

O relatório "Currículo dos Cursos - UFU (por curso e situação da versão)" é a fonte principal da
estrutura de um currículo: período, código, nome, tipo, situação, cargas teórica, prática e total,
unidade ofertante, pré-requisitos e equivalências, tudo em texto. Ele substitui a leitura visual do
fluxograma do PPC.

```
pnpm coleta:curriculo -- --pdf <arquivo.pdf> --curso <slug> --grade <slug>
                         [--aplicar --fonte-url <url>] [--aplicar-unidade]
                         [--equivalencias] [--raiz <dir>] [--json]
```

- Sem `--aplicar`, não grava nada: mostra a diferença para o dataset e sai. O `--aplicar` exige
  `--fonte-url`, porque todo dado declara de onde veio.
- Escreve só o que o relatório traz. Nas fichas que já existem, ementa, objetivos, programa,
  bibliografias e o campo `fonte` do SEI nunca mudam.
- A `unidadeOfertante` só muda com `--aplicar-unidade`: o relatório usa o nome atual da unidade, e
  as fichas antigas, a sigla da época (FAMAT e IME, por exemplo).
- Rodar de novo não duplica: o trecho gerado em `observacoesColeta` leva a marca
  `[relatorio-11.02.01.99.13]` e é trocado, e não empilhado.
- Falha em vez de adivinhar: PDF de outro relatório, código fora do padrão, obrigatória sem
  período, pré-requisito fora da grade e pré-requisitos em mais de um bloco (blocos diferentes são
  alternativas, que o modelo de aresta não representa).
- As equivalências (`--equivalencias`) só saem quando todos os códigos do bloco levam a exatamente
  uma grade do dataset. As ambíguas, as de currículo antigo e as de grades misturadas ficam só na
  cópia em `relatorios-sie/`, porque uma referência que não se resolve faz o `carregar.ts` recusar o
  dataset inteiro.

Para testar o leitor contra o PDF real: `PDF_CURRICULO_SIE=<arquivo.pdf> pnpm test`. Sem o PDF, o
teste é pulado.

## Conferência

Abrir o PDF em `fontes/`, comparar campo a campo com o JSON da ficha, corrigir o que precisar,
trocar `statusValidacao` e `statusValidacaoConteudo` para `OFICIAL_CONFERIDO` e aplicar de novo
(`pnpm db:facom:aplicar`; matriz já publicada aceita `--atualizar-conteudo` para as ementas).
