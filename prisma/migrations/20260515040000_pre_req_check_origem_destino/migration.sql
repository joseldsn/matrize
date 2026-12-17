-- CHECK constraint para impedir auto-conexão na tabela de pré-requisitos.
-- Detecção de ciclo é feita em src/lib/grafo.ts (PostgreSQL não tem
-- constraint nativa de DAG), mas auto-conexão é trivial de bloquear aqui.
ALTER TABLE "PreRequisitoDisciplina"
  ADD CONSTRAINT "PreRequisitoDisciplina_origem_diff_destino"
  CHECK ("disciplinaOrigemId" <> "disciplinaDestinoId");
