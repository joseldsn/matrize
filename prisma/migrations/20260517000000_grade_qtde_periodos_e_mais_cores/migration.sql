-- O Postgres não aceita ADD VALUE dentro de uma transação implícita, então é preciso um COMMIT
-- antes de usar os valores novos. Aqui eles só são adicionados.
ALTER TYPE "CorDisciplina" ADD VALUE IF NOT EXISTS 'PINK';
ALTER TYPE "CorDisciplina" ADD VALUE IF NOT EXISTS 'PURPLE';
ALTER TYPE "CorDisciplina" ADD VALUE IF NOT EXISTS 'BLUE';
ALTER TYPE "CorDisciplina" ADD VALUE IF NOT EXISTS 'GREEN';
ALTER TYPE "CorDisciplina" ADD VALUE IF NOT EXISTS 'YELLOW';
ALTER TYPE "CorDisciplina" ADD VALUE IF NOT EXISTS 'RED';

ALTER TABLE "MatrizCurricular"
  ADD COLUMN "qtdePeriodos" INTEGER NOT NULL DEFAULT 8;
