-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "cursoAtualId" TEXT;

-- CreateTable
CREATE TABLE "Universidade" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "sigla" TEXT NOT NULL,
    "cidade" TEXT,
    "estado" CHAR(2),
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Universidade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Curso" (
    "id" TEXT NOT NULL,
    "universidadeId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "codigo" TEXT,
    "grau" TEXT,
    "turno" TEXT,
    "campus" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Curso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoordenacaoCurso" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "cursoId" TEXT NOT NULL,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoordenacaoCurso_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Universidade_sigla_key" ON "Universidade"("sigla");

-- CreateIndex
CREATE INDEX "Curso_universidadeId_idx" ON "Curso"("universidadeId");

-- CreateIndex
CREATE UNIQUE INDEX "Curso_universidadeId_nome_key" ON "Curso"("universidadeId", "nome");

-- CreateIndex
CREATE INDEX "CoordenacaoCurso_usuarioId_idx" ON "CoordenacaoCurso"("usuarioId");

-- CreateIndex
CREATE INDEX "CoordenacaoCurso_cursoId_idx" ON "CoordenacaoCurso"("cursoId");

-- CreateIndex
CREATE UNIQUE INDEX "CoordenacaoCurso_usuarioId_cursoId_key" ON "CoordenacaoCurso"("usuarioId", "cursoId");

-- CreateIndex
CREATE INDEX "Usuario_cursoAtualId_idx" ON "Usuario"("cursoAtualId");

-- AddForeignKey
ALTER TABLE "Usuario" ADD CONSTRAINT "Usuario_cursoAtualId_fkey" FOREIGN KEY ("cursoAtualId") REFERENCES "Curso"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Curso" ADD CONSTRAINT "Curso_universidadeId_fkey" FOREIGN KEY ("universidadeId") REFERENCES "Universidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoordenacaoCurso" ADD CONSTRAINT "CoordenacaoCurso_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoordenacaoCurso" ADD CONSTRAINT "CoordenacaoCurso_cursoId_fkey" FOREIGN KEY ("cursoId") REFERENCES "Curso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
