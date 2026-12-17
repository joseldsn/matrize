-- CreateTable
CREATE TABLE "AuditoriaLog" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "acao" TEXT NOT NULL,
    "entidade" TEXT NOT NULL,
    "entidadeId" TEXT NOT NULL,
    "cursoId" TEXT,
    "valorAnterior" JSONB,
    "valorNovo" JSONB,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditoriaLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AuditoriaLog_criadoEm_idx" ON "AuditoriaLog"("criadoEm" DESC);

-- CreateIndex
CREATE INDEX "AuditoriaLog_usuarioId_criadoEm_idx" ON "AuditoriaLog"("usuarioId", "criadoEm" DESC);

-- CreateIndex
CREATE INDEX "AuditoriaLog_entidade_entidadeId_idx" ON "AuditoriaLog"("entidade", "entidadeId");

-- CreateIndex
CREATE INDEX "AuditoriaLog_cursoId_criadoEm_idx" ON "AuditoriaLog"("cursoId", "criadoEm" DESC);

-- AddForeignKey
ALTER TABLE "AuditoriaLog" ADD CONSTRAINT "AuditoriaLog_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
