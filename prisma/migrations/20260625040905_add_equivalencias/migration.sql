-- CreateEnum
CREATE TYPE "TipoEquivalencia" AS ENUM ('TOTAL', 'PARCIAL');

-- CreateEnum
CREATE TYPE "LadoEquivalencia" AS ENUM ('ORIGEM', 'EQUIVALENTE');

-- CreateTable
CREATE TABLE "Equivalencia" (
    "id" TEXT NOT NULL,
    "cursoId" TEXT NOT NULL,
    "tipo" "TipoEquivalencia" NOT NULL DEFAULT 'TOTAL',
    "cargaHoraria" INTEGER,
    "observacoes" TEXT,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Equivalencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquivalenciaItem" (
    "id" TEXT NOT NULL,
    "equivalenciaId" TEXT NOT NULL,
    "disciplinaId" TEXT NOT NULL,
    "lado" "LadoEquivalencia" NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EquivalenciaItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Equivalencia_cursoId_ativa_idx" ON "Equivalencia"("cursoId", "ativa");

-- CreateIndex
CREATE INDEX "EquivalenciaItem_equivalenciaId_idx" ON "EquivalenciaItem"("equivalenciaId");

-- CreateIndex
CREATE INDEX "EquivalenciaItem_disciplinaId_lado_idx" ON "EquivalenciaItem"("disciplinaId", "lado");

-- CreateIndex
CREATE UNIQUE INDEX "EquivalenciaItem_equivalenciaId_disciplinaId_key" ON "EquivalenciaItem"("equivalenciaId", "disciplinaId");

-- AddForeignKey
ALTER TABLE "Equivalencia" ADD CONSTRAINT "Equivalencia_cursoId_fkey" FOREIGN KEY ("cursoId") REFERENCES "Curso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquivalenciaItem" ADD CONSTRAINT "EquivalenciaItem_equivalenciaId_fkey" FOREIGN KEY ("equivalenciaId") REFERENCES "Equivalencia"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquivalenciaItem" ADD CONSTRAINT "EquivalenciaItem_disciplinaId_fkey" FOREIGN KEY ("disciplinaId") REFERENCES "Disciplina"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
