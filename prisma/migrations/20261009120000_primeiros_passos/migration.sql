-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "primeirosPassosEm" TIMESTAMP(3),
ADD COLUMN     "senhaProvisoria" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Usuario" SET "primeirosPassosEm" = now() WHERE NOT ("role" = 'ALUNO' AND "cursoAtualId" IS NULL);
