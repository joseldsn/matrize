-- CreateEnum
CREATE TYPE "CorDisciplina" AS ENUM ('ROSE', 'ORANGE', 'AMBER', 'LIME', 'EMERALD', 'TEAL', 'CYAN', 'SKY', 'INDIGO', 'VIOLET', 'FUCHSIA', 'SLATE');

-- AlterTable
ALTER TABLE "Disciplina" ADD COLUMN "cor" "CorDisciplina";
