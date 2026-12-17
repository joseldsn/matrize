-- DropForeignKey
ALTER TABLE "PreRequisitoDisciplina" DROP CONSTRAINT "PreRequisitoDisciplina_disciplinaDestinoId_fkey";

-- DropForeignKey
ALTER TABLE "PreRequisitoDisciplina" DROP CONSTRAINT "PreRequisitoDisciplina_disciplinaOrigemId_fkey";

-- CreateIndex
CREATE UNIQUE INDEX "Disciplina_id_matrizCurricularId_key" ON "Disciplina"("id", "matrizCurricularId");

-- AddForeignKey
ALTER TABLE "PreRequisitoDisciplina" ADD CONSTRAINT "PreRequisitoDisciplina_disciplinaOrigemId_matrizCurricular_fkey" FOREIGN KEY ("disciplinaOrigemId", "matrizCurricularId") REFERENCES "Disciplina"("id", "matrizCurricularId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreRequisitoDisciplina" ADD CONSTRAINT "PreRequisitoDisciplina_disciplinaDestinoId_matrizCurricula_fkey" FOREIGN KEY ("disciplinaDestinoId", "matrizCurricularId") REFERENCES "Disciplina"("id", "matrizCurricularId") ON DELETE CASCADE ON UPDATE CASCADE;
