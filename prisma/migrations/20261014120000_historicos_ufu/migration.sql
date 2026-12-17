-- CreateEnum
CREATE TYPE "StatusImportacaoHistorico" AS ENUM ('PREVIA', 'APLICADA');

-- CreateEnum
CREATE TYPE "TipoDocumentoHistorico" AS ENUM ('VALIDAVEL', 'VISUAL');

-- CreateTable
CREATE TABLE "ImportacaoHistorico" (
    "id" TEXT NOT NULL,
    "alunoId" TEXT NOT NULL,
    "status" "StatusImportacaoHistorico" NOT NULL DEFAULT 'PREVIA',
    "versaoLeitor" INTEGER NOT NULL,
    "extraido" JSONB NOT NULL,
    "resultado" JSONB,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aplicadaEm" TIMESTAMP(3),

    CONSTRAINT "ImportacaoHistorico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentoHistorico" (
    "id" TEXT NOT NULL,
    "importacaoId" TEXT NOT NULL,
    "tipo" "TipoDocumentoHistorico" NOT NULL,
    "nomeArquivo" VARCHAR(255) NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "conteudo" BYTEA NOT NULL,
    "emitidoEm" DATE,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentoHistorico_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ImportacaoHistorico_alunoId_status_key" ON "ImportacaoHistorico"("alunoId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentoHistorico_importacaoId_tipo_key" ON "DocumentoHistorico"("importacaoId", "tipo");

-- AddForeignKey
ALTER TABLE "ImportacaoHistorico" ADD CONSTRAINT "ImportacaoHistorico_alunoId_fkey" FOREIGN KEY ("alunoId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoHistorico" ADD CONSTRAINT "DocumentoHistorico_importacaoId_fkey" FOREIGN KEY ("importacaoId") REFERENCES "ImportacaoHistorico"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DocumentoHistorico"
  ADD CONSTRAINT "DocumentoHistorico_tamanho_check"
  CHECK ("tamanho" > 0 AND "tamanho" = octet_length("conteudo"));

ALTER TABLE "DocumentoHistorico"
  ADD CONSTRAINT "DocumentoHistorico_sha256_check"
  CHECK ("sha256" ~ '^[0-9a-f]{64}$');

ALTER TABLE "ImportacaoHistorico"
  ADD CONSTRAINT "ImportacaoHistorico_aplicadaEm_check"
  CHECK (("status" = 'APLICADA') = ("aplicadaEm" IS NOT NULL));
