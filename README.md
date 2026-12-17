# MATRIZE

Plataforma web para o planejamento acadêmico com matrizes curriculares, horários e histórico
escolar, desenvolvida como Trabalho de Conclusão de Curso do Bacharelado em Sistemas de Informação
da Faculdade de Computação (FACOM) da Universidade Federal de Uberlândia (UFU), em 2026, por José
Luzia da Silva Neto, com orientação do Prof. Ronaldo Castro de Oliveira.

O sistema tem três perfis. A administração cadastra universidades e cursos e vincula as
coordenações. A coordenação de curso mantém as matrizes e os pré-requisitos, as ofertas de turmas
com horários e as equivalências, e importa os relatórios acadêmicos da UFU. O aluno acompanha a
situação na matriz, importa o histórico dos PDFs da UFU, monta a semana sem choque de horário,
entra na fila de espera de turma cheia e consulta as equivalências.

Este repositório traz o código de 17/12/2026.

## Tecnologias

Next.js 15.5 (App Router) com React 19 e TypeScript 5, PostgreSQL 16 com Prisma 5.22, Auth.js v5,
Zod e Vitest. A interface usa um Design System próprio (`src/components/ds` e `src/styles/ds.css`);
o Tailwind CSS 3 fica só no reset e em poucas utilidades.

## Como rodar

São dois caminhos: com Node.js, para desenvolvimento, ou com Docker Compose v2, em servidor próprio.

### Desenvolvimento: Node.js 22, pnpm 10.33 e PostgreSQL 16

O `docker-compose.yml` sobe o PostgreSQL 16 e o Mailhog, que recebe os emails enviados pelo
sistema. Sem Docker, use um PostgreSQL 16 instalado e ajuste a `DATABASE_URL` do `.env`.

```bash
pnpm install
docker compose up -d     # PostgreSQL na porta 5433; Mailhog: SMTP na 1026, caixa em http://localhost:8026
cp .env.example .env     # troque AUTH_SECRET e SEED_ADMIN_SENHA
pnpm db:migrate          # aplica as migrações
pnpm db:seed             # cria o administrador do .env e um curso com contas de exemplo
pnpm dev                 # http://localhost:3010
```

Dados opcionais. Sem `:aplicar`, cada comando só mostra o que faria:

```bash
pnpm db:facom:aplicar -- --publicar   # cursos, matrizes publicadas, fichas e equivalências da FACOM
pnpm db:ofertas-quadro:aplicar        # horários de 2026/2 do BSI e do BSI de Monte Carmelo, publicados
pnpm db:ficticios:aplicar             # Universidade Fictícia de Testes, com turmas, filas e contas de teste
```

O `db:ofertas-quadro` liga as turmas às matrizes publicadas, por isso vem depois do `db:facom`. O
`db:ficticios` lista no fim as contas de teste e a senha delas. Em desenvolvimento, a página inicial
tem botões para entrar como aluno e como coordenação (contas do `db:ficticios`) e como administração
(a conta do `.env`); em produção, eles não aparecem. O `db:seed` e o `db:ficticios` criam contas
com senhas públicas e não devem rodar em servidor.

### Servidor próprio: Docker Compose v2

O `docker-compose.prod.yml` sobe o sistema e o PostgreSQL 16 na mesma máquina. No cabeçalho dele
estão as variáveis do `.env` (no mínimo `AUTH_SECRET`, `POSTGRES_PASSWORD`, `AUTH_URL` e
`APP_URL`) e os comandos.

```bash
docker compose -f docker-compose.prod.yml up -d --build
curl http://127.0.0.1:3000/api/saude
```

O contêiner aplica as migrações a cada início. O sistema atende só em `127.0.0.1:3000`, e um proxy
reverso com HTTPS fica na frente dele.

#### Primeiro administrador

