-- CreateTable
CREATE TABLE "FilaEspera" (
    "id" TEXT NOT NULL,
    "ofertaId" TEXT NOT NULL,
    "alunoId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FilaEspera_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FilaEspera_ofertaId_criadoEm_idx" ON "FilaEspera"("ofertaId", "criadoEm");

-- CreateIndex
CREATE INDEX "FilaEspera_alunoId_idx" ON "FilaEspera"("alunoId");

-- CreateIndex
CREATE UNIQUE INDEX "FilaEspera_ofertaId_alunoId_key" ON "FilaEspera"("ofertaId", "alunoId");

-- AddForeignKey
ALTER TABLE "FilaEspera" ADD CONSTRAINT "FilaEspera_ofertaId_fkey" FOREIGN KEY ("ofertaId") REFERENCES "OfertaDisciplina"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FilaEspera" ADD CONSTRAINT "FilaEspera_alunoId_fkey" FOREIGN KEY ("alunoId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
