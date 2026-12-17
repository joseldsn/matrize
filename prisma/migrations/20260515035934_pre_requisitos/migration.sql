-- CreateEnum
CREATE TYPE "TipoPreRequisito" AS ENUM ('OBRIGATORIO', 'RECOMENDADO', 'CO_REQUISITO');

-- CreateTable
CREATE TABLE "PreRequisitoDisciplina" (
    "id" TEXT NOT NULL,
    "matrizCurricularId" TEXT NOT NULL,
    "disciplinaOrigemId" TEXT NOT NULL,
    "disciplinaDestinoId" TEXT NOT NULL,
    "tipo" "TipoPreRequisito" NOT NULL DEFAULT 'OBRIGATORIO',
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PreRequisitoDisciplina_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PreRequisitoDisciplina_matrizCurricularId_idx" ON "PreRequisitoDisciplina"("matrizCurricularId");

-- CreateIndex
CREATE INDEX "PreRequisitoDisciplina_disciplinaOrigemId_idx" ON "PreRequisitoDisciplina"("disciplinaOrigemId");

-- CreateIndex
CREATE INDEX "PreRequisitoDisciplina_disciplinaDestinoId_idx" ON "PreRequisitoDisciplina"("disciplinaDestinoId");

-- CreateIndex
CREATE UNIQUE INDEX "PreRequisitoDisciplina_matrizCurricularId_disciplinaOrigemI_key" ON "PreRequisitoDisciplina"("matrizCurricularId", "disciplinaOrigemId", "disciplinaDestinoId");

-- AddForeignKey
ALTER TABLE "PreRequisitoDisciplina" ADD CONSTRAINT "PreRequisitoDisciplina_matrizCurricularId_fkey" FOREIGN KEY ("matrizCurricularId") REFERENCES "MatrizCurricular"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreRequisitoDisciplina" ADD CONSTRAINT "PreRequisitoDisciplina_disciplinaOrigemId_fkey" FOREIGN KEY ("disciplinaOrigemId") REFERENCES "Disciplina"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreRequisitoDisciplina" ADD CONSTRAINT "PreRequisitoDisciplina_disciplinaDestinoId_fkey" FOREIGN KEY ("disciplinaDestinoId") REFERENCES "Disciplina"("id") ON DELETE CASCADE ON UPDATE CASCADE;
