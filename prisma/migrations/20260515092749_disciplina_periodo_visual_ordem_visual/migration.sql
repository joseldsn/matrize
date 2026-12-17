-- AlterTable
ALTER TABLE "Disciplina" ADD COLUMN     "ordemVisual" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "periodoVisual" INTEGER NOT NULL DEFAULT 0;

UPDATE "Disciplina" SET "periodoVisual" = "periodoRecomendado";

WITH ordenadas AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY "matrizCurricularId", "periodoVisual"
           ORDER BY codigo
         ) - 1 AS ordem
  FROM "Disciplina"
)
UPDATE "Disciplina" d
SET    "ordemVisual" = o.ordem
FROM   ordenadas o
WHERE  d.id = o.id;

-- CreateIndex
CREATE INDEX "Disciplina_matrizCurricularId_periodoVisual_ordemVisual_idx" ON "Disciplina"("matrizCurricularId", "periodoVisual", "ordemVisual");
