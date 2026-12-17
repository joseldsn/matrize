-- CreateEnum
CREATE TYPE "StatusEquivalencia" AS ENUM ('EM_ANALISE', 'APROVADA', 'REJEITADA');

-- AlterTable
ALTER TABLE "Equivalencia" ADD COLUMN     "analisadoEm" TIMESTAMP(3),
ADD COLUMN     "parecer" TEXT,
ADD COLUMN     "status" "StatusEquivalencia" NOT NULL DEFAULT 'EM_ANALISE';

UPDATE "Equivalencia" SET "status" = 'APROVADA';

-- CreateIndex
CREATE INDEX "Equivalencia_status_ativa_idx" ON "Equivalencia"("status", "ativa");
