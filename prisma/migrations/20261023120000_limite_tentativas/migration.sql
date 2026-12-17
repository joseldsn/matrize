CREATE TABLE "LimiteTentativa" (
    "chave" TEXT NOT NULL,
    "inicio" TIMESTAMPTZ(3) NOT NULL,
    "tentativas" INTEGER NOT NULL,

    CONSTRAINT "LimiteTentativa_pkey" PRIMARY KEY ("chave")
);

-- CreateIndex
CREATE INDEX "LimiteTentativa_inicio_idx" ON "LimiteTentativa"("inicio");
