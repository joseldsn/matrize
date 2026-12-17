ALTER TABLE "HistoricoAlunoDisciplina" ALTER COLUMN "nota" SET DATA TYPE DECIMAL(5,2);

UPDATE "HistoricoAlunoDisciplina" SET "nota" = "nota" * 10 WHERE "nota" <= 10;

ALTER TABLE "HistoricoAlunoDisciplina"
  ADD CONSTRAINT "HistoricoAlunoDisciplina_nota_0_a_100"
  CHECK ("nota" >= 0 AND "nota" <= 100);
