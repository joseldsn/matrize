-- CreateTable
CREATE TABLE "PlanejamentoAluno" (
    "id" TEXT NOT NULL,
    "alunoId" TEXT NOT NULL,
    "periodoLetivoId" TEXT NOT NULL,
    "nome" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanejamentoAluno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanejamentoAlunoOferta" (
    "id" TEXT NOT NULL,
    "planejamentoAlunoId" TEXT NOT NULL,
    "ofertaDisciplinaId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlanejamentoAlunoOferta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlanejamentoAluno_alunoId_idx" ON "PlanejamentoAluno"("alunoId");

-- CreateIndex
CREATE UNIQUE INDEX "PlanejamentoAluno_alunoId_periodoLetivoId_key" ON "PlanejamentoAluno"("alunoId", "periodoLetivoId");

-- CreateIndex
CREATE INDEX "PlanejamentoAlunoOferta_planejamentoAlunoId_idx" ON "PlanejamentoAlunoOferta"("planejamentoAlunoId");

-- CreateIndex
CREATE INDEX "PlanejamentoAlunoOferta_ofertaDisciplinaId_idx" ON "PlanejamentoAlunoOferta"("ofertaDisciplinaId");

-- CreateIndex
CREATE UNIQUE INDEX "PlanejamentoAlunoOferta_planejamentoAlunoId_ofertaDisciplin_key" ON "PlanejamentoAlunoOferta"("planejamentoAlunoId", "ofertaDisciplinaId");

-- AddForeignKey
ALTER TABLE "PlanejamentoAluno" ADD CONSTRAINT "PlanejamentoAluno_alunoId_fkey" FOREIGN KEY ("alunoId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanejamentoAluno" ADD CONSTRAINT "PlanejamentoAluno_periodoLetivoId_fkey" FOREIGN KEY ("periodoLetivoId") REFERENCES "PeriodoLetivo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanejamentoAlunoOferta" ADD CONSTRAINT "PlanejamentoAlunoOferta_planejamentoAlunoId_fkey" FOREIGN KEY ("planejamentoAlunoId") REFERENCES "PlanejamentoAluno"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanejamentoAlunoOferta" ADD CONSTRAINT "PlanejamentoAlunoOferta_ofertaDisciplinaId_fkey" FOREIGN KEY ("ofertaDisciplinaId") REFERENCES "OfertaDisciplina"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