Num servidor novo, as contas chegam com a cópia de um banco que já tem o administrador, e não pelos
scripts: o `db:seed` e o `db:ficticios` nunca rodam no servidor, porque criam contas com senhas
públicas, e os scripts não entram na imagem. A cópia sai do banco de origem com um `pg_dump` de
versão igual ou maior que a do PostgreSQL de lá e entra no servidor com o sistema parado e o banco
no ar:

```bash
pg_dump "postgresql://USUARIO:SENHA@HOST:5432/BANCO" -Fc --no-owner --no-privileges -f matrize.dump
docker compose -f docker-compose.prod.yml stop app
docker compose -f docker-compose.prod.yml exec -T db pg_restore -U matrize -d matrize --no-owner --clean --if-exists < matrize.dump
docker compose -f docker-compose.prod.yml start app
```

### Verificação

```bash
pnpm check    # tipos (tsc), lint (ESLint) e testes (Vitest); é o que a integração contínua roda
```

O hook opcional `.githooks/pre-push` roda o mesmo antes de cada envio:
`git config core.hooksPath .githooks`.

## Estrutura de pastas

| Pasta | Conteúdo |
|---|---|
| `src/app` | rotas por perfil (`admin`, `coordenacao`, `aluno`), páginas públicas e `api` |
| `src/modules` | 24 módulos de regras e consultas, com os testes ao lado |
| `src/components` | Design System, casca das telas e partes usadas por mais de um perfil |
| `src/lib` | banco, autenticação, PDF, email, auditoria, limites de tentativa e funções puras |
| `src/styles` | tokens e `ds.css` |
| `prisma` | modelo, migrações e sementes |
| `scripts` | importadores, dados fictícios, ensaio de carga, tokens e diagramas |
| `dados/ufu/facom` | 4 cursos, 7 grades, 510 fichas de disciplina, quadros de horários e equivalências |
| `carga` | roteiro do teste de carga (k6) |
| `docs/diagramas` | fontes das figuras da monografia (PlantUML e draw.io); `pnpm diagramas` gera as imagens das PlantUML |
| `public` | símbolo da UFU, logo e favicon do MATRIZE |
| raiz | `Dockerfile`, Compose de desenvolvimento, de produção e do teste de carga, e configuração das ferramentas |
| `.github/workflows` | integração contínua: `pnpm check` a cada envio |

## Diferenças entre a monografia e este código

- `src/modules` tem 24 módulos; a figura de módulos da monografia mostra 22, sem `fila-espera` e
  `manual`.
- Os testes automatizados (76 arquivos, com Vitest) e a integração contínua
  (`.github/workflows/ci.yml`) não estão no texto. O teste do leitor do relatório Currículo dos
  Cursos é pulado sem o PDF de amostra, que não fica no repositório.
- Nas telas, o período letivo aparece como "Oferta", e a oferta de disciplina, como "Turma" (por
  exemplo, o menu "Ofertas" da coordenação e o botão "Publicar oferta").
- A logo do MATRIZE, a faixa da UFU e da FACOM no topo das telas, os esqueletos de carregamento e as
  animações de troca de tela são mais novos que as telas da monografia.

## Dados, créditos e licença

- O código do autor está sob a licença MIT (arquivo `LICENSE`).
- A licença não cobre o que é da UFU: `dados/ufu/facom` são transcrições de documentos públicos da
  FACOM e da UFU (fichas, grades, quadros de horários e equivalências, com a origem e o hash de cada
  documento em `dados/ufu/facom/fontes.lock.json`), e `public/logos/ufu-symbol.png` é a marca da
  UFU.
- Ícones: [Font Awesome Free](https://fontawesome.com) 6.6.0, de Fonticons, Inc., sob a licença
  [CC BY 4.0](https://fontawesome.com/license/free). Os desenhos usados estão em
  `src/components/ds/icones.ts`.
- Fontes: Noto Sans e Noto Sans Mono, do Google, sob a SIL Open Font License 1.1.
