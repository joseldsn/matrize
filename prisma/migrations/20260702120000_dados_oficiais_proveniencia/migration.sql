-- CreateEnum
CREATE TYPE "StatusValidacaoDado" AS ENUM ('OFICIAL_CONFERIDO', 'PENDENTE_CONFERENCIA', 'DADO_DEMO');

-- AlterTable
ALTER TABLE "Disciplina" ADD COLUMN     "chPratica" INTEGER,
ADD COLUMN     "chTeorica" INTEGER,
ADD COLUMN     "coletadoEm" TIMESTAMP(3),
ADD COLUMN     "fonteDocumento" TEXT,
ADD COLUMN     "fonteUrl" TEXT,
ADD COLUMN     "importacaoLoteId" TEXT,
ADD COLUMN     "statusValidacao" "StatusValidacaoDado",
ADD COLUMN     "unidadeOfertante" TEXT;

-- AlterTable
ALTER TABLE "Equivalencia" ADD COLUMN     "chaveImportacao" TEXT,
ADD COLUMN     "coletadoEm" TIMESTAMP(3),
ADD COLUMN     "fonteUrl" TEXT,
ADD COLUMN     "importacaoLoteId" TEXT,
ADD COLUMN     "statusValidacao" "StatusValidacaoDado";

-- AlterTable
ALTER TABLE "MatrizCurricular" ADD COLUMN     "coletadoEm" TIMESTAMP(3),
ADD COLUMN     "fonteDocumento" TEXT,
ADD COLUMN     "fonteUrl" TEXT,
ADD COLUMN     "importacaoLoteId" TEXT,
ADD COLUMN     "statusValidacao" "StatusValidacaoDado";

-- CreateTable
CREATE TABLE "DisciplinaDetalhe" (
    "id" TEXT NOT NULL,
    "disciplinaId" TEXT NOT NULL,
    "ementa" TEXT,
    "objetivos" TEXT,
    "programa" TEXT,
    "bibliografiaBasica" TEXT,
    "bibliografiaComplementar" TEXT,
    "nucleoFormacao" TEXT,
    "preRequisitosTexto" TEXT,
    "coRequisitosTexto" TEXT,
    "statusValidacao" "StatusValidacaoDado",
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DisciplinaDetalhe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportacaoLote" (
    "id" TEXT NOT NULL,
    "dataset" TEXT NOT NULL,
    "versao" TEXT NOT NULL,
    "executadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "executor" TEXT,
    "resumo" JSONB NOT NULL,

    CONSTRAINT "ImportacaoLote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DisciplinaDetalhe_disciplinaId_key" ON "DisciplinaDetalhe"("disciplinaId");

-- CreateIndex
CREATE INDEX "ImportacaoLote_dataset_executadoEm_idx" ON "ImportacaoLote"("dataset", "executadoEm" DESC);

-- CreateIndex
CREATE INDEX "Disciplina_importacaoLoteId_idx" ON "Disciplina"("importacaoLoteId");

-- CreateIndex
CREATE UNIQUE INDEX "Equivalencia_chaveImportacao_key" ON "Equivalencia"("chaveImportacao");

-- CreateIndex
CREATE INDEX "Equivalencia_importacaoLoteId_idx" ON "Equivalencia"("importacaoLoteId");

-- CreateIndex
CREATE INDEX "MatrizCurricular_importacaoLoteId_idx" ON "MatrizCurricular"("importacaoLoteId");

-- AddForeignKey
ALTER TABLE "MatrizCurricular" ADD CONSTRAINT "MatrizCurricular_importacaoLoteId_fkey" FOREIGN KEY ("importacaoLoteId") REFERENCES "ImportacaoLote"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Disciplina" ADD CONSTRAINT "Disciplina_importacaoLoteId_fkey" FOREIGN KEY ("importacaoLoteId") REFERENCES "ImportacaoLote"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisciplinaDetalhe" ADD CONSTRAINT "DisciplinaDetalhe_disciplinaId_fkey" FOREIGN KEY ("disciplinaId") REFERENCES "Disciplina"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Equivalencia" ADD CONSTRAINT "Equivalencia_importacaoLoteId_fkey" FOREIGN KEY ("importacaoLoteId") REFERENCES "ImportacaoLote"("id") ON DELETE SET NULL ON UPDATE CASCADE;

