-- CreateEnum
CREATE TYPE "StatusPeriodo" AS ENUM ('RASCUNHO', 'PUBLICADO', 'ARQUIVADO');

-- CreateEnum
CREATE TYPE "DiaSemana" AS ENUM ('SEGUNDA', 'TERCA', 'QUARTA', 'QUINTA', 'SEXTA', 'SABADO');

-- CreateEnum
CREATE TYPE "Modalidade" AS ENUM ('PRESENCIAL', 'REMOTA', 'HIBRIDA');

-- CreateTable
CREATE TABLE "PeriodoLetivo" (
    "id" TEXT NOT NULL,
    "cursoId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "ano" INTEGER NOT NULL,
    "semestre" INTEGER NOT NULL,
    "status" "StatusPeriodo" NOT NULL DEFAULT 'RASCUNHO',
    "publicadoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PeriodoLetivo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfertaDisciplina" (
    "id" TEXT NOT NULL,
    "periodoLetivoId" TEXT NOT NULL,
    "disciplinaId" TEXT NOT NULL,
    "turma" TEXT NOT NULL,
    "professor" TEXT,
    "sala" TEXT,
    "campus" TEXT,
    "modalidade" "Modalidade",
    "observacoes" TEXT,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfertaDisciplina_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HorarioAula" (
    "id" TEXT NOT NULL,
    "ofertaDisciplinaId" TEXT NOT NULL,
    "diaSemana" "DiaSemana" NOT NULL,
    "horaInicio" TEXT NOT NULL,
    "horaFim" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HorarioAula_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PeriodoLetivo_cursoId_status_idx" ON "PeriodoLetivo"("cursoId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PeriodoLetivo_cursoId_ano_semestre_key" ON "PeriodoLetivo"("cursoId", "ano", "semestre");

-- CreateIndex
CREATE INDEX "OfertaDisciplina_periodoLetivoId_ativa_idx" ON "OfertaDisciplina"("periodoLetivoId", "ativa");

-- CreateIndex
CREATE INDEX "OfertaDisciplina_disciplinaId_idx" ON "OfertaDisciplina"("disciplinaId");

-- CreateIndex
CREATE UNIQUE INDEX "OfertaDisciplina_periodoLetivoId_disciplinaId_turma_key" ON "OfertaDisciplina"("periodoLetivoId", "disciplinaId", "turma");

-- CreateIndex
CREATE INDEX "HorarioAula_ofertaDisciplinaId_idx" ON "HorarioAula"("ofertaDisciplinaId");

-- CreateIndex
CREATE INDEX "HorarioAula_diaSemana_horaInicio_horaFim_idx" ON "HorarioAula"("diaSemana", "horaInicio", "horaFim");

-- AddForeignKey
ALTER TABLE "PeriodoLetivo" ADD CONSTRAINT "PeriodoLetivo_cursoId_fkey" FOREIGN KEY ("cursoId") REFERENCES "Curso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfertaDisciplina" ADD CONSTRAINT "OfertaDisciplina_periodoLetivoId_fkey" FOREIGN KEY ("periodoLetivoId") REFERENCES "PeriodoLetivo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfertaDisciplina" ADD CONSTRAINT "OfertaDisciplina_disciplinaId_fkey" FOREIGN KEY ("disciplinaId") REFERENCES "Disciplina"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HorarioAula" ADD CONSTRAINT "HorarioAula_ofertaDisciplinaId_fkey" FOREIGN KEY ("ofertaDisciplinaId") REFERENCES "OfertaDisciplina"("id") ON DELETE CASCADE ON UPDATE CASCADE;
