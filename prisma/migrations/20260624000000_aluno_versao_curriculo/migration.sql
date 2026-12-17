ALTER TABLE "Usuario" ADD COLUMN "matrizCurricularId" TEXT;
ALTER TABLE "Usuario" ADD COLUMN "anoIngresso" INTEGER;

CREATE INDEX "Usuario_matrizCurricularId_idx" ON "Usuario"("matrizCurricularId");

ALTER TABLE "Usuario" ADD CONSTRAINT "Usuario_matrizCurricularId_fkey"
  FOREIGN KEY ("matrizCurricularId") REFERENCES "MatrizCurricular"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
