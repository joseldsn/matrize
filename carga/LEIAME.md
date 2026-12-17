# Teste de carga

Mede quantos alunos ao mesmo tempo a imagem de produção (o `Dockerfile`) aguenta em dois perfis de
máquina: mínimo (2 vCPU, 4 GB) e recomendado (4 vCPU, 8 GB). O app e o banco ficam presos a 2 ou 4
núcleos do Docker e à memória de cada perfil; os alunos virtuais (k6) rodam nos outros núcleos.

## Comandos

| Comando | O que faz | Tempo |
|---|---|---|
| `pnpm carga:rapido` | Monta a imagem, cria o banco de ensaio e roda uma bateria curta nos dois perfis. Confere que tudo funciona; não mede a capacidade. | 15 a 25 min |
| `pnpm carga` | O mesmo com a bateria completa: rajadas de 10 a 500 alunos (3 rodadas por nível) e navegação de 50 a 500 alunos por 5 min. | cerca de 2 h |
| `pnpm carga:descer` | Apaga os containers e o volume do teste. A imagem fica. | segundos |

Precisa do Docker Desktop aberto. Durante a bateria a máquina fica pesada; feche o `pnpm dev` antes.
Os containers do teste voltam sozinhos quando o Docker reinicia (o `restart` vem do compose de
produção) e ocupam memória até o `pnpm carga:descer`.

Partes soltas: `pnpm exec tsx scripts/carga/rodar.ts subir|preparar|rodar|relatorio|descer`, com
`--perfil minimo|recomendado`, `--niveis 10,25,50`, `--niveis-sustentado 50,100`, `--rodadas 3`,
`--duracao 5m`, `--alunos 600` e `--sem-build` (reaproveita a imagem).

## Resultado

`carga/resultados/<data_hora>/relatorio.md`, regravado a cada rodada (uma interrupção não perde o
que já rodou). A tabela "Capacidade medida" traz, por perfil, o maior nível aprovado e o motivo do
primeiro reprovado. Um nível passa com login p95 até 3 s, Início e telas p95 até 2 s, menos de 1% de
falhas e nenhum "muitas tentativas".

Para olhar à mão, com o teste de pé: `http://127.0.0.1:3900`, conta `carga.aluno0001@exemplo.invalid`
e a senha `CARGA_SENHA_ALUNOS` do `carga/.env.carga`.

## O que roda

- Projeto Docker `matrize-carga`, separado: banco `matrize_carga` só em `127.0.0.1:55432` e app em
  `127.0.0.1:3900`. O preparo recusa outro banco e confere que a `matrize_dev` não mudou.
- Dados: as matrizes e equivalências públicas da FACOM, as ofertas 2026/2 do BSI e do BSI-MC e 600
  alunos inventados (`@exemplo.invalid`), cada um com 2 PDFs sintéticos de histórico e a semana
  montada. Nenhum dado real.
- Cada aluno virtual faz login como a tela, abre o Início com os arquivos e o prefetch, navega pelas
  telas do aluno e, numa fração, envia os dois PDFs pela Server Action de verdade.
- Os arquivos fora do git: `carga/.env.carga` (senhas aleatórias do ensaio), `carga/pdfs/`,
  `carga/resultados/` e `carga/.estado.json`.

## Limites

O processador de um computador pessoal tende a ser mais rápido por núcleo que o de um servidor, e o
teste não tem proxy reverso nem TLS. O número medido é um teto.

## Repetir no servidor

Num banco descartável, nunca no de produção. Atrás do nginx, todos os alunos virtuais chegam com o
IP da máquina do k6, e o limite de logins por IP barraria o teste: durante o teste, use
`PROXIES_CONFIAVEIS=2` (o app passa a ler o IP que o k6 manda) ou um `LIMITE_LOGIN_IP` alto, e volte
ao valor normal no fim. Com `PROXIES_CONFIAVEIS=2` em produção, qualquer um escolheria o próprio IP.
