-- CreateEnum
CREATE TYPE "StatusHistorico" AS ENUM ('APROVADA', 'REPROVADA', 'CURSANDO', 'PENDENTE');

-- CreateTable
CREATE TABLE "HistoricoAlunoDisciplina" (
    "id" TEXT NOT NULL,
    "alunoId" TEXT NOT NULL,
    "disciplinaId" TEXT NOT NULL,
    "status" "StatusHistorico" NOT NULL,
    "nota" DECIMAL(4,2),
    "frequencia" INTEGER,
    "periodoCursado" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HistoricoAlunoDisciplina_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HistoricoAlunoDisciplina_alunoId_idx" ON "HistoricoAlunoDisciplina"("alunoId");

-- CreateIndex
CREATE INDEX "HistoricoAlunoDisciplina_disciplinaId_idx" ON "HistoricoAlunoDisciplina"("disciplinaId");

-- CreateIndex
CREATE UNIQUE INDEX "HistoricoAlunoDisciplina_alunoId_disciplinaId_key" ON "HistoricoAlunoDisciplina"("alunoId", "disciplinaId");

-- AddForeignKey
ALTER TABLE "HistoricoAlunoDisciplina" ADD CONSTRAINT "HistoricoAlunoDisciplina_alunoId_fkey" FOREIGN KEY ("alunoId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoricoAlunoDisciplina" ADD CONSTRAINT "HistoricoAlunoDisciplina_disciplinaId_fkey" FOREIGN KEY ("disciplinaId") REFERENCES "Disciplina"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
