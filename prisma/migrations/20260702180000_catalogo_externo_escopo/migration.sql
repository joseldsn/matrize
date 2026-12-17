CREATE TYPE "EscopoEquivalencia" AS ENUM ('INTERNA', 'EXTERNA');

ALTER TABLE "Equivalencia" ADD COLUMN "escopo" "EscopoEquivalencia" NOT NULL DEFAULT 'INTERNA';

DROP INDEX "Equivalencia_status_ativa_idx";
CREATE INDEX "Equivalencia_escopo_status_ativa_idx" ON "Equivalencia"("escopo", "status", "ativa");

CREATE TABLE "InstituicaoExterna" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "sigla" TEXT,
    "cidade" TEXT,
    "estado" CHAR(2),
    "observacoes" TEXT,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InstituicaoExterna_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InstituicaoExterna_nome_key" ON "InstituicaoExterna"("nome");

CREATE TABLE "CursoExterno" (
    "id" TEXT NOT NULL,
    "instituicaoExternaId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "grau" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CursoExterno_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CursoExterno_instituicaoExternaId_nome_key" ON "CursoExterno"("instituicaoExternaId", "nome");
CREATE INDEX "CursoExterno_instituicaoExternaId_idx" ON "CursoExterno"("instituicaoExternaId");

ALTER TABLE "CursoExterno" ADD CONSTRAINT "CursoExterno_instituicaoExternaId_fkey"
  FOREIGN KEY ("instituicaoExternaId") REFERENCES "InstituicaoExterna"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "DisciplinaExterna" (
    "id" TEXT NOT NULL,
    "cursoExternoId" TEXT NOT NULL,
    "codigo" TEXT,
    "nome" TEXT NOT NULL,
    "cargaHoraria" INTEGER NOT NULL,
    "ementa" TEXT,
    "periodoRecomendado" INTEGER,
    "anoReferencia" INTEGER,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DisciplinaExterna_pkey" PRIMARY KEY ("id")
);

-- Os NULLs distintos são de propósito, para que várias disciplinas sem código no mesmo curso não
-- colidam. Não use NULLS NOT DISTINCT.
CREATE UNIQUE INDEX "DisciplinaExterna_cursoExternoId_codigo_key" ON "DisciplinaExterna"("cursoExternoId", "codigo");
CREATE INDEX "DisciplinaExterna_cursoExternoId_idx" ON "DisciplinaExterna"("cursoExternoId");
CREATE INDEX "DisciplinaExterna_nome_idx" ON "DisciplinaExterna"("nome");

ALTER TABLE "DisciplinaExterna" ADD CONSTRAINT "DisciplinaExterna_cursoExternoId_fkey"
  FOREIGN KEY ("cursoExternoId") REFERENCES "CursoExterno"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EquivalenciaItem" ALTER COLUMN "disciplinaId" DROP NOT NULL;
ALTER TABLE "EquivalenciaItem" ADD COLUMN "disciplinaExternaId" TEXT;

ALTER TABLE "EquivalenciaItem" ADD CONSTRAINT "EquivalenciaItem_disciplinaExternaId_fkey"
  FOREIGN KEY ("disciplinaExternaId") REFERENCES "DisciplinaExterna"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Os NULLs distintos são de propósito, para que itens internos (disciplinaExternaId NULL) não
-- colidam entre si neste unique.
CREATE UNIQUE INDEX "EquivalenciaItem_equivalenciaId_disciplinaExternaId_key" ON "EquivalenciaItem"("equivalenciaId", "disciplinaExternaId");
CREATE INDEX "EquivalenciaItem_disciplinaExternaId_lado_idx" ON "EquivalenciaItem"("disciplinaExternaId", "lado");

-- Estes CHECKs são escritos à mão e não estão no schema.prisma, então só existem em banco criado
-- pelas migrações, e não pelo db push.
ALTER TABLE "EquivalenciaItem" ADD CONSTRAINT "EquivalenciaItem_ref_xor_check"
  CHECK (num_nonnulls("disciplinaId", "disciplinaExternaId") = 1);
ALTER TABLE "EquivalenciaItem" ADD CONSTRAINT "EquivalenciaItem_externa_lado_check"
  CHECK ("disciplinaExternaId" IS NULL OR "lado" = 'EQUIVALENTE');
