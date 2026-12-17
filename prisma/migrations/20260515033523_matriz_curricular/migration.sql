-- CreateEnum
CREATE TYPE "StatusMatriz" AS ENUM ('RASCUNHO', 'PUBLICADA', 'ARQUIVADA');

-- CreateEnum
CREATE TYPE "TipoDisciplina" AS ENUM ('OBRIGATORIA', 'OPTATIVA');

-- CreateTable
CREATE TABLE "MatrizCurricular" (
    "id" TEXT NOT NULL,
    "cursoId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "anoInicio" INTEGER NOT NULL,
    "status" "StatusMatriz" NOT NULL DEFAULT 'RASCUNHO',
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "publicadoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MatrizCurricular_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Disciplina" (
    "id" TEXT NOT NULL,
    "matrizCurricularId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "periodoRecomendado" INTEGER NOT NULL,
    "cargaHoraria" INTEGER NOT NULL,
    "tipo" "TipoDisciplina" NOT NULL DEFAULT 'OBRIGATORIA',
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Disciplina_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MatrizCurricular_cursoId_status_idx" ON "MatrizCurricular"("cursoId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "MatrizCurricular_cursoId_anoInicio_key" ON "MatrizCurricular"("cursoId", "anoInicio");

-- CreateIndex
CREATE INDEX "Disciplina_matrizCurricularId_periodoRecomendado_idx" ON "Disciplina"("matrizCurricularId", "periodoRecomendado");

-- CreateIndex
CREATE UNIQUE INDEX "Disciplina_matrizCurricularId_codigo_key" ON "Disciplina"("matrizCurricularId", "codigo");

-- AddForeignKey
ALTER TABLE "MatrizCurricular" ADD CONSTRAINT "MatrizCurricular_cursoId_fkey" FOREIGN KEY ("cursoId") REFERENCES "Curso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Disciplina" ADD CONSTRAINT "Disciplina_matrizCurricularId_fkey" FOREIGN KEY ("matrizCurricularId") REFERENCES "MatrizCurricular"("id") ON DELETE CASCADE ON UPDATE CASCADE;
