-- AlterTable
ALTER TABLE "OfertaDisciplina" ADD COLUMN     "coletadoEm" TIMESTAMP(3),
ADD COLUMN     "fonteDocumento" TEXT,
ADD COLUMN     "fonteUrl" TEXT,
ADD COLUMN     "importacaoLoteId" TEXT,
ADD COLUMN     "statusValidacao" "StatusValidacaoDado";

-- AlterTable
ALTER TABLE "PeriodoLetivo" ADD COLUMN     "coletadoEm" TIMESTAMP(3),
ADD COLUMN     "fonteDocumento" TEXT,
ADD COLUMN     "fonteUrl" TEXT,
ADD COLUMN     "importacaoLoteId" TEXT,
ADD COLUMN     "statusValidacao" "StatusValidacaoDado";

-- CreateIndex
CREATE INDEX "OfertaDisciplina_importacaoLoteId_idx" ON "OfertaDisciplina"("importacaoLoteId");

-- CreateIndex
CREATE INDEX "PeriodoLetivo_importacaoLoteId_idx" ON "PeriodoLetivo"("importacaoLoteId");

-- AddForeignKey
ALTER TABLE "PeriodoLetivo" ADD CONSTRAINT "PeriodoLetivo_importacaoLoteId_fkey" FOREIGN KEY ("importacaoLoteId") REFERENCES "ImportacaoLote"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfertaDisciplina" ADD CONSTRAINT "OfertaDisciplina_importacaoLoteId_fkey" FOREIGN KEY ("importacaoLoteId") REFERENCES "ImportacaoLote"("id") ON DELETE SET NULL ON UPDATE CASCADE;

