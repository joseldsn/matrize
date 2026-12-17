-- CreateEnum
CREATE TYPE "MotivoEquivalenciaDoSie" AS ENUM ('SEM_MATRIZ', 'OUTRO_CAMPUS', 'MATRIZES_DIFERENTES', 'ORIGEM_EM_RASCUNHO');

-- CreateTable
CREATE TABLE "EquivalenciaDoSie" (
    "id" TEXT NOT NULL,
    "origemId" TEXT NOT NULL,
    "conjunto" VARCHAR(255) NOT NULL,
    "motivo" "MotivoEquivalenciaDoSie" NOT NULL,
    "campus" TEXT,
    "bloco" VARCHAR(20) NOT NULL,
    "coletadoEm" TIMESTAMP(3) NOT NULL,
    "importacaoLoteId" TEXT,

    CONSTRAINT "EquivalenciaDoSie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquivalenciaDoSieItem" (
    "id" TEXT NOT NULL,
    "equivalenciaId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nome" TEXT NOT NULL,

    CONSTRAINT "EquivalenciaDoSieItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EquivalenciaDoSie_importacaoLoteId_idx" ON "EquivalenciaDoSie"("importacaoLoteId");

-- CreateIndex
CREATE UNIQUE INDEX "EquivalenciaDoSie_origemId_conjunto_key" ON "EquivalenciaDoSie"("origemId", "conjunto");

-- CreateIndex
CREATE INDEX "EquivalenciaDoSieItem_equivalenciaId_idx" ON "EquivalenciaDoSieItem"("equivalenciaId");

-- CreateIndex
CREATE INDEX "EquivalenciaDoSieItem_codigo_idx" ON "EquivalenciaDoSieItem"("codigo");

-- AddForeignKey
ALTER TABLE "EquivalenciaDoSie" ADD CONSTRAINT "EquivalenciaDoSie_origemId_fkey" FOREIGN KEY ("origemId") REFERENCES "Disciplina"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquivalenciaDoSie" ADD CONSTRAINT "EquivalenciaDoSie_importacaoLoteId_fkey" FOREIGN KEY ("importacaoLoteId") REFERENCES "ImportacaoLote"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquivalenciaDoSieItem" ADD CONSTRAINT "EquivalenciaDoSieItem_equivalenciaId_fkey" FOREIGN KEY ("equivalenciaId") REFERENCES "EquivalenciaDoSie"("id") ON DELETE CASCADE ON UPDATE CASCADE;

